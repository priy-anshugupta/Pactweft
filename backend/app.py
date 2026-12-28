"""Single-worker operator console with isolated hosted workspaces."""

from contextlib import asynccontextmanager
from pathlib import Path
import asyncio, json, secrets, os, hmac, time
from urllib.parse import urlsplit
from collections import deque
from .planner import PUBLIC, provider, plan, explain
from fastapi import FastAPI, Request, HTTPException, APIRouter
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from pydantic import BaseModel, Field
from . import storage as store
from .engine import profiles, fresh, Run, projection
from .cloud import CloudGoal, catalog as cloud_catalog
from .quality import QualityGoal, catalog
from .domain import Goal, EXTRAS, classify, discover

jobs = {}
secret = os.environ.get("PACT_SESSION_SECRET", secrets.token_hex(32)).encode()
host = urlsplit(PUBLIC)
if PUBLIC and (
    host.scheme != "https"
    or not host.hostname
    or host.netloc != host.hostname
    or host.path
    or host.query
    or host.fragment
    or len(secret) < 32
):
    raise RuntimeError(
        "Set PACT_PUBLIC_ORIGIN to the exact HTTPS origin and use a strong session secret"
    )
if PUBLIC and os.getenv("PACT_AI") == "openai":
    raise RuntimeError("Public mode cannot use OpenAI")
if not PUBLIC and any(
    os.getenv(k) for k in ("RENDER", "RAILWAY_ENVIRONMENT", "FLY_APP_NAME", "K_SERVICE")
):
    raise RuntimeError("Public deployment requires PACT_PUBLIC_ORIGIN")
starts = deque()


def sign(value):
    return hmac.digest(secret, value.encode(), "sha256").hex()


def current_job():
    return any(scope == store.scope.get() for scope, _ in jobs)


@asynccontextmanager
async def lifespan(app):
    store.init()
    store.recover()
    yield
    for job in list(jobs.values()):
        job.stop()


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None)
app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=[host.hostname]
    if PUBLIC
    else ["127.0.0.1", "localhost", "testserver"],
)
api = APIRouter(prefix="/api/v1")


@app.middleware("http")
async def guard(request: Request, call_next):
    cookie = request.cookies.get("operator", "")
    sid, _, proof = cookie.partition(".")
    valid = (
        len(sid) == 32
        and proof.isascii()
        and secrets.compare_digest(proof, sign("sid:" + sid))
    )
    if not valid:
        if (
            request.url.path.startswith("/api/")
            and request.url.path != "/api/v1/session"
        ):
            return JSONResponse({"detail": "Refresh this session"}, 403)
        sid = secrets.token_hex(16)
    request.state.sid = sid
    request.state.csrf = sign("csrf:" + sid)
    if request.method not in ("GET", "HEAD"):
        size = request.headers.get("content-length", "")
        if (
            not size.isdigit()
            or len(size) > 5
            or int(size) > 8192
            or request.headers.get("transfer-encoding")
        ):
            return JSONResponse({}, 413)
        if (
            not valid
            or request.headers.get("origin")
            != (PUBLIC or str(request.base_url).rstrip("/"))
            or request.headers.get("x-pact") != request.state.csrf
        ):
            return JSONResponse({"detail": "Refresh this session"}, 403)
    token = store.scope.set(sid if PUBLIC else "")
    try:
        response = await call_next(request)
    finally:
        store.scope.reset(token)
    response.headers.update(
        {
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
            "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
        }
    )
    return response


@app.api_route("/healthz", methods=["GET", "HEAD"])
async def health():
    with store.db() as c:
        c.execute("SELECT id FROM runs LIMIT 1")
    return {"ok": True}


@api.get("/session")
async def session(request: Request):
    sid = request.state.sid
    if PUBLIC:
        store.touch()
    config = provider()
    response = JSONResponse(
        {
            "csrf": request.state.csrf,
            "model": config[1] if config else None,
            "hosted": bool(PUBLIC),
        }
    )
    response.set_cookie(
        "operator",
        sid + "." + sign("sid:" + sid),
        httponly=True,
        secure=bool(PUBLIC),
        samesite="strict",
    )
    return response


@api.get("/agents")
async def agents():
    return profiles()


@api.get("/agents/{name}")
async def agent(name: str):
    for p in profiles():
        if p["name"] == name:
            return p
    raise HTTPException(404)


class Brief(BaseModel):
    goal: Goal | QualityGoal | CloudGoal = Goal()
    hold: bool = False
    guided: bool = False
    walkthrough: bool = False
    request: str = Field(min_length=8, max_length=80)


class Intent(BaseModel):
    text: str = Field(min_length=1, max_length=500)


