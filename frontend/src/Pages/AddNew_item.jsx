import React, { useEffect, useRef, useState } from "react";
import { Plus, Trash2, Search, X, ChevronDown, CheckCircle2, Upload } from "lucide-react";

import Sidebar from "../Components/Sidebar";
import Header from "../Components/Header";
import Footer from "../Components/Footer";
import { findItemByBarcode, createPurchase, listPurchases, listSuppliers } from "../Data/itemsApi";
import { ICON_GROUPS } from "../Data/itemIcons"; // same icon list the old Add Item page used

/* ---------------- Helpers ---------------- */
// These must match the unit choices in the Django Item model
const UNITS = ["Pcs", "Kg", "Gram", "Litre", "Pack", "Box", "Dozen", "Carton", "ML"];

// Default low-stock alert level shown as a hint (the backend default should match)
const DEFAULT_LOW_ALERT = 10;

const todayStr = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD
const pkr = (n) => `PKR ${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const gross = (r) => (Number(r.qty) || 0) * (Number(r.purchase_price) || 0);
// Profit per unit = sell price - purchase price. Returns null until both prices are filled in.
const profitOf = (r) => {
  if (r.purchase_price === "" || r.selling_price === "") return null;
  const sell = Number(r.selling_price) || 0;
  const profit = sell - (Number(r.purchase_price) || 0);
  return { profit, margin: sell > 0 ? (profit / sell) * 100 : 0 };
};
const newRow = () => ({
  key: Date.now() + Math.random(), barcode: "", name: "", qty: 1, unit: "Pcs",
  purchase_price: "", selling_price: "",
  lowAt: "", // low-stock alert level: "" = leave it to the server default / keep the item's current value
  batch: "", expiry: "",
  emoji: "📦", image: "", // the item's icon: an emoji, or a small uploaded photo
  known: null, stock: 0, looked: "", // known: null = not looked up, true = existing item, false = new item
});

const inputCls =
  "w-full rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-500/60 focus:outline-none";
const cellCls =
  "w-full rounded-md border border-white/10 bg-slate-950/60 px-2 py-1.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-500/60 focus:outline-none";

// Small red error line under a field (defined once, outside the page, so it isn't re-created on every render)
const Err = ({ msg }) => (msg ? <span className="mt-0.5 block text-red-400">{msg}</span> : null);

// Turns the server's error answer into sentences (rows are numbered the way the cashier sees them)
const flat = (v) =>
  Array.isArray(v) ? v.flatMap(flat) : v && typeof v === "object" ? Object.values(v).flatMap(flat) : [String(v)];
const describeErrors = (fieldErrors, sentRows, rows) => {
  const out = [];
  Object.entries(fieldErrors).forEach(([k, v]) => {
    if (k === "lines") {
      // the server answers with the row errors either as a list or as { "0": {...}, "1": {...} }
      const entries = Array.isArray(v) ? v.map((e, i) => [i, e]) : Object.entries(v ?? {});
      entries.forEach(([i, e]) => {
        if (e && typeof e === "object" && !Array.isArray(e)) {
          if (Object.keys(e).length) {
            const n = rows.findIndex((r) => r.key === sentRows[Number(i)]?.key) + 1;
            out.push(`Row ${n}: ${Object.entries(e).map(([f, m]) => `${f.replace(/_/g, " ")} - ${flat(m).join(" ")}`).join("; ")}`);
          }
        } else if (e) {
          out.push(...flat(e));
        }
      });
    } else if (!["no", "supplier", "receive_date"].includes(k)) {
      out.push(`${k}: ${flat(v).join(" ")}`);
    }
  });
  return out;
};

/* ---------------- Icon picker window (search + groups + photo upload) ---------------- */
function IconPickerModal({ emoji, image, onEmoji, onImage, onClose }) {
  const [group, setGroup] = useState(0);
  const [search, setSearch] = useState("");
  const fileRef = useRef(null);
  const q = search.trim().toLowerCase();

  // searching looks through every group; otherwise show the chosen group
  const list = q
    ? [...new Map(ICON_GROUPS.flatMap((g) => g.icons).filter((i) => String(i.k).includes(q)).map((i) => [i.e, i])).values()]
    : ICON_GROUPS[group].icons;

  // Shrink the uploaded photo to max 128px so it stays small in storage
  const handleFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(128 / img.width, 128 / img.height, 1);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        onImage(canvas.toDataURL("image/webp", 0.85));
        onClose();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl">
        <div className="mb-3 flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-800/70 text-2xl">
            {image ? <img src={image} alt="" className="h-full w-full object-contain" /> : emoji}
          </span>
          <h2 className="text-lg font-semibold text-white">Choose an icon</h2>
          <button type="button" onClick={onClose} className="ml-auto rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <input
          autoFocus value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder="Search: pepsi, lays, kitkat, bottle, can..."
          className={`${inputCls} mb-2`}
        />

        {!q && (
          <div className="mb-2 flex gap-1 overflow-x-auto pb-1">
            {ICON_GROUPS.map((g, i) => (
              <button key={g.name} type="button" onClick={() => setGroup(i)}
                className={`whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] transition ${
                  group === i ? "border-sky-500/60 bg-sky-500/15 text-sky-300" : "border-white/10 text-slate-400 hover:text-white"
                }`}>
                {g.name}
              </button>
            ))}
          </div>
        )}

        <div className="grid max-h-56 grid-cols-8 gap-1.5 overflow-y-auto pr-1">
          {list.map(({ e }) => (
            <button key={e} type="button" onClick={() => { onEmoji(e); onImage(""); onClose(); }}
              className={`flex h-9 items-center justify-center rounded-lg border text-xl transition ${
                !image && emoji === e ? "border-sky-500/70 bg-sky-500/15" : "border-white/10 hover:bg-white/5"
              }`}>
              {e}
            </button>
          ))}
          {list.length === 0 && (
            <p className="col-span-8 py-4 text-center text-xs text-slate-500">No icon found. Try "Upload photo".</p>
          )}
        </div>

        <div className="mt-3 flex items-center gap-2">
          <button type="button" onClick={() => fileRef.current?.click()}
            className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-800 px-3 py-1.5 text-xs text-sky-300 hover:bg-slate-700">
            <Upload className="h-3.5 w-3.5" /> Upload photo
          </button>
          {image && (
            <button type="button" onClick={() => onImage("")} className="text-xs text-slate-400 hover:text-white">Remove photo</button>
          )}
          <input ref={fileRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />
          <button type="button" onClick={onClose} className="ml-auto rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700">Done</button>
        </div>
        <p className="mt-2 text-[11px] leading-snug text-slate-500">
          Brand logos can't be included as icons. Upload a photo of the product to use its real packaging.
        </p>
      </div>
    </div>
  );
}

/* ---------------- Saved invoices window ---------------- */
function SavedModal({ initialSearch, onClose }) {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState(initialSearch);
  const [openId, setOpenId] = useState(null);

  useEffect(() => {
    listPurchases().then(setList).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, []);

  const shown = list.filter((p) => !search.trim() || p.no.toLowerCase().includes(search.trim().toLowerCase()));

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
              <button onClick={() => setOpenId(openId === p.id ? null : p.id)} className="flex w-full items-center gap-2 text-left">
                <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition ${openId === p.id ? "rotate-180" : ""}`} />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white">{p.no} · {pkr(p.total)}</div>
                  <div className="truncate text-xs text-slate-400">{p.supplier} · Received {p.receive_date}</div>
                </div>
              </button>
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
          {error && <div className="px-4 py-8 text-center text-sm text-red-400">{error}</div>}
          {!error && shown.length === 0 && (
            <div className="px-4 py-12 text-center text-sm text-slate-500">{loading ? "Loading..." : "No purchase invoices found."}</div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Page: purchase invoice ---------------- */
export default function AddItem() {
  const [no, setNo] = useState("");
  const [receiveDate, setReceiveDate] = useState(todayStr());
  const [supplier, setSupplier] = useState("");
  const [suppliers, setSuppliers] = useState([]);
  const [rows, setRows] = useState([newRow()]);
  const [invSearch, setInvSearch] = useState("");
  const [showSaved, setShowSaved] = useState(false);
  const [pickerFor, setPickerFor] = useState(null); // key of the row whose icon is being chosen
  const [errors, setErrors] = useState({}); // no / supplier / receive_date
  const [banner, setBanner] = useState([]); // list of error sentences
  const [done, setDone] = useState(null); // text of the success message
  const [saving, setSaving] = useState(false);

  useEffect(() => { listSuppliers().then(setSuppliers).catch(() => {}); }, []);

  const setRow = (key, patch) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const focusCell = (key, col) => setTimeout(() => document.querySelector(`[data-row="${key}"][data-col="${col}"]`)?.focus(), 0);
  const pickerRow = rows.find((r) => r.key === pickerFor);

  // A scanned (or typed) barcode: if the item exists, fill in its details; if not, it's a new product.
  const lookup = async (row) => {
    const code = row.barcode.trim();
    if (!code || row.looked === code) return;
    setRow(row.key, { looked: code });
    try {
      const item = await findItemByBarcode(code);
      if (item) {
        setRow(row.key, {
          known: true, stock: item.quantity, name: item.name, unit: item.unit,
          purchase_price: item.purchase_price, selling_price: item.selling_price,
          lowAt: item.low_stock_alert ?? "", // an existing item shows its current alert level
          emoji: item.emoji || "📦", image: item.image || "", // an existing item keeps its own icon
        });
        focusCell(row.key, "qty");
      } else {
        setRow(row.key, { known: false, stock: 0 });
        focusCell(row.key, "name");
      }
    } catch {
      setRow(row.key, { looked: "" }); // server unreachable: try again next time
    }
  };

  const addRow = (focus = true) => {
    const r = newRow();
    setRows((rs) => [...rs, r]);
    if (focus) focusCell(r.key, "barcode");
  };

  const reset = () => {
    setNo(""); setReceiveDate(todayStr()); setSupplier(""); setRows([newRow()]);
    setErrors({}); setBanner([]); setPickerFor(null);
  };

  const total = rows.reduce((s, r) => s + gross(r), 0);

  const handleSave = async () => {
    if (saving) return;
    setDone(null); setBanner([]); setErrors({});

    const sent = rows.filter((r) => r.name.trim() && Number(r.qty) > 0);
    const er = {};
    if (!supplier.trim()) er.supplier = "Enter the supplier";
    if (!receiveDate) er.receive_date = "Pick the receive date";
    const bad = [];
    sent.forEach((r) => {
      const n = rows.indexOf(r) + 1;
      if (r.purchase_price === "" || r.selling_price === "") bad.push(`Row ${n}: enter the purchase price and the sell price.`);
      // the low-stock alert is optional, but if it is filled in it must be a whole number, 0 or more
      if (r.lowAt !== "" && (!Number.isInteger(Number(r.lowAt)) || Number(r.lowAt) < 0)) {
        bad.push(`Row ${n}: the low-stock alert must be a whole number, 0 or more.`);
      }
    });
    if (!sent.length) bad.push("Add at least one product with a name and a quantity.");
    setErrors(er);
    setBanner(bad);
    if (Object.keys(er).length || bad.length) return;

    setSaving(true);
    try {
      const inv = await createPurchase({
        no: no.trim(),
        supplier: supplier.trim(),
        receive_date: receiveDate,
        lines: sent.map((r) => ({
          barcode: r.barcode.trim(), name: r.name.trim(), qty: Number(r.qty), unit: r.unit,
          purchase_price: Number(r.purchase_price),
          disc: 0, // the discount column was replaced by Profit; 0 keeps the server's field happy
          selling_price: Number(r.selling_price),
          // low-stock alert: left out when the box is empty, so a new item gets the server default
          // and an existing item keeps its current level
          ...(r.lowAt !== "" && { low_stock_alert: Number(r.lowAt) }),
          batch: r.batch.trim(), expiry: r.expiry, // full date YYYY-MM-DD, or "" if empty
          emoji: r.emoji, image: r.image, // icon for new items (the server must accept these two fields)
        })),
      });
      setDone(`Invoice ${inv.no} saved: ${inv.new_items} new item(s) added, ${inv.restocked_items} restocked. Total ${pkr(inv.total)}.`);
      listSuppliers().then(setSuppliers).catch(() => {});
      reset();
    } catch (err) {
      const fe = err.fieldErrors ?? {};
      setErrors({ no: fe.no && flat(fe.no)[0], supplier: fe.supplier && flat(fe.supplier)[0], receive_date: fe.receive_date && flat(fe.receive_date)[0] });
      const lines = describeErrors(fe, sent, rows);
      setBanner(lines.length || Object.keys(fe).length ? lines : [err.message]);
    } finally {
      setSaving(false);
    }
  };

  const lbl = "text-xs text-slate-400";
  const th = "px-2 py-2 text-left text-xs font-medium text-slate-400";

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-[#0b1020] via-[#0a0f1f] to-[#0c1226] font-sans text-slate-200 lg:h-screen lg:overflow-hidden">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col lg:h-full">
        <Header title="Purchase Invoice" subtitle="Record the stock you receive. New products are added to your inventory." />

        <main className="flex min-h-0 flex-1 flex-col gap-3 px-6 py-4">
          {done && (
            <div className="flex shrink-0 items-center gap-3 rounded-xl border border-emerald-500/50 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-300">
              <CheckCircle2 className="h-5 w-5 shrink-0" /> <span>{done}</span>
            </div>
          )}

          {/* Header section */}
          <section className="grid shrink-0 gap-3 rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-900/30 to-slate-900/60 p-4 lg:grid-cols-[1fr_260px]">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className={lbl}>Invoice No.
                <input value={no} onChange={(e) => setNo(e.target.value)} placeholder="Leave empty for automatic" className={`${inputCls} mt-1`} />
                <Err msg={errors.no} />
              </label>
              <label className={lbl}>Receive date
                <input type="date" value={receiveDate} onChange={(e) => setReceiveDate(e.target.value)} className={`${inputCls} mt-1 [color-scheme:dark]`} />
                <Err msg={errors.receive_date} />
              </label>
              <label className={lbl}>Supplier
                <input value={supplier} onChange={(e) => setSupplier(e.target.value)} list="supplier-names" placeholder="Type or pick a supplier" className={`${inputCls} mt-1`} />
                <datalist id="supplier-names">{suppliers.map((s) => <option key={s} value={s} />)}</datalist>
                <Err msg={errors.supplier} />
              </label>
            </div>

            <div className="flex flex-col gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                <input value={invSearch} onChange={(e) => setInvSearch(e.target.value)} placeholder="Search by P Inv No." className={`${inputCls} pl-9`} />
              </div>
              <div className="flex gap-2">
                <button onClick={() => setShowSaved(true)} className="flex-1 rounded-lg bg-slate-800 px-3 py-2 text-sm text-slate-200 hover:bg-slate-700">Saved invoices</button>
                <button onClick={reset} className="flex-1 rounded-lg bg-slate-800 px-3 py-2 text-sm text-slate-200 hover:bg-slate-700">Add New Invoice</button>
              </div>
            </div>
          </section>

          {/* Rows */}
          <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900/60">
            <div className="min-h-0 flex-1 overflow-auto">
              <table className="w-full min-w-[1380px] text-sm">
                <thead className="sticky top-0 z-10 bg-slate-900">
                  <tr>
                    <th className={`${th} w-[11%]`}>Barcode</th>
                    <th className={`${th} w-[15%]`}>Icon &amp; product name</th>
                    <th className={`${th} w-[6%]`}>Qty</th>
                    <th className={`${th} w-[8%]`}>Unit</th>
                    <th className={`${th} w-[7%]`}>Low alert</th>
                    <th className={`${th} w-[9%]`}>Pur price</th>
                    <th className={`${th} w-[9%]`}>Sell price</th>
                    <th className={`${th} w-[9%]`}>Profit</th>
                    <th className={`${th} w-[7%]`}>Batch</th>
                    <th className={`${th} w-[11%]`}>Expiry date</th>
                    <th className={`${th} w-[8%] text-right`}>Gross amount</th>
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {rows.map((r, idx) => {
                    const p = profitOf(r);
                    return (
                      <tr key={r.key} className="align-top">
                        <td className="px-2 py-1.5">
                          <input
                            data-row={r.key} data-col="barcode" autoFocus={idx === 0}
                            value={r.barcode} placeholder="Scan or type"
                            onChange={(e) => setRow(r.key, { barcode: e.target.value, known: null, looked: "" })}
                            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); lookup(r); } }}
                            onBlur={() => lookup(r)}
                            className={cellCls}
                          />
                          {r.known === true && <span className="mt-0.5 block text-[11px] text-emerald-400">Existing · {r.stock} in stock</span>}
                          {r.known === false && <span className="mt-0.5 block text-[11px] text-sky-400">New item</span>}
                        </td>
                        <td className="px-2 py-1.5">
                          <div className="flex items-center gap-2">
                            <button
                              type="button" onClick={() => setPickerFor(r.key)} disabled={r.known === true}
                              title={r.known === true ? "An existing item keeps its icon" : "Choose an icon"}
                              aria-label="Choose an icon"
                              className="flex h-[34px] w-[34px] shrink-0 items-center justify-center overflow-hidden rounded-md border border-white/10 bg-slate-800/70 text-xl transition hover:border-sky-500/60 disabled:cursor-default disabled:hover:border-white/10"
                            >
                              {r.image ? <img src={r.image} alt="" className="h-full w-full object-contain" /> : r.emoji}
                            </button>
                            <input data-row={r.key} data-col="name" value={r.name} onChange={(e) => setRow(r.key, { name: e.target.value })} placeholder="e.g. Coca-Cola 1.5L" className={cellCls} />
                          </div>
                        </td>
                        <td className="px-2 py-1.5"><input data-row={r.key} data-col="qty" type="number" min="1" value={r.qty} onChange={(e) => setRow(r.key, { qty: e.target.value })} className={cellCls} /></td>
                        <td className="px-2 py-1.5">
                          <select value={r.unit} onChange={(e) => setRow(r.key, { unit: e.target.value })} className={cellCls}>
                            {UNITS.map((u) => <option key={u} className="bg-slate-900">{u}</option>)}
                          </select>
                        </td>
                        <td className="px-2 py-1.5">
                          {/* warn when stock falls to this number or below; empty = server default / keep current */}
                          <input
                            data-row={r.key} data-col="lowAt" type="number" min="0" step="1"
                            value={r.lowAt} placeholder={String(DEFAULT_LOW_ALERT)} aria-label="Low-stock alert level"
                            title="Show a low-stock warning when the quantity falls to this number or below"
                            onChange={(e) => setRow(r.key, { lowAt: e.target.value })}
                            className={cellCls}
                          />
                        </td>
                        <td className="px-2 py-1.5"><input type="number" min="0" step="any" value={r.purchase_price} onChange={(e) => setRow(r.key, { purchase_price: e.target.value })} className={cellCls} /></td>
                        <td className="px-2 py-1.5"><input type="number" min="0" step="any" value={r.selling_price} onChange={(e) => setRow(r.key, { selling_price: e.target.value })} className={cellCls} /></td>
                        <td className="px-2 py-1.5">
                          {/* worked out from the two prices: sell price - purchase price (per unit) */}
                          <div className={`flex h-[34px] flex-col justify-center whitespace-nowrap rounded-md border border-white/10 bg-slate-950/40 px-2 text-xs font-semibold leading-tight ${
                            !p ? "text-slate-500" : p.profit >= 0 ? "text-emerald-400" : "text-red-400"
                          }`}>
                            {p ? (
                              <>
                                <span>{pkr(p.profit)}</span>
                                <span className="text-[10px] font-normal opacity-80">{p.margin.toFixed(0)}% margin</span>
                              </>
                            ) : "—"}
                          </div>
                        </td>
                        <td className="px-2 py-1.5"><input value={r.batch} onChange={(e) => setRow(r.key, { batch: e.target.value })} className={cellCls} /></td>
                        <td className="px-2 py-1.5">
                          <input
                            type="date" value={r.expiry} aria-label="Expiry date"
                            onChange={(e) => setRow(r.key, { expiry: e.target.value })}
                            onKeyDown={(e) => { if (e.key === "Enter" && idx === rows.length - 1) { e.preventDefault(); addRow(); } }}
                            className={`${cellCls} [color-scheme:dark]`}
                          />
                        </td>
                        <td className="px-2 py-2 text-right font-semibold text-white">{r.name.trim() ? pkr(gross(r)) : "—"}</td>
                        <td className="px-1 py-1">
                          <button onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : [newRow()]))}
                            aria-label="Remove row" className="rounded-lg p-1.5 text-red-400 hover:bg-red-500/10"><Trash2 className="h-4 w-4" /></button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="shrink-0 space-y-2 border-t border-white/5 px-4 py-3">
              {banner.length > 0 && (
                <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                  {banner.map((b, i) => <div key={i}>{b}</div>)}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <button onClick={() => addRow()} className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-sm text-slate-200 hover:bg-slate-700">
                  <Plus className="h-4 w-4" /> Add Record
                </button>
                <div className="ml-auto text-sm text-slate-400">Total <span className="ml-2 text-lg font-bold text-white">{pkr(total)}</span></div>
                <button onClick={handleSave} disabled={saving}
                  className="rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60">
                  {saving ? "Saving..." : "Save"}
                </button>
              </div>
            </div>
          </section>
        </main>

        <Footer author="Afaq Ahmad" />
      </div>

      {showSaved && <SavedModal initialSearch={invSearch} onClose={() => setShowSaved(false)} />}
      {pickerRow && (
        <IconPickerModal
          emoji={pickerRow.emoji}
          image={pickerRow.image}
          onEmoji={(em) => setRow(pickerRow.key, { emoji: em })}
          onImage={(img) => setRow(pickerRow.key, { image: img })}
          onClose={() => setPickerFor(null)}
        />
      )}
    </div>
  );
}