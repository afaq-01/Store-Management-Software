import React, { Fragment, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

import Sidebar from "../Components/Sidebar";
import Header from "../Components/Header";
import Footer from "../Components/Footer";
import { listSales } from "../Data/itemsApi";

/* ---------------- Helpers ---------------- */
const money = (n) => `PKR ${Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const fmtTime = (ms) => new Date(ms).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
const fmtDay = (d) => d.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
const pad = (n) => String(n).padStart(2, "0");
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// White dropdowns with black text (the Month and Year lists)
const selectCls =
  "rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-black shadow-sm [color-scheme:light] focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30";

// Turns a sale from the server into the shape this page uses.
// Server: { id, number, created_at, total, profit, lines: [{ name, unit, qty, price, total }] }
const toSale = (s) => ({
  id: s.id,
  number: s.number,
  date: new Date(s.created_at).getTime(),
  total: Number(s.total),
  profit: Number(s.profit), // profit stored with the sale when it was made
  itemCount: s.lines.reduce((n, l) => n + l.qty, 0),
  summary: s.lines.map((l) => `${l.name} ×${l.qty}`).join(", "),
});

/* ---------------- Page ---------------- */
export default function Sales() {
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const now = new Date();
  const [month, setMonth] = useState(now.getMonth()); // 0-11
  const [year, setYear] = useState(now.getFullYear());
  const [query, setQuery] = useState("");
  const [openKey, setOpenKey] = useState(null);

  const load = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const data = await listSales();
      setSales(data.map(toSale).sort((a, b) => b.date - a.date)); // newest first
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  // Years that exist in the data (always include the current year), newest first
  const years = useMemo(() => {
    const set = new Set(sales.map((x) => new Date(x.date).getFullYear()));
    set.add(now.getFullYear());
    return [...set].sort((a, b) => b - a);
  }, [sales]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sales of the selected month + year (and the search text, if any)
  const q = query.trim().toLowerCase();
  const monthSales = useMemo(
    () =>
      sales.filter((x) => {
        const d = new Date(x.date);
        return (
          d.getFullYear() === year &&
          d.getMonth() === month &&
          (!q || x.number.toLowerCase().includes(q) || String(x.id).includes(q) || x.summary.toLowerCase().includes(q))
        );
      }),
    [sales, month, year, q]
  );

  const yearRevenue = useMemo(
    () => sales.filter((x) => new Date(x.date).getFullYear() === year).reduce((t, x) => t + x.total, 0),
    [sales, year]
  );

  // One row per day that has sales, newest day first (with that day's revenue and profit)
  const days = useMemo(() => {
    const map = new Map();
    for (const x of monthSales) {
      const d = new Date(x.date); d.setHours(0, 0, 0, 0);
      const key = dayKey(d);
      if (!map.has(key)) map.set(key, { key, date: d, list: [], revenue: 0, profit: 0, items: 0 });
      const g = map.get(key);
      g.list.push(x); g.revenue += x.total; g.profit += x.profit; g.items += x.itemCount;
    }
    return [...map.values()].sort((a, b) => b.date - a.date);
  }, [monthSales]);

  const monthRevenue = monthSales.reduce((t, x) => t + x.total, 0);
  const monthProfit = monthSales.reduce((t, x) => t + x.profit, 0);
  const todayKey = dayKey(new Date());
  // Today's profit covers every sale made today, whatever month, year or search is selected above
  const todayProfit = sales
    .filter((x) => dayKey(new Date(x.date)) === todayKey)
    .reduce((t, x) => t + x.profit, 0);

  const cards = [
    { label: "Today's Profit", value: money(todayProfit), negative: todayProfit < 0, tone: "from-emerald-900/70 to-emerald-950/70 border-emerald-500/30" },
    { label: `${MONTHS[month]} ${year} Profit`, value: money(monthProfit), tone: "from-purple-900/70 to-purple-950/70 border-purple-500/30" },
    { label: `${MONTHS[month]} ${year} Revenue`, value: money(monthRevenue), tone: "from-blue-900/70 to-blue-950/70 border-blue-500/30" },
    { label: `${year} Total Revenue`, value: money(yearRevenue), tone: "from-orange-900/70 to-orange-950/70 border-orange-500/30" },
  ];

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-[#0b1020] via-[#0a0f1f] to-[#0c1226] font-sans text-slate-200 lg:h-screen lg:overflow-hidden">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col lg:h-full">
        <Header
          title="Sales History"
          subtitle="Pick a month and year to see the sales of each day. Sales are kept for this year and last year."
          searchValue={query}
          onSearch={setQuery}
          placeholder="Search receipt # or item..."
        />

        <main className="flex min-h-0 flex-1 flex-col gap-3 px-6 py-4">
          {loadError && (
            <div className="flex shrink-0 items-center gap-3 rounded-xl border border-red-500/50 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
              <span>{loadError}</span>
              <button onClick={load} className="ml-auto rounded-lg bg-slate-800 px-3 py-1 text-slate-200 hover:bg-slate-700">Try again</button>
            </div>
          )}

          {/* Month / Year selectors */}
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-slate-400">
              Month
              <select
                value={month}
                onChange={(e) => { setMonth(Number(e.target.value)); setOpenKey(null); }}
                className={selectCls}
              >
                {MONTHS.map((m, i) => (
                  <option key={m} value={i} className="bg-white text-black">{m}</option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-400">
              Year
              <select
                value={year}
                onChange={(e) => { setYear(Number(e.target.value)); setOpenKey(null); }}
                className={selectCls}
              >
                {years.map((y) => (
                  <option key={y} value={y} className="bg-white text-black">{y}</option>
                ))}
              </select>
            </label>
            <span className="ml-auto text-xs text-slate-500">
              {loading ? "Loading..." : `${days.length} day${days.length === 1 ? "" : "s"} with sales`}
            </span>
          </div>

          {/* Summary cards for the selected month / year */}
          <div className="grid shrink-0 grid-cols-2 gap-3 xl:grid-cols-4">
            {cards.map((c) => (
              <div key={c.label} className={`rounded-2xl border bg-gradient-to-br p-3 ${c.tone}`}>
                <div className="truncate text-xs text-slate-300">{c.label}</div>
                <div className={`text-2xl font-bold leading-tight ${c.negative ? "text-red-300" : "text-white"}`}>{c.value}</div>
              </div>
            ))}
          </div>

          {/* Day-by-day table — click a day to see its receipts */}
          <section className="min-h-0 flex-1 overflow-auto rounded-2xl border border-white/10 bg-slate-900/60">
            <table className="w-full min-w-[680px] text-sm">
              <thead className="sticky top-0 z-10 bg-slate-900 text-left text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Day</th>
                  <th className="px-4 py-3 text-right font-medium">Sales</th>
                  <th className="px-4 py-3 text-right font-medium">Items</th>
                  <th className="px-4 py-3 text-right font-medium">Avg sale</th>
                  <th className="px-4 py-3 text-right font-medium">Revenue</th>
                  <th className="px-4 py-3 text-right font-medium">Profit</th>
                </tr>
              </thead>
              <tbody>
                {days.map((g) => {
                  const open = openKey === g.key;
                  return (
                    <Fragment key={g.key}>
                      <tr
                        onClick={() => setOpenKey(open ? null : g.key)}
                        className="cursor-pointer border-t border-white/5 hover:bg-white/[0.03]"
                      >
                        <td className="px-4 py-2.5 font-semibold text-white">
                          <span className="flex items-center gap-2">
                            {open
                              ? <ChevronDown className="h-4 w-4 text-slate-400" />
                              : <ChevronRight className="h-4 w-4 text-slate-400" />}
                            {fmtDay(g.date)}
                            {g.key === todayKey && (
                              <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-medium text-sky-300">Today</span>
                            )}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right text-slate-300">{g.list.length}</td>
                        <td className="px-4 py-2.5 text-right text-slate-300">{g.items}</td>
                        <td className="px-4 py-2.5 text-right text-slate-300">{money(Math.round(g.revenue / g.list.length))}</td>
                        <td className="px-4 py-2.5 text-right font-semibold text-emerald-400">{money(g.revenue)}</td>
                        <td className={`px-4 py-2.5 text-right font-semibold ${g.profit >= 0 ? "text-purple-300" : "text-red-400"}`}>
                          {money(g.profit)}
                        </td>
                      </tr>

                      {open && (
                        <tr>
                          <td colSpan={6} className="px-4 pb-4 pt-1">
                            <div className="overflow-hidden rounded-xl border border-slate-200 border-l-4 border-l-sky-500 bg-white shadow-lg shadow-black/30">
                              {/* Header strip */}
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
                                <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                                  {g.list.length} sale{g.list.length === 1 ? "" : "s"} · {g.items} item{g.items === 1 ? "" : "s"}
                                </div>
                                <div className="text-xs text-slate-500">{fmtDay(g.date)}</div>
                              </div>

                              {/* Receipts of the day */}
                              <table className="w-full text-xs text-black">
                                <thead className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                                  <tr>
                                    <th className="px-4 py-2 font-medium">Receipt</th>
                                    <th className="px-4 py-2 font-medium">Time</th>
                                    <th className="px-4 py-2 font-medium">Items</th>
                                    <th className="px-4 py-2 text-right font-medium">Profit</th>
                                    <th className="px-4 py-2 text-right font-medium">Total</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {g.list.map((x) => (
                                    <tr key={x.id} className="transition hover:bg-sky-50">
                                      <td className="whitespace-nowrap px-4 py-2 font-semibold text-black">{x.number}</td>
                                      <td className="whitespace-nowrap px-4 py-2 text-slate-600">{fmtTime(x.date)}</td>
                                      <td className="px-4 py-2 text-slate-700">{x.summary}</td>
                                      <td className={`whitespace-nowrap px-4 py-2 text-right font-medium ${x.profit >= 0 ? "text-purple-700" : "text-red-600"}`}>
                                        {money(x.profit)}
                                      </td>
                                      <td className="whitespace-nowrap px-4 py-2 text-right font-semibold text-black">{money(x.total)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>

                              {/* Day totals */}
                              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-emerald-50 px-4 py-2.5">
                                <span className="text-xs font-medium text-emerald-800">Day total</span>
                                <div className="flex items-center gap-5 text-sm">
                                  <span className="text-slate-600">
                                    Revenue <b className="ml-1 text-emerald-700">{money(g.revenue)}</b>
                                  </span>
                                  <span className="text-slate-600">
                                    Profit <b className={`ml-1 ${g.profit >= 0 ? "text-purple-700" : "text-red-600"}`}>{money(g.profit)}</b>
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
                {days.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-14 text-center text-slate-500">
                      {loading
                        ? "Loading sales..."
                        : sales.length === 0 && !loadError
                          ? "No sales yet. Completed sales from the Dashboard will appear here."
                          : `No sales in ${MONTHS[month]} ${year}.`}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>
        </main>

        <Footer author="Afaq Ahmad" year={2026} />
      </div>
    </div>
  );
}