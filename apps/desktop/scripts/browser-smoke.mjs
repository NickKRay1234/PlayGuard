import { chromium, webkit } from "playwright";
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent('<button onclick="this.textContent=String(2+2)">Test</button>');
    await page.locator("button").click();
    if (await page.locator("button").textContent() !== "4") throw new Error("Bundled browser cannot execute input");
  } finally { await browser.close(); }
}
