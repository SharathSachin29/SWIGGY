import { chromium } from "@playwright/test";
import { spawn } from "child_process";
import fs from "fs";
import path from "path";

const OUT_DIR = path.resolve("audit-screenshots");
fs.mkdirSync(OUT_DIR, { recursive: true });

async function waitReady(url: string) {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error("Server did not start in time");
}

async function run() {
  const srv = spawn("npx.cmd", ["next", "start", "-p", "3020", "-H", "127.0.0.1"], {
    shell: true,
    stdio: "pipe",
  });

  const base = "http://127.0.0.1:3020";
  const report: Record<string, unknown> = { pages: [], checks: [] };

  try {
    await waitReady(base + "/");

    // Reset to clean hero scenario
    await fetch(base + "/api/demo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset" }),
    });

    const campsData = await (await fetch(base + "/api/campaigns")).json();
    const heroId = campsData.campaigns.find((c: { scenarioTag: string }) => c.scenarioTag === "HERO")?.id;

    const browser = await chromium.launch({ channel: "chrome", headless: true });

    const routes = [
      { name: "home", path: "/" },
      { name: "onboarding", path: "/onboarding" },
      { name: "search-missing", path: "/search?q=Masor%20Tenga" },
      { name: "search-uncertain", path: "/search?q=Luchi%20Alur%20Dom" },
      { name: "campaign-hero", path: `/campaigns/${heroId}` },
      { name: "restaurant", path: "/restaurant" },
      { name: "operations", path: "/operations" },
    ];

    for (const vp of [
      { label: "desktop", width: 1280, height: 800 },
      { label: "mobile", width: 390, height: 844 },
    ]) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await ctx.newPage();

      for (const r of routes) {
        const consoleErrors: string[] = [];
        const pageErrors: string[] = [];
        const onConsole = (msg: { type: () => string; text: () => string }) => {
          if (msg.type() === "error") consoleErrors.push(msg.text());
        };
        const onErr = (err: Error) => pageErrors.push(err.message);
        page.on("console", onConsole);
        page.on("pageerror", onErr);

        await page.goto(base + r.path, { waitUntil: "networkidle" });
        await page.waitForTimeout(500);

        const metrics = await page.evaluate(() => {
          const overflowX = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
          const imgs = Array.from(document.querySelectorAll("img"));
          const brokenImgs = imgs.filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.src);
          return {
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
            scrollHeight: document.body.scrollHeight,
            overflowX,
            totalImgs: imgs.length,
            brokenImgs,
            h1Text: document.querySelector("h1")?.textContent?.trim() || null,
          };
        });

        await page.screenshot({
          path: path.join(OUT_DIR, `${vp.label}-${r.name}.png`),
          fullPage: r.name === "home" || r.name === "campaign-hero" || r.name === "restaurant" || r.name === "operations",
        });

        (report.pages as unknown[]).push({
          viewport: vp.label,
          route: r.path,
          ...metrics,
          consoleErrors,
          pageErrors,
        });

        console.log(
          `[${vp.label}] ${r.name}: overflow=${metrics.overflowX} (${metrics.scrollWidth}/${metrics.clientWidth}) brokenImgs=${metrics.brokenImgs.length}/${metrics.totalImgs} consoleErr=${consoleErrors.length} pageErr=${pageErrors.length}`
        );

        page.off("console", onConsole);
        page.off("pageerror", onErr);
      }

      // Open Demo Mode drawer on desktop home for visual inspection
      if (vp.label === "desktop") {
        await page.goto(base + "/", { waitUntil: "networkidle" });
        await page.getByRole("button", { name: /Open judge demonstration controls/i }).click();
        await page.waitForTimeout(300);
        await page.screenshot({ path: path.join(OUT_DIR, "desktop-demo-drawer.png") });
      }

      await ctx.close();
    }

    await browser.close();
    fs.writeFileSync(path.join(OUT_DIR, "audit-metrics.json"), JSON.stringify(report, null, 2));
    console.log("Screenshots saved to audit-screenshots/");
  } finally {
    srv.kill("SIGTERM");
    process.exit(0);
  }
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
