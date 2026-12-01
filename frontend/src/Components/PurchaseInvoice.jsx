import React, { useState } from "react";
import { Plus, Trash2, Search, X, ChevronDown } from "lucide-react";

import {
  loadSuppliers, addSupplier, loadPurchases, nextPurchaseNo, savePurchase, deletePurchase,
} from "../Data/purchaseStore";

/* ---------------- Helpers ---------------- */
const UNITS = ["Pcs", "Box", "Carton", "Pack", "Dozen", "Kg", "Litre"];
const todayStr = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD
const pkr = (n) => `PKR ${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const newRow = () => ({ key: Date.now() + Math.random(), itemId: "", qty: 1, unit: "Pcs", salePrice: 0, disc: 0, purPrice: 0, batch: "", expiry: "" });
const gross = (r) => Number(r.qty) * Number(r.purPrice) * (1 - (Number(r.disc) || 0) / 100);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const inputCls =
  "w-full rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-500/60 focus:outline-none";
const cellCls =
  "w-full rounded-md border border-white/10 bg-slate-950/60 px-2 py-1.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-500/60 focus:outline-none";

export const printInvoice = (inv) => {
  const w = window.open("", "_blank", "width=950,height=700");
  if (!w) return;
  const rows = inv.lines.map((l) =>
    `<tr><td>${esc(l.name)}</td><td>${l.qty} ${esc(l.unit)}</td><td>${l.salePrice}</td><td>${l.disc}%</td><td>${l.purPrice}</td><td>${esc(l.batch)}</td><td>${esc(l.expiry)}</td><td style="text-align:right">${l.gross.toFixed(2)}</td></tr>`
  ).join("");
  w.document.write(`<html><head><title>${esc(inv.no)}</title><style>
    body{font-family:Arial,sans-serif;padding:24px;color:#111}
    table{width:100%;border-collapse:collapse;margin-top:16px;font-size:13px}
    th,td{border:1px solid #bbb;padding:6px 8px;text-align:left} th{background:#eee}
  </style></head><body>
    <h2>Purchase Invoice</h2>
    <div>Invoice No: <b>${esc(inv.no)}</b> &nbsp; Invoice date: ${esc(inv.invDate)} &nbsp; Receive date: ${esc(inv.recvDate)}</div>
    <div>Supplier: <b>${esc(inv.supplier)}</b></div>
    <table><tr><th>Product</th><th>Qty</th><th>Sale price</th><th>Disc %</th><th>Pur price</th><th>Batch</th><th>Expiry</th><th>Gross amount</th></tr>${rows}</table>
    <h3 style="text-align:right">Total: PKR ${inv.lines.reduce((s, l) => s + l.gross, 0).toLocaleString()}</h3>
  </body></html>`);
  w.document.close();
  w.focus();
  w.print();
};

/* ---------------- Saved invoices modal ---------------- */
function SavedModal({ initialSearch, onClose, onChanged }) {
  const [search, setSearch] = useState(initialSearch);
  const [list, setList] = useState(loadPurchases);
  const [openId, setOpenId] = useState(null);

  const shown = list.filter((p) => !search.trim() || p.no.toLowerCase().includes(search.trim().toLowerCase()));

  const remove = (id) => {
    if (!window.confirm("Delete this invoice record? Stock and item history will not change.")) return;
    deletePurchase(id);
    setList(loadPurchases());
    onChanged();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-white/10 bg-slate-900 shadow-2xl">
        <div className="flex shrink-0 items-center gap-3 border-b border-white/5 p-4">
          <h2 className="text-lg font-semibold text-white">Saved purchase invoices</h2>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by invoice no."
            className={`${inputCls} ml-auto !w-48`} />
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"><X className="h-5 w-5" /></button>
        </div>
        <div className="min-h-0 flex-1 divide-y divide-white/5 overflow-auto">
          {shown.map((p) => (
            <div key={p.id} className="px-4 py-3">
              <div className="flex items-center gap-2">
                <button onClick={() => setOpenId(openId === p.id ? null : p.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                  <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition ${openId === p.id ? "rotate-180" : ""}`} />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white">{p.no} · {pkr(p.total)}</div>
                    <div className="truncate text-xs text-slate-400">{p.supplier} · Invoice {p.invDate} · Received {p.recvDate}</div>
                  </div>
                </button>
                <button onClick={() => printInvoice(p)} className="rounded-lg px-3 py-1.5 text-xs text-sky-400 hover:bg-sky-500/10">Print</button>
                <button onClick={() => remove(p.id)} aria-label="Delete" className="rounded-lg p-2 text-red-400 hover:bg-red-500/10"><Trash2 className="h-4 w-4" /></button>
              </div>
              {openId === p.id && (
                <div className="mt-2 space-y-1 rounded-lg bg-slate-950/50 p-3 text-xs text-slate-300">
                  {p.lines.map((l, i) => (
                    <div key={i} className="flex justify-between gap-3">
                      <span>{l.name} × {l.qty} {l.unit}{l.batch ? ` · Batch ${l.batch}` : ""}{l.expiry ? ` · Exp ${l.expiry}` : ""}</span>
                      <span>{pkr(l.gross)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
          {shown.length === 0 && <div className="px-4 py-12 text-center text-sm text-slate-500">No purchase invoices found.</div>}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Purchase invoice form ---------------- */
export default function PurchaseInvoice({ items, onChanged }) {
  const [invDate, setInvDate] = useState(todayStr());
  const [recvDate, setRecvDate] = useState(todayStr());
  const [invNo, setInvNo] = useState(nextPurchaseNo);
  const [suppliers, setSuppliers] = useState(loadSuppliers);
  const [supplier, setSupplier] = useState("");
  const [rows, setRows] = useState([newRow()]);
  const [barcode, setBarcode] = useState("");
  const [search, setSearch] = useState("");
  const [invSearch, setInvSearch] = useState("");
  const [focusId, setFocusId] = useState("");
  const [error, setError] = useState("");
  const [showSaved, setShowSaved] = useState(false);
  const [savedCount, setSavedCount] = useState(() => loadPurchases().length);

  const findItem = (id) => items.find((i) => String(i.id) === String(id));
  const filledFrom = (item) => ({ itemId: item.id, unit: item.unit || "Pcs", salePrice: item.price, purPrice: item.purchasePrice || 0 });
  const setRow = (key, patch) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const pickItem = (key, id) => {
    const item = findItem(id);
    setRow(key, item ? filledFrom(item) : { itemId: "" });
    setFocusId(id);
  };

  // "Purchase with barcode": scan or type a barcode and press Enter
  const addByBarcode = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const item = items.find((i) => i.barcode && i.barcode === barcode.trim());
    if (!item) return setError("No item found with that barcode.");
    setError("");
    setRows((rs) => {
      const same = rs.find((r) => String(r.itemId) === String(item.id));
      if (same) return rs.map((r) => (r === same ? { ...r, qty: Number(r.qty) + 1 } : r));
      const blank = rs.find((r) => !r.itemId);
      return blank
        ? rs.map((r) => (r === blank ? { ...r, ...filledFrom(item) } : r))
        : [...rs, { ...newRow(), ...filledFrom(item) }];
    });
    setFocusId(item.id);
    setBarcode("");
  };

  const stockItem = (search.trim() && items.find((i) => i.barcode === search.trim())) || findItem(focusId);
  const total = rows.reduce((s, r) => s + (r.itemId ? gross(r) : 0), 0);

  const draft = () => ({
    no: invNo.trim() || nextPurchaseNo(),
    invDate, recvDate, supplier,
    lines: rows.filter((r) => r.itemId && Number(r.qty) > 0).map((r) => ({
      itemId: Number(r.itemId),
      name: findItem(r.itemId).name,
      qty: Number(r.qty), unit: r.unit,
      salePrice: Number(r.salePrice) || 0, disc: Number(r.disc) || 0, purPrice: Number(r.purPrice) || 0,
      batch: r.batch.trim(), expiry: r.expiry.trim(), gross: gross(r),
    })),
  });

  const newInvoice = () => {
    setRows([newRow()]); setInvNo(nextPurchaseNo()); setInvDate(todayStr()); setRecvDate(todayStr());
    setSupplier(""); setBarcode(""); setSearch(""); setFocusId(""); setError("");
  };

  const handleSave = () => {
    const inv = draft();
    if (!supplier) return setError("Select a supplier.");
    if (!inv.lines.length) return setError("Add at least one product with a quantity.");
    if (inv.lines.some((l) => l.expiry && !/^(0[1-9]|1[0-2])\/\d{4}$/.test(l.expiry))) return setError("Expiry must be in MM/YYYY format.");
    if (loadPurchases().some((p) => p.no === inv.no && p.supplier === supplier)) return setError(`Invoice ${inv.no} from this supplier is already saved.`);
    savePurchase(inv);
    setSavedCount(loadPurchases().length);
    newInvoice();
    onChanged();
  };

  const handlePrint = () => {
    const inv = draft();
    if (!inv.lines.length) return setError("Add at least one product before printing.");
    printInvoice(inv);
  };

  const handleAddSupplier = () => {
    const name = window.prompt("New supplier name:");
    if (!name || !name.trim()) return;
    addSupplier(name);
    setSuppliers(loadSuppliers());
    setSupplier(name.trim());
  };

  const lbl = "text-xs text-slate-400";
  const th = "px-2 py-2 text-left text-xs font-medium text-slate-400";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {/* Header */}
      <section className="grid shrink-0 gap-3 rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-900/30 to-slate-900/60 p-4 lg:grid-cols-[1fr_260px]">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className={lbl}>Inv. date
            <input type="date" value={invDate} onChange={(e) => setInvDate(e.target.value)} className={`${inputCls} mt-1 [color-scheme:dark]`} />
          </label>
          <label className={lbl}>Invoice No.
            <input value={invNo} onChange={(e) => setInvNo(e.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <label className={lbl}>Receive date
            <input type="date" value={recvDate} onChange={(e) => setRecvDate(e.target.value)} className={`${inputCls} mt-1 [color-scheme:dark]`} />
          </label>
          <label className={lbl}>Supplier
            <div className="mt-1 flex gap-1">
              <select value={supplier} onChange={(e) => setSupplier(e.target.value)} className={inputCls}>
                <option value="" className="bg-slate-900">Select supplier</option>
                {suppliers.map((s) => <option key={s} className="bg-slate-900">{s}</option>)}
              </select>
              <button type="button" onClick={handleAddSupplier} aria-label="Add supplier"
                className="shrink-0 rounded-lg bg-slate-800 px-2.5 text-slate-200 hover:bg-slate-700"><Plus className="h-4 w-4" /></button>
            </div>
          </label>
        </div>

        <div className="flex flex-col gap-2">
          <input value={invSearch} onChange={(e) => setInvSearch(e.target.value)} placeholder="Search by P Inv No."
            className={inputCls} />
          <div className="flex gap-2">
            <button onClick={() => setShowSaved(true)}
              className="flex-1 rounded-lg bg-slate-800 px-3 py-2 text-sm text-slate-200 hover:bg-slate-700">Saved ({savedCount})</button>
            <button onClick={newInvoice}
              className="flex-1 rounded-lg bg-slate-800 px-3 py-2 text-sm text-slate-200 hover:bg-slate-700">Add New Invoice</button>
          </div>
        </div>
      </section>

      {/* Barcode bar */}
      <section className="grid shrink-0 gap-3 rounded-2xl border border-white/10 bg-slate-900/60 p-3 md:grid-cols-3">
        <label className={lbl}>Purchase with barcode (press Enter)
          <input value={barcode} onChange={(e) => setBarcode(e.target.value)} onKeyDown={addByBarcode}
            placeholder="Scan or type barcode" className={`${inputCls} mt-1`} />
        </label>
        <label className={lbl}>Search barcode
          <div className="relative mt-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Check stock by barcode"
              className={`${inputCls} pl-9`} />
          </div>
        </label>
        <div className={lbl}>Stock in hand
          <div className="mt-1 flex h-[38px] items-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 text-sm font-semibold text-emerald-400">
            {stockItem ? `${stockItem.name}: ${stockItem.qty} pcs` : "—"}
          </div>
        </div>
      </section>

      {/* Rows */}
      <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900/60">
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full min-w-[980px] text-sm">
            <thead className="sticky top-0 z-10 bg-slate-900">
              <tr>
                <th className={`${th} w-[22%]`}>Product</th>
                <th className={`${th} w-[7%]`}>Qty</th>
                <th className={`${th} w-[9%]`}>Unit</th>
                <th className={`${th} w-[10%]`}>Sale price</th>
                <th className={`${th} w-[7%]`}>Disc %</th>
                <th className={`${th} w-[10%]`}>Pur price</th>
                <th className={`${th} w-[10%]`}>Batch</th>
                <th className={`${th} w-[10%]`}>Expiry</th>
                <th className={`${th} w-[11%] text-right`}>Gross amount</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {rows.map((r) => (
                <tr key={r.key}>
                  <td className="px-2 py-1.5">
                    <select value={r.itemId} onChange={(e) => pickItem(r.key, e.target.value)} className={cellCls}>
                      <option value="" className="bg-slate-900">Select product</option>
                      {items.map((i) => <option key={i.id} value={i.id} className="bg-slate-900">{i.name}</option>)}
                    </select>
                  </td>
                  <td className="px-2 py-1.5"><input type="number" min="1" value={r.qty} onChange={(e) => setRow(r.key, { qty: e.target.value })} className={cellCls} /></td>
                  <td className="px-2 py-1.5">
                    <select value={r.unit} onChange={(e) => setRow(r.key, { unit: e.target.value })} className={cellCls}>
                      {UNITS.map((u) => <option key={u} className="bg-slate-900">{u}</option>)}
                    </select>
                  </td>
                  <td className="px-2 py-1.5"><input type="number" min="0" value={r.salePrice} onChange={(e) => setRow(r.key, { salePrice: e.target.value })} className={cellCls} /></td>
                  <td className="px-2 py-1.5"><input type="number" min="0" max="100" value={r.disc} onChange={(e) => setRow(r.key, { disc: e.target.value })} className={cellCls} /></td>
                  <td className="px-2 py-1.5"><input type="number" min="0" value={r.purPrice} onChange={(e) => setRow(r.key, { purPrice: e.target.value })} className={cellCls} /></td>
                  <td className="px-2 py-1.5"><input value={r.batch} onChange={(e) => setRow(r.key, { batch: e.target.value })} className={cellCls} /></td>
                  <td className="px-2 py-1.5"><input value={r.expiry} onChange={(e) => setRow(r.key, { expiry: e.target.value })} placeholder="MM/YYYY" maxLength={7} className={cellCls} /></td>
                  <td className="px-2 py-1.5 text-right font-semibold text-white">{r.itemId ? pkr(gross(r)) : "—"}</td>
                  <td className="px-1">
                    <button onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : [newRow()]))}
                      aria-label="Remove row" className="rounded-lg p-1.5 text-red-400 hover:bg-red-500/10"><Trash2 className="h-4 w-4" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-3 border-t border-white/5 px-4 py-3">
          <button onClick={() => setRows((rs) => [...rs, newRow()])}
            className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-sm text-slate-200 hover:bg-slate-700">
            <Plus className="h-4 w-4" /> Add Record
          </button>
          {error && <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-sm text-red-400">{error}</div>}
          <div className="ml-auto text-sm text-slate-400">Total <span className="ml-2 text-lg font-bold text-white">{pkr(total)}</span></div>
          <button onClick={handlePrint} className="rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-700">Print Report</button>
          <button onClick={handleSave} className="rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-400">Save</button>
        </div>
      </section>

      {showSaved && (
        <SavedModal
          initialSearch={invSearch}
          onClose={() => { setShowSaved(false); setSavedCount(loadPurchases().length); }}
          onChanged={onChanged}
        />
      )}
    </div>
  );
}