@api.post("/preview")
async def preview(goal: QualityGoal | CloudGoal):
    # Preview and execution use the same ranking and sample records.
    if isinstance(goal, CloudGoal):
        team = profiles("outage" if goal.fault else "")
        pairs, _ = discover(team, goal.topic)
        return dict(
            **cloud_catalog(goal),
            team=[
                {k: p[k] for k in ("name", "role", "score")}
                for p in team
                if goal.topic in p["topics"]
            ],
            pair=pairs[0] if pairs else [],
        )
    team = profiles()
    for agent in team:
        if agent["name"] == goal.offline:
            agent["available"] = False
    pairs, _ = discover(team, goal.topic)
    return dict(**catalog(goal), pair=pairs[0] if pairs else [])


@api.post("/plan")
async def draft(i: Intent):
    return await plan(i.text)


@api.post("/runs/{id}/ask")
async def ask(id: str, i: Intent):
    r = await read(id)
    if r["status"] not in store.FINAL:
        raise HTTPException(409, "Finish the run first")
    if "records" in r["catalog"] or "zones" in r["catalog"]:
        raise HTTPException(422, "Questions are supported for the trip demo")
    return await explain(r, i.text)


@api.post("/intent")
async def intent(i: Intent):
    return classify(i.text)


@api.get("/runs")
async def history():
    return [
        {
            k: r[k]
            for k in (
                "id",
                "status",
                "case",
                "goal",
                "created",
                "edges",
                "result",
                "pair",
            )
        }
        for r in store.history()
    ]


def start(b, case):
    if case and (case not in EXTRAS or b.goal != Goal()):
        raise HTTPException(422, "Use a reference experiment")
    old = store.get(b.request, True)
    if old:
        if (
            old["case"] != case
            or old["goal"] != b.goal.model_dump()
            or old["hold"] != b.hold
        ):
            raise HTTPException(409, "Request reused")
        return old
    if current_job():
        raise HTTPException(409, "Finish or stop the current run first")
    if PUBLIC:
        while starts and starts[0] < time.monotonic() - 60:
            starts.popleft()
        if len(starts) >= 60 or len(jobs) >= 12:
            raise HTTPException(429, "Busy. Try again in a minute.")
        if len(store.history()) >= 60:
            raise HTTPException(
                429, "Workspace full. Export your reports and reset in History."
            )
        starts.append(time.monotonic())
    r = fresh(b.goal, case, b.hold)
    store.save(r, b.request)
    key = (store.scope.get(), r["id"])
    job = jobs[key] = Run(r, b.guided, walkthrough=b.walkthrough)
    job.task = asyncio.create_task(job.execute())
    job.task.add_done_callback(lambda _: jobs.pop(key, None))
    return r


@api.post("/runs", status_code=202)
async def launch(b: Brief):
    return start(b, "")


@api.post("/experiments/{case}", status_code=202)
async def experiment(case: str, b: Brief):
    return start(b, case)


@api.get("/runs/{id}")
@api.get("/runs/{id}/report")
async def read(id: str):
    r = store.get(id)
    if not r:
        raise HTTPException(404)
    return r


@api.post("/runs/{id}/stop")
async def stop(id: str):
    key = (store.scope.get(), id)
    if key in jobs:
        jobs[key].stop()
    return await read(id)


@api.post("/runs/{id}/continue")
async def resume(id: str):
    key = (store.scope.get(), id)
    if key not in jobs or jobs[key].r["status"] != "Inspection":
        raise HTTPException(409, "No inspection hold")
    jobs[key].resume.set()
    return await read(id)


@api.post("/runs/{id}/compare")
async def compare(id: str, changes: dict):
    r = await read(id)
    if r["status"] not in store.FINAL:
        raise HTTPException(409)
    try:
        return projection(r, changes)
    except (TypeError, ValueError):
        raise HTTPException(422, "Invalid change")


@api.get("/runs/{id}/events")
async def events(id: str, request: Request):
    await read(id)

    async def stream():
        last = int(request.headers.get("last-event-id", "-1"))
        while True:
            r = store.get(id)
            if not r:
                return
            seq = len(r["events"])
            if seq != last or r["status"] in store.FINAL:
                yield f"id: {seq}\ndata: {json.dumps(r)}\n\n"
                last = seq
            if r["status"] in store.FINAL:
                return
            await asyncio.sleep(0.18)

    return StreamingResponse(
        stream(), media_type="text/event-stream", headers={"X-Accel-Buffering": "no"}
    )


@api.post("/reset/{mode}")
async def reset(mode: str):
    if current_job() or mode not in ("blank", "seed"):
        raise HTTPException(409)
    store.reset(mode == "blank")
    return profiles()


app.include_router(api)
app.mount(
    "/",
    StaticFiles(
        directory=Path(__file__).resolve().parents[1] / "web" / "dist", html=True, check_dir=False
    ),
)
