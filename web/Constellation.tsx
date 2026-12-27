import { useState, useEffect, useRef } from "react";
import { IcosahedronGeometry, Vector3 } from "three";
import { Pause, Play, Rotate3D } from "lucide-react";

type Member = { name: string; role: string; score: number };
type Props = {
  members: Member[];
  chosen?: string;
  select: (name: string) => void;
  partners?: string[];
  mode?: "discovery" | "verified" | "task";
  rejected?: string[];
};
const hue: Record<string, number> = {
  lead: 33,
  venue: 164,
  transport: 191,
  uniqueness: 142,
  completeness: 255,
};
const TAU = Math.PI * 2;
// The mesh, orbit and links share the same camera. Project to Canvas so the graph
// also works in browsers where WebGL is unavailable.
const geometry = new IcosahedronGeometry(1, 1);
const attr = geometry.getAttribute("position");
const facets = Array.from({ length: attr.count / 3 }, (_, i) =>
  [0, 1, 2].map((j) => new Vector3().fromBufferAttribute(attr, 3 * i + j)),
);
geometry.dispose();
const light = new Vector3(-0.45, 0.65, 0.65).normalize();
function stone(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  h: number,
  t: number,
  focus: boolean,
) {
  const halo = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 2.4);
  halo.addColorStop(0, "hsla(" + h + ",95%,67%,.42)");
  halo.addColorStop(1, "hsla(" + h + ",95%,55%,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(x - 2.5 * r, y - 2.5 * r, 5 * r, 5 * r);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, -r);
  for (const tri of facets) {
    const [a, b, c] = tri.map((v) => v.clone().applyAxisAngle(axis, t));
    const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    if (n.z <= 0) continue;
    const k = n.dot(light),
      glint = Math.max(0, n.dot(shine)) ** 18;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.closePath();
    ctx.fillStyle =
      "hsl(" +
      (h + 9 * n.x) +
      ",76%," +
      Math.min(99, 35 + 42 * k + 35 * glint + 20 * (1 - n.z) ** 4) +
      "%)";
    ctx.fill();
    ctx.lineWidth = 0.025;
    ctx.strokeStyle = ctx.fillStyle;
    ctx.stroke();
    ctx.lineWidth = 0.009;
    ctx.strokeStyle = "#ffffff2c";
    ctx.stroke();
  }
  ctx.restore();
  for (const size of focus ? [1.14, 1.34] : [1.22]) {
    ctx.beginPath();
    ctx.arc(x, y, r * size, 0, TAU);
    ctx.lineWidth = focus ? 1.2 : 0.8;
    ctx.strokeStyle = "hsla(" + h + ",95%,83%," + (focus ? 0.9 : 0.45) + ")";
    ctx.stroke();
  }
}
const axis = new Vector3(0.27, 1, 0.32).normalize(),
  shine = new Vector3(-0.35, 0.4, 0.86).normalize();
