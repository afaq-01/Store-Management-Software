import React, { useEffect, useMemo, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Boxes, Undo2, X } from "lucide-react";

import Sidebar from "../Components/Sidebar";
import Header from "../Components/Header";
import Footer from "../Components/Footer";
import InvoiceHistory from "../Components/InvoiceHistory";
import { listPurchases, listSales, listItems, returnSaleLine } from "../Data/itemsApi";

/* ---------------- Helpers ---------------- */
const fmtDateTime = (iso) =>
  new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const localDay = (iso) => new Date(iso).toLocaleDateString("en-CA"); // YYYY-MM-DD, in the computer's time zone
const asList = (data) => (Array.isArray(data) ? data : data?.results ?? []);

// The server explains a refused action in { detail: "..." }. Turn that into one sentence.
const flat = (v) =>
  Array.isArray(v) ? v.flatMap(flat) : v && typeof v === "object" ? Object.values(v).flatMap(flat) : [String(v)];
const apiMessage = (err) => (err.fieldErrors?.detail ? flat(err.fieldErrors.detail).join(" ") : err.message);

const inputCls =
  "rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-500/60 focus:outline-none";
const panelCls = "flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900/60";

const TYPE_FILTERS = [
  { key: "all", label: "All" },
  { key: "in", label: "Came in" },
  { key: "out", label: "Went out" },
];

