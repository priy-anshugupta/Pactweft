import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import path from "node:path";
const browser = await chromium.launch({
  channel: process.env.BROWSER || "msedge",
});
try {
  for (const width of (process.env.WIDTHS || "1440,390,768,1280")
    .split(",")
    .map(Number)) {
    const page = await browser.newPage({
      viewport: { width, height: 940 },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(18000);
    const errors = [];
    page.on("request", (request) => {
      if (
        request.method() === "POST" &&
        /\/api\/v1\/(runs$|experiments\/)/.test(request.url()) &&
        request.postDataJSON().walkthrough
      )
        errors.push("Regular task used walkthrough pace");
    });
    page.on("pageerror", (e) => errors.push(e.message));
    const btn = async (name) => {
      if (
        width <= 960 &&
        [
          "School trip demo",
          "Task studio",
          "Experiments",
          "Agent directory",
          "History",
          "Trust scores",
          "Dashboard",
          "How it works",
        ].includes(name) &&
        !(await page.locator(".side nav").isVisible())
      )
        await page.locator(".mobileMenu").click();
      await page.getByRole("button", { name, exact: true }).first().click();
    };
    const wait = (text) =>
      page.getByText(text, { exact: true }).first().waitFor();
    const snap = async (name) => {
      if (process.env.SHOTS)
        await page.screenshot({
          path: path.join(
            process.env.SHOTS,
            "pactweft-" + name + width + ".png",
          ),
          fullPage: true,
        });
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        name + " overflow " + width,
      );
    };
    await page.goto(process.env.URL_LOCAL || "http://127.0.0.1:8732");
    await wait("Open dashboard");
    await page.waitForSelector(".sculpture canvas");
    assert.equal(await page.locator(".cosmos").count(), 0);
    await page.evaluate(() => document.fonts.ready);
    await snap("index");
    await btn("Open dashboard");
    await wait("How do AI agents work together?");
    await page.waitForSelector(".universe canvas");
    await snap("dashboard");
    await btn("All agents");
    await btn("Inspect Rook");
    await page.locator(".inspector h3").filter({ hasText: "Rook" }).waitFor();
    await btn("View profile");
    await wait("Owner permissions");
    await btn("Agent directory");
    await page.getByLabel("Search agents").fill("Rook");
    await btn("Clear filter");
    await btn("Task studio");
    await page.getByLabel("East capacity").waitFor();
    await snap("cloud");
    await btn("Shop products");
    await page.locator(".customRows input").first().waitFor();
    assert.equal(
      await page.getByLabel("Name 2", { exact: true }).inputValue(),
      "Blue pen",
    );
    await snap("studio");
    await page.locator(".tweaks summary").click();
    await page.getByLabel("Unavailable specialist").selectOption("Moss");
    await btn("Check this list");
    await wait("2 entries need attention");
    await snap("quality");
    await page.reload();
    await wait("2 entries need attention");
    await btn("Dashboard");
    await btn("Worked together");
    await page.getByText(/verified partnerships/).waitFor();
    await snap("links");
    await btn("School trip demo");
    await btn("Run guided example");
    await wait("Control passed");
    await btn("What if only 29 people traveled?");
    await wait("Light lab + Reed");
    await page.reload();
    await wait("Light lab + Reed");
    await btn("Trust scores");
    await snap("scores");
    await btn("How it works");
    await btn("Next");
    await snap("tour");
    await btn("School trip demo");
    await page
      .getByLabel("Trip idea")
      .fill(
        "30 people for science, ₹16,000, step free, 15 min buffer, back by 4 pm",
      );
    await btn("Create draft");
    await page.getByText(/Check the fields/).waitFor();
    await snap("form");
    await btn("Run school trip ↗");
    await wait("Light lab + Cedar");
    await snap("result");
    await btn("Compare a change ↗");
    await wait("Light lab + Reed");
    await snap("fork");
    for (const name of ["impersonation", "fake reviews", "bad work"]) {
      await btn("Experiments");
      await btn("Run " + name + " ↗");
      await wait("Control passed");
      await snap(name.replace(" ", ""));
      await btn("Next");
      await btn("Prev");
    }
    await btn("Agent directory");
    await page.locator(".labs .ticket").first().waitFor();
    await snap("network");
    await page.locator(".labs .nextStep").first().click();
    await wait("Owner permissions");
    await page.reload();
    await wait("Verified connections");
    await snap("profile");
    if (width === 1440 || width === 390) {
      await btn("Experiments");
      await btn("Run all attacks");
      await wait("Live execution");
      await snap("execution");
      await page.getByText("3 / 3 controls passed").waitFor({ timeout: 40000 });
      await snap("suite");
      assert.equal(await page.locator(".helper").count(), 1);
      await page
        .locator(".helper button")
        .filter({ hasText: "Why did scores change?" })
        .click();
      await page.locator(".helper [role=status]").waitFor();
      console.log(await page.locator(".helper [role=status]").textContent());
      assert.match(
        await page.locator(".helper [role=status]").textContent(),
        /Replay events/i,
      );
      await snap("answer");
    }
    for (const action of ["Stop run", "Continue"]) {
      await btn("School trip demo");
      await page.getByLabel(/Pause for inspection/).check();
      await btn("Run school trip ↗");
      await wait("Continue");
      if (action === "Stop run") {
        await page.reload();
        await wait("Continue");
      }
      await page
        .getByRole("button", { name: new RegExp(action) })
        .first()
        .click();
      if (action === "Continue") await wait("Light lab + Cedar");
      else await wait("Cancelled");
    }
    await btn("History");
    await snap("history");
    assert.deepEqual(errors, []);
    console.log(width, "passed");
    await page.close();
  }
} finally {
  await browser.close();
}