export default function Constellation(props: Props) {
  const { members, select, chosen, mode = "discovery" } = props;
  const [paused, pause] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const canvas = useRef<HTMLCanvasElement>(null),
    labels = useRef<HTMLDivElement>(null);
  const state = useRef(props),
    motion = useRef({
      angle: -0.23,
      tilt: 0.66,
      twist: 0.25,
      drag: false,
      x: 0,
      y: 0,
      hover: false,
    });
  state.current = props;
  useEffect(() => {
    const el = canvas.current!,
      ctx = el.getContext("2d")!,
      m = motion.current;
    let raf = 0,
      last = 0,
      w = 0,
      h = 0,
      visible = true;
    const resize = new ResizeObserver(() => {
      w = el.clientWidth;
      h = el.clientHeight;
      const d = Math.min(2, devicePixelRatio);
      el.width = w * d;
      el.height = h * d;
      ctx.setTransform(d, 0, 0, d, 0, 0);
      draw();
    });
    const observer = new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
    });
    function draw() {
      const {
        members,
        chosen,
        partners = [],
        mode = "discovery",
        rejected = [],
      } = state.current;
      if (!w || !h) return;
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2,
        cy = h * 0.48,
        rx = Math.min(w * 0.38, h * 0.8),
        ry = Math.min(h * 0.395, w * 0.405);
      const tilt = m.tilt;
      function project(angle: number, radius = 1, lean = tilt) {
        const z = Math.sin(angle) * Math.sin(lean) * radius;
        const scale = 1 / (1 - z * 0.19);
        return {
          x:
            cx +
            (Math.cos(angle) * rx + Math.sin(angle) * 0.125 * rx) *
              scale *
              radius,
          y: cy + Math.sin(angle) * Math.cos(lean) * ry * scale * radius,
          z,
          scale,
        };
      }
      const nodes = members.map((a, i) => ({
        ...a,
        ...project(
          m.angle + (TAU * (i - 1)) / Math.max(1, members.length - 1),
          i === 0 ? 0 : 1,
        ),
        index: i,
      }));
      // Thin orbital guides are intentionally distinct from signed collaboration links.
      for (const [radius, lean] of [
        [1, tilt],
        [1.06, tilt],
        [0.96, tilt],
        [0.7, tilt],
        [0.45, tilt],
      ]) {
        ctx.beginPath();
        for (let i = 0; i <= 128; i++) {
          const p = project((i * TAU) / 128, radius, lean);
          ctx.lineTo(p.x, p.y);
        }
        ctx.strokeStyle = radius === 1 ? "#99fad445" : "#a7ebde1c";
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      for (let i = 0; i < 150; i++) {
        const p = project(
          i * 2.4 + m.twist * 0.16,
          0.22 + ((i * 17) % 31) / 32,
          (i % 6) * 0.18,
        );
        ctx.fillStyle = i % 5 ? "#b2fadd42" : "#f9ce8380";
        ctx.beginPath();
        ctx.arc(p.x, p.y, i % 6 === 0 ? 1.5 : 0.8, 0, TAU);
        ctx.fill();
      }
      const link = (
        a: (typeof nodes)[number],
        b: (typeof nodes)[number],
        strong: boolean,
        side: boolean,
      ) => {
        const bend = (side ? 0.16 : 0.1) * (b.index % 2 ? 1 : -1);
        const x = (a.x + b.x) / 2 - (b.y - a.y) * bend,
          y = (a.y + b.y) / 2 + (b.x - a.x) * bend;
        const color = strong ? "#a7f6cb" : side ? "#70cbb16b" : "#b1eee582";
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(x, y, b.x, b.y);
        ctx.strokeStyle = color;
        ctx.lineWidth = strong ? 2 : side ? 0.85 : 1.2;
        if (!strong && !side) ctx.setLineDash([3, 5]);
        ctx.stroke();
        ctx.setLineDash([]);
        if (!strong && side) return;
        const t = (m.twist * 0.52 + b.index * 0.34) % 1,
          v = 1 - t;
        ctx.beginPath();
        ctx.arc(
          v * v * a.x + 2 * t * v * x + t * t * b.x,
          v * v * a.y + 2 * t * v * y + t * t * b.y,
          strong ? 3 : 2,
          0,
          TAU,
        );
        ctx.fillStyle = strong ? "#faffcc" : "#a7dfd2";
        ctx.fill();
      };
      for (const b of nodes.slice(1)) {
        const strong = partners.includes(b.name);
        if (!rejected.includes(b.name) && (strong || mode === "discovery"))
          link(nodes[0], b, strong, false);
        if (mode === "discovery")
          for (const a of nodes.slice(1, b.index)) {
            if (
              [a.role, b.role].sort().join() === "transport,venue" ||
              [a.role, b.role].sort().join() === "completeness,uniqueness"
            )
              link(a, b, false, true);
          }
      }
      for (const p of nodes.sort((a, b) => a.z - b.z)) {
        const central = p.index === 0;
        const radius =
          Math.max(11, Math.min(22, rx * 0.095, h * 0.057)) *
          p.scale *
          (central ? 1.52 : 1);
        const active = partners.includes(p.name) || central;
        ctx.globalAlpha =
          mode !== "discovery" && !active && !rejected.includes(p.name)
            ? 0.43
            : 1;
        stone(
          ctx,
          p.x,
          p.y,
          radius,
          rejected.includes(p.name) ? 0 : (hue[p.role] ?? 165),
          m.twist + p.index,
          p.name === chosen || (active && !central),
        );
        const button = labels.current?.children[p.index] as HTMLElement;
        if (button) {
          button.style.transform =
            "translate(" +
            Math.round(p.x) +
            "px," +
            Math.round(p.y) +
            "px) translate(-50%,-50%)";
          button.style.setProperty(
            "--offset",
            Math.round(radius * 1.22 + 2) + "px",
          );
        }
      }
      ctx.globalAlpha = 1;
    }
    function tick(now: number) {
      raf = requestAnimationFrame(tick);
      if (now - last < 33 || !visible || document.hidden) return;
      const dt = Math.min((now - last) * 0.001, 0.06);
      last = now;
      if (!paused && !m.drag && !m.hover) {
        m.angle += dt * 0.119;
        m.twist += dt * 0.55;
        draw();
      } else if (m.drag) draw();
    }
    resize.observe(el);
    observer.observe(el);
    raf = requestAnimationFrame(tick);
    draw();
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      resize.disconnect();
    };
  }, [paused, members, chosen, props.partners, mode, props.rejected]);
  return (
    <div className="cosmos">
      <canvas
        ref={canvas}
        aria-hidden="true"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          Object.assign(motion.current, {
            drag: true,
            x: e.clientX,
            y: e.clientY,
          });
        }}
        onPointerMove={(e) => {
          const m = motion.current;
          if (m.drag) {
            m.angle += (e.clientX - m.x) * 0.012;
            m.tilt = Math.min(
              0.91,
              Math.max(0.25, m.tilt + (e.clientY - m.y) * 0.01),
            );
            m.x = e.clientX;
            m.y = e.clientY;
          }
        }}
        onLostPointerCapture={() => (motion.current.drag = false)}
      />
      <div className="nodeLayer" ref={labels}>
        {members.map((a) => (
          <button
            key={a.name}
            className={
              props.rejected?.includes(a.name)
                ? "cut"
                : mode === "task" && props.partners?.includes(a.name)
                  ? "assigned"
                  : ""
            }
            aria-label={"Inspect " + a.name}
            aria-pressed={chosen === a.name}
            onClick={() => select(a.name)}
            onPointerEnter={() => (motion.current.hover = true)}
            onPointerLeave={() => (motion.current.hover = false)}
            onFocus={() => (motion.current.hover = true)}
            onBlur={() => (motion.current.hover = false)}
          >
            <span>{a.name}</span>
          </button>
        ))}
      </div>
      <div className="cosmosHint">
        <Rotate3D size={16} /> Drag to rotate · select an agent
      </div>
      <button
        className="freeze"
        onClick={() => pause(!paused)}
        aria-label={paused ? "Rotate network" : "Pause rotation"}
      >
        {paused ? <Play size={16} /> : <Pause size={16} />}
      </button>
    </div>
  );
}
