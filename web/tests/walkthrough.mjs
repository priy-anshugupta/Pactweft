import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import path from "node:path";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({
  channel: process.env.BROWSER || "msedge",
});
try {
  for (const width of (process.env.WIDTHS || "1440,390")
    .split(",")
    .map(Number)) {
    const p = await browser.newPage({
      viewport: { width, height: 950 },
      reducedMotion: "reduce",
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.status() + " " + r.url());
    });
    const url = process.env.URL_LOCAL || "http://127.0.0.1:8732";
    const snap = async (name) => {
      if (process.env.SHOTS)
        await p.screenshot({
          path: path.join(
            process.env.SHOTS,
            "pactweft-" + name + width + ".png",
          ),
          fullPage: true,
        });
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        name + " overflow",
      );
    };
    const btn = async (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    const starts = [];
    p.on("request", (request) => {
      if (
        request.method() === "POST" &&
        /\/api\/v1\/(runs$|experiments\/)/.test(request.url())
      )
        starts.push({
          walkthrough: request.postDataJSON().walkthrough,
          at: Date.now(),
        });
    });
    await p.goto(url);
    await btn("Judge walkthrough");
    await p.locator(".assigned[aria-label='Inspect Bolt']").waitFor();
    await p.locator(".cut[aria-label='Inspect Bolt']").waitFor();
    await p.locator(".assigned[aria-label='Inspect Moss']").waitFor();
    await p.locator(".assigned[aria-label='Inspect Kite']").waitFor();
    await snap("recovery");
    await p.locator(".outcome").waitFor();
    await p.locator(".trustMove .loss").waitFor();
    console.log(await p.locator(".outcome").innerText());
    await snap("healed");
    if (width <= 420) {
      await btn("Pause auto-advance");
      await p.getByText(/Ready when you are/).waitFor();
      // Wait beyond the full reading interval to prove the queue stays on this run.
      await p.waitForTimeout(10500);
      assert.equal(starts.length, 1);
      await btn("Next now →");
      await p.getByText(/Auto-advance paused after this run/).waitFor();
      await btn("Resume auto-advance");
    }
    await p
      .getByText("3 / 3 controls passed")
      .first()
      .waitFor({ timeout: 125000 });
    const elapsed = (Date.now() - starts[0].at) / 1000;
    console.log("Judge walkthrough duration", elapsed, "seconds");
    assert(elapsed > 93);
    assert.deepEqual(
      starts.map((s) => s.walkthrough),
      [true, true, true, true],
    );
    await snap("combined");
    assert.equal(await p.locator(".attackSheet tbody tr").count(), 3);
    const download = p.waitForEvent("download");
    await btn("Download combined report ↓");
    const data = JSON.parse(
      await readFile(await (await download).path(), "utf8"),
    );
    assert.equal(data.passed, 3);
    assert.equal(data.runs.length, 4);
    assert.equal(data.runs[0].result.cost, 98);
    assert.deepEqual(data.runs[0].rejected, ["Bolt"]);
    await p.reload();
    await p.locator(".attackSheet .nextStep").click();
    await p.locator(".outcome").waitFor();
    await btn("1 · Assigned");
    await p.locator(".assigned[aria-label='Inspect Bolt']").waitFor();
    await btn("2 · Rejected");
    await p.locator(".cut[aria-label='Inspect Bolt']").waitFor();
    await btn("3 · Replaced");
    await p.locator(".assigned[aria-label='Inspect Moss']").waitFor();
    await btn("Exit replay");
    await p.locator(".outcome .nextStep").click();
    await p.getByLabel("Requests per second").fill("25000");
    await p.getByLabel("North capacity").fill("1300");
    await p.getByLabel("Include a dishonest").uncheck();
    await btn("Find a recovery plan");
    await p.getByText("No group can meet both limits").waitFor();
    await p.locator(".outcome .nextStep").click();
    await btn("Event tickets");
    await p.getByLabel("Name 1", { exact: true }).fill("Robin");
    await p.getByLabel("Number 1", { exact: true }).fill("9354");
    await btn("Check this list");
    await p.getByText("Robin", { exact: true }).waitFor();
    await btn("Check a corrected copy");
    await p.getByText(/found no repeated numbers/).waitFor();
    assert.deepEqual(
      starts.slice(4).map((s) => s.walkthrough),
      [false, false, false],
    );
    await snap("corrected");
    assert.deepEqual(errors, []);
    console.log(width, "walkthrough passed");
    await p.close();
  }
} finally {
  await browser.close();
}
