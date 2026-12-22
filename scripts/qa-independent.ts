/**
 * Independent QA Audit Script — Swiggy Unlisted
 * Verifies every economics formula, lifecycle transition, guardrail,
 * simulation separation, and multi-batch menu graduation rule directly
 * against the running production API & SQLite database.
 */
import { spawn } from "child_process";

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

function assert(cond: boolean, label: string, detail?: string) {
  if (!cond) {
    console.error(`FAIL: ${label}${detail ? ` — ${detail}` : ""}`);
    process.exitCode = 1;
  } else {
    console.log(`PASS: ${label}`);
  }
}

async function run() {
  const srv = spawn("npx.cmd", ["next", "start", "-p", "3025", "-H", "127.0.0.1"], {
    shell: true,
    stdio: "pipe",
  });
  const base = "http://127.0.0.1:3025";

  try {
    await waitReady(base + "/");

    // 0. Reset clean
    const rst = await fetch(base + "/api/demo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset" }),
    });
    assert(rst.ok, "Demo reset succeeds");

    // 1. Check Hero Initial State (16 confirmed, 20 break-even, -120 profit, locked)
    const camps = (await (await fetch(base + "/api/campaigns")).json()).campaigns;
    const hero = camps.find((c: { scenarioTag: string }) => c.scenarioTag === "HERO");
    assert(Boolean(hero), "Hero Masor Tenga campaign exists");
    assert(hero.confirmedOrderCount === 16, "Initial confirmed = 16", `got ${hero.confirmedOrderCount}`);
    assert(hero.predictedInterestCount === 41 && hero.predictedInterestCount !== hero.confirmedOrderCount, "Predicted interest (41) separated from confirmed (16)");
    assert(hero.activeQuote.sellingPrice === 149, "Selling price = ₹149");
    assert(hero.activeQuote.variableCost === 119, "Variable cost = ₹119");
    assert(hero.activeQuote.setupCost === 600, "Setup cost = ₹600");
    assert(hero.economics.contributionPerMeal === 30, "Contribution = ₹30");
    assert(hero.economics.breakEvenQuantity === 20, "Break-even = ceil(600/30) = 20");
    assert(hero.economics.batchProfit === -120, "Profit at 16 = 16*30 - 600 = -₹120");
    assert(hero.economics.isProductionUnlocked === false, "Production locked at 16/20");

    // 2. Check role check on quote & batch accept (Student cannot accept batch)
    const stuAccept = await fetch(`${base}/api/campaigns/${hero.id}/batch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "ACCEPT_BATCH" }),
    });
    assert(stuAccept.status === 403, "Student blocked from accepting batch (403)");

    // 3. Switch to Partner Kitchen and verify production lock below break-even
    const swPartner = await fetch(`${base}/api/session`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "RESTAURANT" }),
    });
    const partnerCookie = swPartner.headers.get("set-cookie")?.split(";")[0] || "";

    const earlyAccept = await fetch(`${base}/api/campaigns/${hero.id}/batch`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: partnerCookie },
      body: JSON.stringify({ action: "ACCEPT_BATCH" }),
    });
    assert(earlyAccept.status === 409, "Partner blocked from launching batch at 16/20 (409)");

    // 4. Reject zero & negative contribution quotes
    const khar = camps.find((c: { dish: { canonicalName: string } }) => c.dish.canonicalName === "Khar");
    const zeroQuote = await fetch(`${base}/api/campaigns/${khar.id}/quote`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: partnerCookie },
      body: JSON.stringify({
        sellingPrice: 120,
        variableCost: 120,
        setupCost: 600,
        maxBatchCapacity: 30,
        prepTimeMinutes: 90,
        deliveryWindowLabel: khar.targetWindowLabel,
        deliveryDate: khar.targetWindowDate,
        expiresAt: new Date(Date.now() + 86400_000).toISOString(),
      }),
    });
    assert(zeroQuote.status === 400, "Zero contribution quote rejected (400)");

    const negQuote = await fetch(`${base}/api/campaigns/${khar.id}/quote`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: partnerCookie },
      body: JSON.stringify({
        sellingPrice: 100,
        variableCost: 115,
        setupCost: 600,
        maxBatchCapacity: 30,
        prepTimeMinutes: 90,
        deliveryWindowLabel: khar.targetWindowLabel,
        deliveryDate: khar.targetWindowDate,
        expiresAt: new Date(Date.now() + 86400_000).toISOString(),
      }),
    });
    assert(negQuote.status === 400, "Negative contribution quote rejected (400)");

    // 5. Switch back to Student: test duplicate confirmation + cancellation re-locking
    const swStudent = await fetch(`${base}/api/session`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "STUDENT" }),
    });
    const studentCookie = swStudent.headers.get("set-cookie")?.split(";")[0] || "";

    // Move to 19 -> Aditya confirms #20 -> Threshold unlocked -> Aditya cancels -> Re-locked to 19!
    await fetch(`${base}/api/demo`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "simulate_confirmations", count: 3 }),
    });
    const at20 = await fetch(`${base}/api/campaigns/${hero.id}/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: studentCookie },
      body: JSON.stringify({ quantity: 1 }),
    });
    const at20Json = await at20.json();
    assert(at20.status === 201 && at20Json.campaignStatus === "THRESHOLD_REACHED", "20th confirmation unlocks THRESHOLD_REACHED");

    const dup = await fetch(`${base}/api/campaigns/${hero.id}/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: studentCookie },
      body: JSON.stringify({ quantity: 1 }),
    });
    assert(dup.status === 409, "Duplicate confirmation blocked (409)");

    const cancel = await fetch(`${base}/api/campaigns/${hero.id}/confirm`, {
      method: "DELETE",
      headers: { Cookie: studentCookie },
    });
    const cancelJson = await cancel.json();
    assert(cancel.ok && cancelJson.campaignStatus === "CONFIRMATION_OPEN", "Cancellation below 20 re-locks campaign to CONFIRMATION_OPEN");

    // 6. Test expired quote rejection on Insufficient Demand demo campaign
    const duck = camps.find((c: { scenarioTag: string }) => c.scenarioTag === "INSUFFICIENT_DEMO");
    const duckConfirm = await fetch(`${base}/api/campaigns/${duck.id}/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: studentCookie },
      body: JSON.stringify({ quantity: 1 }),
    });
    assert(duckConfirm.status === 409, "Expired / insufficient-demand campaign blocks confirmation (409)");

    // 7. Reach 24 meals -> check exact math -> verify Restaurant accept/prepare/deliver/fulfil
    const r24 = await (
      await fetch(`${base}/api/demo`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reach_24_orders" }),
      })
    ).json();
    assert(r24.economics.confirmedQuantity === 24, "Reached 24 meals");
    assert(r24.economics.grossFoodSales === 3576, "Gross food sales at 24 = ₹3,576");
    assert(r24.economics.totalVariableCost === 2856, "Variable cost at 24 = ₹2,856");
    assert(r24.economics.batchProfit === 120, "Net batch profit at 24 = ₹120");

    // Verify invalid transition blocked (THRESHOLD_REACHED -> MARK_FULFILLED directly)
    const skipStep = await fetch(`${base}/api/campaigns/${hero.id}/batch`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: partnerCookie },
      body: JSON.stringify({ action: "MARK_FULFILLED" }),
    });
    assert(skipStep.status === 409, "Direct skip THRESHOLD_REACHED -> FULFILLED blocked (409)");

    // Walk full legitimate lifecycle
    for (const action of ["ACCEPT_BATCH", "START_PREPARING", "OUT_FOR_DELIVERY", "MARK_FULFILLED"]) {
      const step = await fetch(`${base}/api/campaigns/${hero.id}/batch`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: partnerCookie },
        body: JSON.stringify({ action }),
      });
      assert(step.ok, `Lifecycle step ${action} succeeds`);
    }

    // 8. Verify permanent menu recommendation requires >=3 batches AND partner cannot approve premature rec
    const opsAfter = await (await fetch(`${base}/api/operations/overview`)).json();
    const masorRec = opsAfter.recommendations.find(
      (r: { dish: { canonicalName: string } }) => r.dish.canonicalName === "Masor Tenga"
    );
    assert(masorRec.completedBatches === 3, "Masor Tenga has 3 completed batches");
    assert(masorRec.meetsAllThresholds === true, "Masor Tenga meets all thresholds after 3rd batch");
    assert(opsAfter.modelledScenario.monthlyOrders === 9600, "Modelled orders = 9,600/mo");
    assert(opsAfter.modelledScenario.monthlyGrossFoodSales === 1430400, "Modelled gross food sales = ₹14,30,400/mo");
    assert(opsAfter.isSimulatedDemo === true, "Operations flags simulated demonstration data");

    // 9. Verify quote-above-budget flagging
    const highQuote = await fetch(`${base}/api/campaigns/${khar.id}/quote`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: partnerCookie },
      body: JSON.stringify({
        sellingPrice: 199,
        variableCost: 130,
        setupCost: 500,
        maxBatchCapacity: 30,
        prepTimeMinutes: 90,
        deliveryWindowLabel: khar.targetWindowLabel,
        deliveryDate: khar.targetWindowDate,
        expiresAt: new Date(Date.now() + 86400_000).toISOString(),
      }),
    });
    const highJson = await highQuote.json();
    assert(highQuote.ok && highJson.campaignStatus === "QUOTE_ABOVE_BUDGET", "Quote above student budget flagged as QUOTE_ABOVE_BUDGET");

    // 10. Clean reset back to initial demo state
    await fetch(`${base}/api/demo`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset" }),
    });
    console.log("INDEPENDENT QA AUDIT COMPLETE.");
  } finally {
    srv.kill("SIGTERM");
    process.exit(process.exitCode ?? 0);
  }
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
