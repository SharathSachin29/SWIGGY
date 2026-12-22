/**
 * Records a continuous silent Playwright walkthrough video of the complete
 * Swiggy Unlisted journey:
 * Home (Aditya) -> Search Masor Tenga (MCP Inspector) -> Campaign (16/20 locked)
 * -> Demo confirm to 24 meals (₹3,576 gross, +₹120 profit) -> Restaurant Dashboard
 * -> Fulfil batch -> Operations Dashboard & Permanent Menu Recommendation.
 * Pair with VIDEO_SCRIPT.md for spoken voiceover in final submission.
 */
import { chromium } from "@playwright/test";
import { spawn } from "child_process";
import fs from "fs";
import path from "path";

const OUT_DIR = path.resolve("demo-output");
fs.mkdirSync(OUT_DIR, { recursive: true });

async function waitReady(url: string) {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error("Server timeout");
}

async function run() {
  const srv = spawn("npx.cmd", ["next", "start", "-p", "3030", "-H", "127.0.0.1"], {
    shell: true,
    stdio: "pipe",
  });
  const base = "http://127.0.0.1:3030";

  try {
    await waitReady(base + "/");
    console.log("Server ready on", base);
    await fetch(base + "/api/demo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset" }),
    });

    const browser = await chromium.launch({ channel: "chrome", headless: true });
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      recordVideo: { dir: OUT_DIR, size: { width: 1280, height: 800 } },
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);

    console.log("1. Home...");
    await page.goto(base + "/", { waitUntil: "networkidle" });
    await page.waitForTimeout(2200);
    await page.evaluate(() => window.scrollBy({ top: 420, behavior: "smooth" }));
    await page.waitForTimeout(1600);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
    await page.waitForTimeout(800);

    console.log("2. Onboarding...");
    await page.goto(base + "/onboarding", { waitUntil: "networkidle" });
    await page.waitForTimeout(1800);

    console.log("3. Search + MCP Inspector...");
    await page.goto(base + "/search?q=Maasor%20Tenga", { waitUntil: "networkidle" });
    await page.waitForTimeout(1600);
    await page.getByRole("button", { name: /Swiggy MCP Integration Inspector/i }).click();
    await page.waitForTimeout(2000);

    console.log("4. Hero Campaign (16/20 locked)...");
    await page.getByRole("link", { name: /Open campaign/i }).click();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(2200);

    console.log("5. Demo Mode -> 24 confirmed meals...");
    await page.getByRole("button", { name: /Open judge demonstration controls/i }).click();
    await page.waitForTimeout(800);
    await page.getByRole("button", { name: /Reach 24 confirmed meals/i }).click();
    await page.waitForTimeout(2000);
    await page.getByRole("button", { name: /Close demo panel/i }).click();
    await page.waitForTimeout(1800);

    console.log("6. Restaurant Partner Desk...");
    await page.getByRole("button", { name: /Open judge demonstration controls/i }).click();
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: /East Coast Regional Kitchen/i }).click();
    await page.waitForURL("**/restaurant", { timeout: 15000 });
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(2200);

    console.log("7. Fulfil + Repeat Feedback...");
    await page.getByRole("button", { name: /Open judge demonstration controls/i }).click();
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: /Simulate batch fulfilment/i }).click();
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: /Generate repeat-purchase feedback/i }).click();
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: /Close demo panel/i }).click();
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" }));
    await page.waitForTimeout(2600);

    console.log("8. Operations Dashboard...");
    await page.goto(base + "/operations", { waitUntil: "networkidle" });
    await page.waitForTimeout(2000);
    await page.evaluate(() => window.scrollBy({ top: 600, behavior: "smooth" }));
    await page.waitForTimeout(2000);
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" }));
    await page.waitForTimeout(2000);

    const videoPath = await page.video()?.path();
    await ctx.close();
    await browser.close();

    if (videoPath && fs.existsSync(videoPath)) {
      const dest = path.join(OUT_DIR, "swiggy-unlisted-walkthrough.webm");
      fs.copyFileSync(videoPath, dest);
      const sizeKb = Math.round(fs.statSync(dest).size / 1024);
      console.log(`Recorded continuous walkthrough: ${dest} (${sizeKb} KB)`);
    } else {
      throw new Error("Playwright did not produce a video file.");
    }

    await fetch(base + "/api/demo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset" }),
    });
    console.log("DB reset cleanly.");
  } catch (err) {
    console.error("RECORDING ERROR:", err);
    process.exitCode = 1;
  } finally {
    srv.kill("SIGTERM");
    process.exit(process.exitCode ?? 0);
  }
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
