import { test, expect } from "@playwright/test";

test.describe("Swiggy Unlisted — Connected End-to-End Journey", () => {
  test("homepage, search gap, campaign confirmations, restaurant & operations sync", async ({
    page,
    request,
  }) => {
    // Reset to clean hero scenario before running
    const resetRes = await request.post("/api/demo", { data: { action: "reset" } });
    expect(resetRes.ok()).toBeTruthy();

    // 1. Student personalized homepage
    await page.goto("/");
    await expect(page.getByText(/Aditya/i)).toBeVisible();
    await expect(page.getByText("Missing from your local menus")).toBeVisible();
    await expect(page.getByText("Masor Tenga").first()).toBeVisible();

    // 2. Search unavailable dish & inspect evidence
    await page.goto("/search?q=Masor%20Tenga");
    await expect(page.getByText(/Can't find Masor Tenga nearby/i)).toBeVisible();
    await expect(page.getByText(/Search scope & evidence/i)).toBeVisible();

    // 3. Navigate to Masor Tenga campaign & confirm initial 16/20 locked state
    await page.getByRole("link", { name: /Open campaign/i }).click();
    await expect(page.getByText(/Production locked/i)).toBeVisible();
    await expect(page.getByText(/−₹120/).first()).toBeVisible();

    // 4. Simulate confirmations to 24 orders via API (matches Demo Mode panel)
    const reachRes = await request.post("/api/demo", { data: { action: "reach_24_orders" } });
    expect(reachRes.ok()).toBeTruthy();

    await page.reload();
    await expect(page.getByText(/Production unlocked/i)).toBeVisible();
    await expect(page.getByText(/₹3,576/).first()).toBeVisible();
    await expect(page.getByText(/\+₹120/).first()).toBeVisible();

    // 5. Restaurant Partner Dashboard reflects 24 confirmed meals
    await page.goto("/restaurant");
    await expect(page.getByText(/Batch demand & profitability desk/i)).toBeVisible();
    await expect(page.getByText(/Accept viable batch/i)).toBeVisible();

    // 6. Operations Dashboard shows funnel & modelled scenario disclaimer
    await page.goto("/operations");
    await expect(page.getByText(/Unlisted Marketplace Operations/i)).toBeVisible();
    await expect(page.getByText(/9,600/)).toBeVisible();
    await expect(page.getByText(/₹14,30,400/)).toBeVisible();
  });
});
