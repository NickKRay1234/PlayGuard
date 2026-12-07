import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import { runRuntimeChecks, networkById } from "../packages/checks/src/index.ts";
import { analyse, frameDifference } from "../apps/playwright-runner/src/frames.ts";

test("a moving background with dead controls is never a proven response", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 480 } });
    const helper = await browser.newPage();
    await page.setContent(await readFile(new URL("./fixtures/animated-dead-controls.html", import.meta.url), "utf8"));
    const before = await analyse(helper, await page.screenshot());
    await page.locator("button").click();
    // Advance the animation to a known frame independently of the dead button.
    await page.evaluate(() => (document.getAnimations()[0].currentTime = 500));
    const after = await analyse(helper, await page.screenshot());
    const changeScore = frameDifference(before, after);
    assert.ok(changeScore > 0.6);
    const checks = runRuntimeChecks({ loaded: true, pageErrors: [], consoleErrors: [], requests: [], adEvents: [], inputs: 1, firstInputAt: 1, expectCta: true, changeScore, finalDominantRatio: after.dominant }, networkById("applovin"));
    assert.equal(checks.find((c) => c.id === "responds")?.status, "info");
    assert.equal(checks.find((c) => c.id === "cta")?.status, "fail");
  } finally { await browser.close(); }
});
