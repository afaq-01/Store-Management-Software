import React, { Fragment, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, FileText, Receipt, Trash2, Wallet } from "lucide-react";

import { listPurchases, listSales, deletePurchase } from "../Data/itemsApi";

/* ---------------- Helpers ---------------- */
const pkr = (n) => `PKR ${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const fmtDate = (ms) => new Date(ms).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
const fmtTime = (ms) => new Date(ms).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
const fmtIso = (iso) => (iso ? fmtDate(new Date(`${iso}T00:00:00`).getTime()) : "—");
const asList = (data) => (Array.isArray(data) ? data : data?.results ?? []);

const inputCls =
  "rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-500/60 focus:outline-none";

// Both kinds of record are turned into the same shape, so one table can show either.
const fromPurchase = (p) => ({
  id: p.id,
  key: `p${p.id}`,
  number: p.no,
  party: p.supplier,
  when: new Date(`${p.receive_date}T00:00:00`).getTime(), // the day the stock was received
  showTime: false,
  day: p.receive_date, // YYYY-MM-DD, used by the date filter
  total: Number(p.total),
  lines: p.lines.map((l) => ({
    name: l.name,
    qty: l.qty,
    unit: l.unit,
    price: Number(l.purchase_price),
    extra: [l.batch && `Batch ${l.batch}`, l.expiry && `Exp ${fmtIso(l.expiry)}`].filter(Boolean).join(" · "),
    amount: Number(l.gross),
  })),
});

const fromSale = (s) => ({
  key: `s${s.id}`,
  number: s.number,
  party: "Counter sale",
  when: new Date(s.created_at).getTime(),
  showTime: true,
  day: new Date(s.created_at).toLocaleDateString("en-CA"), // local YYYY-MM-DD
  total: Number(s.total),
  lines: s.lines.map((l) => ({
    name: l.name,
    qty: l.qty,
    unit: l.unit,
    price: Number(l.price),
    extra: "",
    amount: Number(l.total),
  })),
});

const MODES = {
  purchases: { label: "Purchase invoices", load: listPurchases, convert: fromPurchase, partyLabel: "Supplier", noun: "invoice" },
  sales: { label: "Sales receipts", load: listSales, convert: fromSale, partyLabel: "Type", noun: "receipt" },
};

/* ---------------- Component ---------------- */
export default function InvoiceHistory() {
  const [mode, setMode] = useState("purchases");
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [openKey, setOpenKey] = useState(null);
  const [deletingKey, setDeletingKey] = useState(null);

  const cfg = MODES[mode];

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const data = asList(await cfg.load());
      setRecords(data.map(cfg.convert).sort((a, b) => b.when - a.when));
    } catch (err) {
      setRecords([]);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (r) => {
    const ok = window.confirm(
      `Delete invoice ${r.number}?\n\nThe invoice record is removed, but the stock it added stays in your inventory.`
    );
    if (!ok) return;
    setDeletingKey(r.key);
    try {
      await deletePurchase(r.id);
      setRecords((list) => list.filter((x) => x.key !== r.key));
      setOpenKey(null);
    } catch (err) {
      window.alert(err.message);
    } finally {
      setDeletingKey(null);
    }
  };

  useEffect(() => {
    setOpenKey(null);
    load();
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter(
      (r) =>
        (!q ||
          r.number.toLowerCase().includes(q) ||
          r.party.toLowerCase().includes(q) ||
          r.lines.some((l) => l.name.toLowerCase().includes(q))) &&
        (!from || r.day >= from) &&
        (!to || r.day <= to)
    );
  }, [records, search, from, to]);

  const grandTotal = shown.reduce((t, r) => t + r.total, 0);
  const itemCount = shown.reduce((t, r) => t + r.lines.reduce((n, l) => n + l.qty, 0), 0);

  const cards = [
    { label: mode === "purchases" ? "Invoices" : "Receipts", value: shown.length, icon: FileText, box: "bg-blue-500/20 text-sky-400" },
    { label: "Items", value: itemCount, icon: Receipt, box: "bg-purple-500/20 text-purple-400" },
    { label: mode === "purchases" ? "Total purchased" : "Total sold", value: pkr(grandTotal), icon: Wallet, box: "bg-emerald-500/20 text-emerald-400" },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {/* Which records to show */}
      <div className="flex shrink-0 flex-wrap items-center gap-3">
        <div className="flex gap-1 rounded-xl bg-slate-900/70 p-1">
          {Object.entries(MODES).map(([key, m]) => (
            <button
              key={key}
              onClick={() => setMode(key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${mode === key ? "bg-sky-600 text-white" : "text-slate-300 hover:bg-slate-800"
                }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Search ${cfg.noun} no., ${mode === "purchases" ? "supplier" : "type"} or item...`}
          className={`${inputCls} w-64`}
        />
        <label className="flex items-center gap-2 text-xs text-slate-400">
          From
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={`${inputCls} [color-scheme:dark]`} />
        </label>
        <label className="flex items-center gap-2 text-xs text-slate-400">
          To
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={`${inputCls} [color-scheme:dark]`} />
        </label>
        {(from || to || search) && (
          <button
            onClick={() => { setFrom(""); setTo(""); setSearch(""); }}
            className="text-xs text-slate-400 hover:text-white"
          >
            Clear filters
          </button>
        )}
      </div>

      {error && (
        <div className="flex shrink-0 items-center gap-3 rounded-xl border border-red-500/50 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
          <span>{error}</span>
          <button onClick={load} className="ml-auto rounded-lg bg-slate-800 px-3 py-1 text-slate-200 hover:bg-slate-700">Try again</button>
        </div>
      )}

      {/* Summary cards */}
      <div className="grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-3">
        {cards.map(({ label, value, icon: Icon, box }) => (
          <div key={label} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-slate-900/60 p-3">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${box}`}>
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs text-slate-400">{label}</div>
              <div className="text-xl font-bold leading-tight text-white">{loading ? "…" : value}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Records: click one to see its items */}
      <section className="min-h-0 flex-1 overflow-auto rounded-2xl border border-white/10 bg-slate-900/60">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="sticky top-0 z-10 bg-slate-900 text-left text-xs uppercase tracking-wide text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">{mode === "purchases" ? "Invoice no." : "Receipt no."}</th>
              <th className="px-4 py-3 font-medium">{cfg.partyLabel}</th>
              <th className="px-4 py-3 font-medium">{mode === "purchases" ? "Received" : "Date and time"}</th>
              <th className="px-4 py-3 text-right font-medium">Items</th>
              <th className="px-4 py-3 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const open = openKey === r.key;
              return (
                <Fragment key={r.key}>
                  <tr
                    onClick={() => setOpenKey(open ? null : r.key)}
                    className="cursor-pointer border-t border-white/5 hover:bg-white/[0.03]"
                  >
                    <td className="px-4 py-2.5 font-semibold text-white">
                      <span className="flex items-center gap-2">
                        {open ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
                        {r.number}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-300">{r.party}</td>
                    <td className="px-4 py-2.5 text-slate-300">
                      {fmtDate(r.when)}{r.showTime ? ` · ${fmtTime(r.when)}` : ""}
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-300">{r.lines.reduce((n, l) => n + l.qty, 0)}</td>
                    <td className="px-4 py-2.5 text-right font-semibold text-emerald-400">{pkr(r.total)}</td>
                  </tr>
                  {open && (
                    <tr>
                      <td colSpan={5} className="px-4 pb-4 pt-1">
                        <div className="overflow-hidden rounded-xl border border-slate-200 border-l-4 border-l-sky-500 bg-white shadow-lg shadow-black/30">
                          {/* Header strip */}
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
                            <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                              {r.lines.length} item{r.lines.length === 1 ? "" : "s"} in {r.number}
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="text-xs text-slate-500">
                                {r.party} · {fmtDate(r.when)}{r.showTime ? ` · ${fmtTime(r.when)}` : ""}
                              </span>
                              {mode === "purchases" && (
                                <button
                                  onClick={() => handleDelete(r)}
                                  disabled={deletingKey === r.key}
                                  className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-600 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" /> {deletingKey === r.key ? "Deleting..." : "Delete"}
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Items */}
                          <table className="w-full text-xs text-black">
                            <thead className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                              <tr>
                                <th className="px-4 py-2 font-medium">Item</th>
                                <th className="hidden px-4 py-2 font-medium md:table-cell">Details</th>
                                <th className="px-4 py-2 font-medium">Qty</th>
                                <th className="px-4 py-2 text-right font-medium">Price</th>
                                <th className="px-4 py-2 text-right font-medium">Amount</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {r.lines.map((l, i) => (
                                <tr key={i} className="transition hover:bg-sky-50">
                                  <td className="px-4 py-2 font-semibold text-black">{l.name}</td>
                                  <td className="hidden px-4 py-2 text-slate-500 md:table-cell">{l.extra || "—"}</td>
                                  <td className="whitespace-nowrap px-4 py-2 text-slate-800">{l.qty} {l.unit}</td>
                                  <td className="whitespace-nowrap px-4 py-2 text-right text-slate-800">{pkr(l.price)}</td>
                                  <td className="whitespace-nowrap px-4 py-2 text-right font-semibold text-black">{pkr(l.amount)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>

                          {/* Total bar */}
                          <div className="flex items-center justify-between border-t border-slate-200 bg-emerald-50 px-4 py-2.5">
                            <span className="text-xs font-medium text-emerald-800">Invoice total</span>
                            <span className="text-sm font-bold text-emerald-700">{pkr(r.total)}</span>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {shown.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-14 text-center text-slate-500">
                  {loading
                    ? "Loading..."
                    : records.length === 0 && !error
                      ? mode === "purchases"
                        ? "No purchase invoices yet. Save one from the Add Item page."
                        : "No sales yet. Completed sales from the Dashboard appear here."
                      : "Nothing matches your filters."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}