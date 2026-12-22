"use client";

import React, { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Trash2,
  MapPin,
  Sparkles,
  Info,
  ArrowRight,
  Search,
} from "lucide-react";
import {
  COMMON_ALLERGENS,
  INDIAN_STATES,
  MEAL_WINDOWS,
  ORDERING_DAYS,
  findStateEntry,
} from "@/lib/india-locations";
import { cn, formatINR, safeParseJson } from "@/lib/utils";
import { DietaryMark, DishThumbnail } from "@/components/StatusBadge";

interface Campus {
  id: string;
  name: string;
  city: string;
  neighborhood: string;
}

interface DishItem {
  id: string;
  canonicalName: string;
  dietaryType: string;
  imageUrl: string;
  originStates: string;
  cuisine: { slug: string; name: string };
}

export default function OnboardingPage() {
  const router = useRouter();
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [dishes, setDishes] = useState<DishItem[]>([]);
  const [stateFilter, setStateFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "err" } | null>(null);

  const [name, setName] = useState("Aditya Baruah");
  const [campusId, setCampusId] = useState("");
  const [deliveryLocation, setDeliveryLocation] = useState("Hostel Block C Gate, Adyar Campus");
  const [homeState, setHomeState] = useState("Assam");
  const [hometownCity, setHometownCity] = useState("Guwahati");
  const [dietaryType, setDietaryType] = useState<"VEG" | "NON_VEG" | "EGGETARIAN">("NON_VEG");
  const [allergies, setAllergies] = useState<string[]>([]);
  const [budgetPerMeal, setBudgetPerMeal] = useState(150);
  const [preferredDays, setPreferredDays] = useState<string[]>(["Saturday", "Sunday"]);
  const [preferredMealWindow, setPreferredMealWindow] = useState(MEAL_WINDOWS[1]);
  const [preferredCuisines, setPreferredCuisines] = useState<string[]>(["assamese"]);
  const [favouriteDishIds, setFavouriteDishIds] = useState<string[]>([]);

  useEffect(() => {
    async function load() {
      try {
        const [bRes, pRes] = await Promise.all([
          fetch("/api/bootstrap", { cache: "no-store" }),
          fetch("/api/profile", { cache: "no-store" }),
        ]);
        const bData = await bRes.json();
        const pData = await pRes.json();

        setCampuses(bData.campuses ?? []);
        setDishes(bData.dishes ?? []);

        if (pData.profile) {
          setName(pData.user?.name ?? "Aditya Baruah");
          setCampusId(pData.profile.campusId);
          setDeliveryLocation(pData.profile.deliveryLocation);
          setHomeState(pData.profile.homeState);
          setHometownCity(pData.profile.hometownCity);
          setDietaryType(pData.profile.dietaryType);
          setAllergies(safeParseJson<string[]>(pData.profile.allergies, []));
          setBudgetPerMeal(pData.profile.budgetPerMeal);
          setPreferredDays(safeParseJson<string[]>(pData.profile.preferredDays, ["Sunday"]));
          setPreferredMealWindow(pData.profile.preferredMealWindow);
          setPreferredCuisines(safeParseJson<string[]>(pData.profile.preferredCuisines, []));
          setFavouriteDishIds(
            (pData.profile.preferences ?? []).map((p: { dishId: string }) => p.dishId)
          );
        } else if (bData.campuses?.[0]) {
          setCampusId(bData.campuses[0].id);
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const filteredStates = useMemo(() => {
    const q = stateFilter.trim().toLowerCase();
    if (!q) return INDIAN_STATES;
    return INDIAN_STATES.filter(
      (s) =>
        s.state.toLowerCase().includes(q) ||
        s.cities.some((c) => c.toLowerCase().includes(q))
    );
  }, [stateFilter]);

  const currentStateEntry = findStateEntry(homeState);
  const availableCities = currentStateEntry?.cities ?? ["Other"];

  const suggestedDishes = useMemo(() => {
    return dishes.filter((d) => {
      const states = safeParseJson<string[]>(d.originStates, []);
      return states.some((s) => s.toLowerCase() === homeState.toLowerCase());
    });
  }, [dishes, homeState]);

  const otherDishes = useMemo(() => {
    const suggestedIds = new Set(suggestedDishes.map((d) => d.id));
    return dishes.filter((d) => !suggestedIds.has(d.id));
  }, [dishes, suggestedDishes]);

  const toggleDish = (id: string) => {
    setFavouriteDishIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleDay = (day: string) => {
    setPreferredDays((prev) =>
      prev.includes(day)
        ? prev.length > 1
          ? prev.filter((d) => d !== day)
          : prev
        : [...prev, day]
    );
  };

  const toggleAllergen = (a: string) => {
    setAllergies((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          campusId,
          hometownCity,
          homeState,
          dietaryType,
          allergies,
          budgetPerMeal: Number(budgetPerMeal),
          preferredDays,
          preferredMealWindow,
          deliveryLocation,
          preferredCuisines,
          favouriteDishIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save profile");

      setMessage({
        text:
          data.warnings?.length > 0
            ? `Saved with note: ${data.warnings.join("; ")}`
            : "Food preference profile saved! Returning to your personalized feed.",
        tone: "ok",
      });
      window.dispatchEvent(new Event("unlisted:state-changed"));
      setTimeout(() => router.push("/"), 700);
    } catch (err) {
      setMessage({
        text: err instanceof Error ? err.message : "Could not save profile",
        tone: "err",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("Delete your saved food preference profile? You can re-create it anytime.")) {
      return;
    }
    const res = await fetch("/api/profile", { method: "DELETE" });
    if (res.ok) {
      setFavouriteDishIds([]);
      setMessage({ text: "Preference profile deleted.", tone: "ok" });
      window.dispatchEvent(new Event("unlisted:state-changed"));
    }
  };

  if (loading) {
    return <div className="h-96 rounded-2xl bg-muted animate-pulse" />;
  }

  return (
    <form onSubmit={handleSave} className="max-w-4xl mx-auto space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-ink">
            Personalize your food identity
          </h1>
          <p className="mt-1 text-sm text-ink-secondary max-w-2xl">
            Tell Swiggy Unlisted where you study, your budget, and the dishes you genuinely miss. We use your explicit selections—never assumptions from your hometown alone—to detect local menu gaps.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDelete}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium text-ink-secondary hover:border-crimson-border hover:text-crimson shrink-0"
        >
          <Trash2 className="h-3.5 w-3.5" /> Delete profile
        </button>
      </div>

      {/* Step 1: Campus & Identity */}
      <section className="rounded-2xl border border-border bg-surface p-6 space-y-5 shadow-card">
        <h2 className="text-sm font-bold uppercase tracking-wider text-ink-muted">
          1. Student & Campus Details
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">Your name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-border-strong bg-canvas px-3.5 py-2.5 text-sm focus:border-brand focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">
              Current campus (delivery catchment)
            </label>
            <select
              value={campusId}
              onChange={(e) => setCampusId(e.target.value)}
              className="w-full rounded-xl border border-border-strong bg-canvas px-3.5 py-2.5 text-sm focus:border-brand focus:outline-none"
            >
              {campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} — {c.city}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-ink mb-1.5">
              <MapPin className="inline h-3.5 w-3.5 text-brand mr-1 -mt-0.5" />
              Hostel / Campus drop location
            </label>
            <input
              type="text"
              required
              value={deliveryLocation}
              onChange={(e) => setDeliveryLocation(e.target.value)}
              className="w-full rounded-xl border border-border-strong bg-canvas px-3.5 py-2.5 text-sm focus:border-brand focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Step 2: Searchable Hometown & Region */}
      <section className="rounded-2xl border border-border bg-surface p-6 space-y-5 shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-sm font-bold uppercase tracking-wider text-ink-muted">
            2. Hometown & Regional Cuisine Suggestions
          </h2>
          <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
            <Info className="h-3.5 w-3.5" /> Suggestions are optional—select explicitly
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">Search state or city</label>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-ink-muted absolute left-3 top-3" />
              <input
                type="text"
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value)}
                placeholder="e.g. Assam, Kochi..."
                className="w-full rounded-xl border border-border-strong bg-canvas pl-8 pr-3 py-2 text-sm focus:border-brand focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">Home state / region</label>
            <select
              value={homeState}
              onChange={(e) => {
                const nextState = e.target.value;
                setHomeState(nextState);
                const entry = findStateEntry(nextState);
                if (entry?.cities[0]) setHometownCity(entry.cities[0]);
                if (entry?.suggestedCuisineSlugs) {
                  setPreferredCuisines((prev) =>
                    Array.from(new Set([...prev, ...entry.suggestedCuisineSlugs]))
                  );
                }
              }}
              className="w-full rounded-xl border border-border-strong bg-canvas px-3.5 py-2.5 text-sm focus:border-brand focus:outline-none"
            >
              {filteredStates.map((s) => (
                <option key={s.state} value={s.state}>
                  {s.state} ({s.region})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">Hometown city</label>
            <select
              value={hometownCity}
              onChange={(e) => setHometownCity(e.target.value)}
              className="w-full rounded-xl border border-border-strong bg-canvas px-3.5 py-2.5 text-sm focus:border-brand focus:outline-none"
            >
              {availableCities.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Regional Dish Suggestions */}
        {suggestedDishes.length > 0 && (
          <div className="space-y-3 pt-2">
            <p className="text-xs font-semibold text-ink flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-brand" />
              Optional dishes popular in {homeState} — pick the ones you actually miss
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {suggestedDishes.map((d) => {
                const selected = favouriteDishIds.includes(d.id);
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => toggleDish(d.id)}
                    className={cn(
                      "flex items-center gap-3 rounded-xl border p-2.5 text-left transition-colors",
                      selected
                        ? "border-brand bg-brand-soft"
                        : "border-border bg-canvas hover:border-border-strong"
                    )}
                  >
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-muted">
                      <DishThumbnail src={d.imageUrl} alt={d.canonicalName} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-ink truncate">{d.canonicalName}</p>
                      <DietaryMark type={d.dietaryType} />
                    </div>
                    <div
                      className={cn(
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                        selected
                          ? "border-brand bg-brand text-white"
                          : "border-border-strong bg-surface"
                      )}
                    >
                      {selected && <Check className="h-3 w-3" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Explore all other regional dishes */}
        <div className="space-y-2 pt-2 border-t border-border">
          <p className="text-xs font-semibold text-ink-secondary">
            Explore dishes from other Indian regions (explicitly select any you love)
          </p>
          <div className="flex flex-wrap gap-2">
            {otherDishes.map((d) => {
              const selected = favouriteDishIds.includes(d.id);
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => toggleDish(d.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                    selected
                      ? "border-brand bg-brand-soft text-brand"
                      : "border-border bg-canvas text-ink-secondary hover:border-border-strong"
                  )}
                >
                  {selected && <Check className="h-3 w-3" />}
                  {d.canonicalName}
                  <span className="text-[10px] opacity-70">({d.cuisine.name})</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Step 3: Dietary, Budget & Ordering Window */}
      <section className="rounded-2xl border border-border bg-surface p-6 space-y-5 shadow-card">
        <h2 className="text-sm font-bold uppercase tracking-wider text-ink-muted">
          3. Diet, Allergies, Budget & Ordering Window
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-semibold text-ink mb-2">Dietary preference</label>
            <div className="grid grid-cols-3 gap-2">
              {(["VEG", "EGGETARIAN", "NON_VEG"] as const).map((dt) => (
                <button
                  key={dt}
                  type="button"
                  onClick={() => setDietaryType(dt)}
                  className={cn(
                    "rounded-xl border py-2.5 text-xs font-semibold transition-colors",
                    dietaryType === dt
                      ? "border-brand bg-brand-soft text-brand"
                      : "border-border bg-canvas text-ink-secondary"
                  )}
                >
                  {dt === "NON_VEG" ? "Non-veg" : dt === "EGGETARIAN" ? "Egg" : "Veg"}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-2">
              Preferred meal budget: <span className="font-mono text-brand">{formatINR(budgetPerMeal)}</span>
            </label>
            <input
              type="range"
              min={80}
              max={350}
              step={5}
              value={budgetPerMeal}
              onChange={(e) => setBudgetPerMeal(Number(e.target.value))}
              className="w-full accent-[#FC5A1C]"
            />
            <div className="flex justify-between text-[11px] font-mono text-ink-muted mt-1">
              <span>₹80</span>
              <span>₹150</span>
              <span>₹250</span>
              <span>₹350</span>
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-ink mb-2">Allergies & restrictions</label>
            <div className="flex flex-wrap gap-2">
              {COMMON_ALLERGENS.map((a) => {
                const active = allergies.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleAllergen(a)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-medium",
                      active
                        ? "border-crimson bg-crimson-soft text-crimson"
                        : "border-border bg-canvas text-ink-secondary"
                    )}
                  >
                    {a}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-2">Preferred days</label>
            <div className="flex flex-wrap gap-1.5">
              {ORDERING_DAYS.map((day) => {
                const active = preferredDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    className={cn(
                      "rounded-lg border px-2.5 py-1.5 text-xs font-medium",
                      active
                        ? "border-ink bg-ink text-white"
                        : "border-border bg-canvas text-ink-secondary"
                    )}
                  >
                    {day.slice(0, 3)}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-2">Preferred meal window</label>
            <select
              value={preferredMealWindow}
              onChange={(e) => setPreferredMealWindow(e.target.value)}
              className="w-full rounded-xl border border-border-strong bg-canvas px-3.5 py-2.5 text-sm focus:border-brand focus:outline-none"
            >
              {MEAL_WINDOWS.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {message && (
        <div
          className={cn(
            "rounded-xl border px-4 py-3 text-sm font-medium",
            message.tone === "ok"
              ? "border-forest-border bg-forest-soft text-forest"
              : "border-crimson-border bg-crimson-soft text-crimson"
          )}
        >
          {message.text}
        </div>
      )}

      <div className="flex items-center justify-end gap-3 pb-6">
        <button
          type="button"
          onClick={() => router.push("/")}
          className="rounded-xl border border-border bg-surface px-5 py-2.5 text-sm font-semibold text-ink-secondary hover:bg-muted"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-brand px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
        >
          {saving ? "Saving profile..." : `Save profile (${favouriteDishIds.length} dishes)`}
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </form>
  );
}
