# Demonstration Checklist — Swiggy Unlisted

- [ ] App running at `http://localhost:3000` with fresh seeded database (`npm run db:reset` or Demo Mode → Reset)
- [ ] Show personalized student homepage (`/`) for Aditya Baruah (Guwahati → Chennai, ₹150 budget)
- [ ] Show `/onboarding` — optional regional dish suggestions, explicit selection, edit/delete capability
- [ ] Search `Maasor Tenga` on `/search` — show alias matching, search evidence, and Swiggy MCP Inspector (Simulation Mode)
- [ ] Open Masor Tenga campaign (`/campaigns/...`) — verify initial **16 / 20 confirmed**, **−₹120 batch profit**, **Production locked**
- [ ] Verify Predicted Interest (41), Explicit Requests (24), Confirmed Orders (16) are strictly separated
- [ ] Use **Demo Mode** → **Reach 24 confirmed meals** — verify Gross **₹3,576**, Variable **₹2,856**, Setup **₹600**, Profit **+₹120**, **Production unlocked**
- [ ] Switch to **Partner Kitchen** → open `/restaurant` → test invalid quote rejection (e.g. price ≤ variable cost) and verify **Accept viable batch** button
- [ ] Advance batch or simulate fulfilment → open student campaign → submit feedback + repeat intent
- [ ] Check `/restaurant` and `/operations` — verify Masor Tenga now meets all 5 proposed pilot thresholds for permanent menu listing (≥3 batches)
- [ ] Open `/operations` — highlight Demand-to-Supply Funnel, Incremental vs Substitution split, and clearly labelled modelled scenario (`9,600 monthly orders`, `₹14,30,400 gross food sales`)
- [ ] Check **Insufficient Demand** failure case (Demo Mode → View insufficient-demand failure → Assamese Duck Curry `8/18 meals`)