/* ---------------- Tab 1: Item history ---------------- */
function ItemHistory({ movements, query, loading, error, onRetry, notice, onDismissNotice, busyId, onAction }) {
  const [type, setType] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const q = query.trim().toLowerCase();

  const shown = useMemo(
    () =>
      movements.filter(
        (m) =>
          (type === "all" || m.type === type) &&
          (!q || m.name.toLowerCase().includes(q) || (m.barcode || "").toLowerCase().includes(q)) &&
          (!from || localDay(m.at) >= from) &&
          (!to || localDay(m.at) <= to)
      ),
    [movements, type, q, from, to]
  );

  const cameIn = shown.filter((m) => m.type === "in").length;
  const wentOut = shown.filter((m) => m.type === "out").length;
  const itemCount = new Set(shown.map((m) => m.name.toLowerCase())).size;

  const cards = [
    { label: "Stock-in entries", value: cameIn, icon: ArrowDownToLine, box: "bg-emerald-500/20 text-emerald-400" },
    { label: "Stock-out entries", value: wentOut, icon: ArrowUpFromLine, box: "bg-orange-500/20 text-orange-400" },
    { label: "Items involved", value: itemCount, icon: Boxes, box: "bg-blue-500/20 text-sky-400" },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {error && (
        <div className="flex shrink-0 items-center gap-3 rounded-xl border border-red-500/50 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
          <span>{error}</span>
          <button onClick={onRetry} className="ml-auto rounded-lg bg-slate-800 px-3 py-1 text-slate-200 hover:bg-slate-700">Try again</button>
        </div>
      )}

      {notice && (
        <div
          className={`flex shrink-0 items-center gap-3 rounded-xl border px-4 py-2.5 text-sm ${
            notice.type === "ok"
              ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-300"
              : "border-red-500/50 bg-red-500/10 text-red-300"
          }`}
        >
          <span>{notice.text}</span>
          <button onClick={onDismissNotice} className="ml-auto text-xs opacity-80 hover:opacity-100">Dismiss</button>
        </div>
      )}

      {/* Summary cards for what is currently shown */}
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

      <section className={`${panelCls} flex-1`}>
        {/* Filters */}
        <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-white/5 px-4 py-3">
          <div className="flex gap-1 rounded-xl bg-slate-950/60 p-1">
            {TYPE_FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setType(f.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  type === f.key ? "bg-sky-600 text-white" : "text-slate-300 hover:bg-slate-800"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-slate-400">
              From
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={`${inputCls} [color-scheme:dark]`} />
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-400">
              To
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={`${inputCls} [color-scheme:dark]`} />
            </label>
            {(from || to) && (
              <button onClick={() => { setFrom(""); setTo(""); }} className="text-xs text-slate-400 hover:text-white">
                Clear dates
              </button>
            )}
          </div>
        </div>

        {/* History: newest first */}
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="sticky top-0 z-10 bg-slate-900 text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Date and time</th>
                <th className="px-4 py-3 font-medium">Item</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 text-right font-medium">Quantity</th>
                <th className="px-4 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {shown.map((m) => {
                const busy = busyId === m.id;
                return (
                  <tr key={m.id} className="hover:bg-white/[0.03]">
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-300">{fmtDateTime(m.at)}</td>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-white">{m.name}</div>
                      {m.barcode && <div className="text-xs text-slate-500">{m.barcode}</div>}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-block whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-medium ${
                          m.type === "in"
                            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400"
                            : "border-orange-500/40 bg-orange-500/15 text-orange-400"
                        }`}
                      >
                        {m.type === "in" ? "Came in" : "Went out"}
                      </span>
                    </td>
                    <td className={`whitespace-nowrap px-4 py-2.5 text-right font-semibold ${m.type === "in" ? "text-emerald-400" : "text-orange-400"}`}>
                      {m.type === "in" ? "+" : "−"}{m.qty} {m.unit}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {m.type === "out" ? (
                        <button
                          onClick={() => onAction(m)}
                          disabled={busy}
                          title="Put this item back into stock"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-xs font-medium text-sky-300 transition hover:bg-sky-500/25 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Undo2 className="h-3.5 w-3.5" /> {busy ? "Returning..." : "Return"}
                        </button>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {shown.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-14 text-center text-slate-500">
                    {loading
                      ? "Loading history..."
                      : movements.length === 0 && !error
                        ? "No history yet. Stock appears here after you save a purchase invoice or complete a sale."
                        : "Nothing matches your filters."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/* ---------------- Return window: how many to take back ---------------- */
function ReturnModal({ item, busy, onClose, onConfirm }) {
  const [qty, setQty] = useState(String(item.qty)); // starts with everything that was sold
  const n = Number(qty);
  const valid = Number.isInteger(n) && n >= 1 && n <= item.qty;
  const stays = valid ? item.qty - n : item.qty;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={busy ? undefined : onClose}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); if (valid && !busy) onConfirm(n); }}
        className="w-full max-w-sm rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Return item</h2>
          <button type="button" onClick={onClose} disabled={busy} className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white disabled:opacity-50">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="rounded-xl border border-white/5 bg-slate-950/50 px-3 py-2.5">
          <div className="font-semibold text-white">{item.name}</div>
          <div className="text-xs text-slate-400">Sold {item.qty} {item.unit} · {fmtDateTime(item.at)}</div>
        </div>

        <label className="mt-4 block text-xs text-slate-400">
          How many {item.unit} do you want to return?
          <div className="mt-1 flex items-center gap-2">
            <input
              autoFocus
              inputMode="numeric"
              value={qty}
              onChange={(e) => setQty(e.target.value.replace(/\D/g, "").slice(0, 6))}
              onFocus={(e) => e.target.select()}
              className={`${inputCls} w-28 text-center text-base font-semibold`}
            />
            <button
              type="button"
              onClick={() => setQty(String(item.qty))}
              className="rounded-lg border border-white/10 bg-slate-800 px-3 py-2 text-xs text-slate-200 hover:bg-slate-700"
            >
              All ({item.qty})
            </button>
          </div>
        </label>

        <p className={`mt-2 min-h-[2.25rem] text-xs ${valid ? "text-slate-400" : "text-red-400"}`}>
          {valid
            ? stays === 0
              ? `All of it goes back into stock and this sale entry is removed.`
              : `${n} ${item.unit} go back into stock. ${stays} ${item.unit} stay sold.`
            : `Enter a whole number from 1 to ${item.qty}.`}
        </p>

        <div className="mt-3 flex justify-end gap-3">
          <button type="button" onClick={onClose} disabled={busy}
            className="rounded-lg bg-slate-800 px-4 py-2 text-sm text-slate-200 hover:bg-slate-700 disabled:opacity-60">
            Cancel
          </button>
          <button type="submit" disabled={!valid || busy}
            className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50">
            {busy ? "Returning..." : valid ? `Return ${n}` : "Return"}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ---------------- Page ---------------- */
export default function Reports() {
  const [tab, setTab] = useState("history");
  const [query, setQuery] = useState("");
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null); // the row whose Return is running
  const [notice, setNotice] = useState(null); // { type: "ok" | "error", text }
  const [returning, setReturning] = useState(null); // the "Went out" row whose Return window is open

  // Came in = every line of a saved purchase invoice. Went out = every line of a completed sale.
  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [purchases, sales, items] = await Promise.all([listPurchases(), listSales(), listItems()]);
      const barcodeById = new Map(asList(items).map((i) => [i.id, i.barcode]));

      const cameIn = asList(purchases).flatMap((p) =>
        p.lines.map((l, i) => ({
          id: `in-${p.id}-${i}`, // position in the invoice: "Came in" rows have no buttons, so no line id is needed
          at: p.created_at, // when the invoice was saved into the system
          type: "in",
          name: l.name,
          barcode: l.barcode || barcodeById.get(l.item) || "",
          qty: l.qty,
          unit: l.unit,
        }))
      );
      const wentOut = asList(sales).flatMap((s) =>
        s.lines.map((l) => ({
          id: `out-${s.id}-${l.id}`,
          saleId: s.id,
          lineId: l.id,
          at: s.created_at, // when the sale was completed
          type: "out",
          name: l.name,
          barcode: barcodeById.get(l.item) || "",
          qty: l.qty,
          unit: l.unit,
        }))
      );

      setMovements([...cameIn, ...wentOut].sort((a, b) => new Date(b.at) - new Date(a.at))); // newest first
    } catch (err) {
      setMovements([]);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Reload every time the Item history tab is opened, so new sales and invoices show up
  useEffect(() => {
    if (tab === "history") load();
  }, [tab]);

  // Return puts the chosen quantity of a "Went out" row back into stock.
  // Returning everything removes that line from the sale; returning part of it shrinks the line.
  const handleReturn = async (m, qty) => {
    setBusyId(m.id);
    setNotice(null);
    try {
      await returnSaleLine(m.saleId, m.lineId, qty);
      setReturning(null);
      setNotice({
        type: "ok",
        text:
          qty === m.qty
            ? `${qty} ${m.unit} of ${m.name} returned to stock.`
            : `${qty} of ${m.qty} ${m.unit} of ${m.name} returned to stock. ${m.qty - qty} ${m.unit} stay sold.`,
      });
      await load();
    } catch (err) {
      setReturning(null);
      setNotice({ type: "error", text: apiMessage(err) });
    } finally {
      setBusyId(null);
    }
  };

  const tabs = [
    { key: "history", label: "Item history" },
    { key: "invoiceHistory", label: "Invoice history" },
  ];

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-[#0b1020] via-[#0a0f1f] to-[#0c1226] font-sans text-slate-200 lg:h-screen lg:overflow-hidden">
      <Sidebar active="Reports" />

      <div className="flex min-w-0 flex-1 flex-col lg:h-full">
        <Header
          title="Reports"
          subtitle="See when stock came in and went out, and review your invoices."
          searchValue={query}
          onSearch={setQuery}
          placeholder="Search items by name or barcode..."
        />

        <main className="flex min-h-0 flex-1 flex-col gap-3 px-6 py-4">
          <div className="flex shrink-0 gap-2">
            {tabs.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
                  tab === t.key ? "bg-blue-600 text-white" : "bg-slate-900/70 text-slate-300 hover:bg-slate-800"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === "history" ? (
            <ItemHistory
              movements={movements}
              query={query}
              loading={loading}
              error={error}
              onRetry={load}
              notice={notice}
              onDismissNotice={() => setNotice(null)}
              busyId={busyId}
              onAction={setReturning}
            />
          ) : (
            <InvoiceHistory />
          )}
        </main>

        <Footer author="Afaq Ahmad" />
      </div>

      {returning && (
        <ReturnModal
          item={returning}
          busy={busyId === returning.id}
          onClose={() => setReturning(null)}
          onConfirm={(qty) => handleReturn(returning, qty)}
        />
      )}
    </div>
  );
}