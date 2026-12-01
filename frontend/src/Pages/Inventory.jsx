import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Plus, Pencil, Trash2, X, Package, AlertTriangle, Clock, Boxes,
} from "lucide-react";

import Sidebar from "../Components/Sidebar";
import Header from "../Components/Header";
import Footer from "../Components/Footer";
import { listItems, updateItem, deleteItem } from "../Data/itemsApi";

/* ---------------- Helpers ---------------- */
const EXPIRY_WARN_DAYS = 7;

// These must match the unit choices in the Django Item model
const UNITS = ["Pcs", "Kg", "Gram", "Litre", "Pack", "Box", "Dozen", "Carton", "ML"];

// backend field name -> form field name
const FIELD_MAP = {
  name: "name", barcode: "barcode", selling_price: "price", purchase_price: "cost",
  quantity: "qty", low_stock_alert: "lowAt", expiry: "expiry",
};

// Reads "YYYY-MM-DD" as a LOCAL date. (new Date("2026-11-20") means midnight UTC, which is
// the wrong day in some time zones and made expired items show "0d to expiry".)
const parseDate = (iso) => new Date(`${iso}T00:00:00`);

const daysUntil = (iso) => {
  if (!iso) return Infinity;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.round((parseDate(iso) - today) / 86400000);
};

const fmtDate = (iso) =>
  iso ? parseDate(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";

// Each item has its own low-stock alert level (item.low_stock_alert)
const getStatus = (item) => {
  const d = daysUntil(item.expiry);
  if (d < 0) return { key: "expired", label: "Expired", cls: "bg-red-500/15 border-red-500/40 text-red-400" };
  if (item.quantity === 0) return { key: "out", label: "Out of stock", cls: "bg-red-500/15 border-red-500/40 text-red-400" };
  if (d <= EXPIRY_WARN_DAYS) {
    return {
      key: "expiring",
      label: d === 0 ? "Expires today" : `${d}d to expiry`,
      cls: "bg-yellow-500/15 border-yellow-500/40 text-yellow-400",
    };
  }
  if (item.quantity <= item.low_stock_alert) return { key: "low", label: "Low stock", cls: "bg-orange-500/15 border-orange-500/40 text-orange-400" };
  return { key: "ok", label: "In stock", cls: "bg-emerald-500/15 border-emerald-500/40 text-emerald-400" };
};

const inputCls =
  "w-full rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-500/60 focus:outline-none";

const Err = ({ msg }) => (msg ? <span className="mt-0.5 block text-red-400">{msg}</span> : null);

/* ---------------- Edit modal ---------------- */
function ItemModal({ item, onClose, onSave }) {
  const [form, setForm] = useState({
    name: item.name, barcode: item.barcode, unit: item.unit,
    cost: String(item.purchase_price), price: String(item.selling_price),
    qty: String(item.quantity), lowAt: String(item.low_stock_alert), expiry: item.expiry ?? "",
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setErrors({});
    setFormError("");
    try {
      await onSave({
        name: form.name.trim(),
        barcode: form.barcode.trim(),
        unit: form.unit,
        purchase_price: Number(form.cost) || 0,
        selling_price: Number(form.price) || 0,
        quantity: Number(form.qty) || 0,
        low_stock_alert: Number(form.lowAt) || 0,
        expiry: form.expiry,
      });
    } catch (err) {
      const fieldErr = {};
      const extra = [];
      Object.entries(err.fieldErrors ?? {}).forEach(([key, msgs]) => {
        const text = [].concat(msgs)[0];
        if (FIELD_MAP[key]) fieldErr[FIELD_MAP[key]] = text;
        else extra.push(`${key}: ${text}`);
      });
      setErrors(fieldErr);
      setFormError(extra.length ? extra.join(" · ") : Object.keys(fieldErr).length ? "" : err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <form onSubmit={submit} className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Edit Item</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        {formError && (
          <div className="mb-3 rounded-lg border border-red-500/50 bg-red-500/10 px-3 py-2 text-sm text-red-300">{formError}</div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="col-span-2 text-xs text-slate-400">
            Item name
            <input required value={form.name} onChange={set("name")} placeholder="e.g. Coca-Cola" className={`${inputCls} mt-1`} />
            <Err msg={errors.name} />
          </label>
          <label className="col-span-2 text-xs text-slate-400">
            Barcode
            <input value={form.barcode} onChange={set("barcode")} placeholder="Scan or type barcode" className={`${inputCls} mt-1`} />
            <Err msg={errors.barcode} />
          </label>
          <label className="text-xs text-slate-400">
            Unit
            <select value={form.unit} onChange={set("unit")} className={`${inputCls} mt-1`}>
              {UNITS.map((u) => <option key={u} className="bg-slate-900">{u}</option>)}
            </select>
          </label>
          <label className="text-xs text-slate-400">
            Expiry date
            <input type="date" value={form.expiry} onChange={set("expiry")} className={`${inputCls} mt-1 [color-scheme:dark]`} />
            <Err msg={errors.expiry} />
          </label>
          <label className="text-xs text-slate-400">
            Cost price (PKR)
            <input type="number" min="0" value={form.cost} onChange={set("cost")} className={`${inputCls} mt-1`} />
            <Err msg={errors.cost} />
          </label>
          <label className="text-xs text-slate-400">
            Selling price (PKR)
            <input required type="number" min="0" value={form.price} onChange={set("price")} className={`${inputCls} mt-1`} />
            <Err msg={errors.price} />
          </label>
          <label className="text-xs text-slate-400">
            Quantity in stock
            <input required type="number" min="0" step="1" value={form.qty} onChange={set("qty")} className={`${inputCls} mt-1`} />
            <Err msg={errors.qty} />
          </label>
          <label className="text-xs text-slate-400">
            Low-stock alert at
            <input type="number" min="0" step="1" value={form.lowAt} onChange={set("lowAt")} className={`${inputCls} mt-1`} />
            <Err msg={errors.lowAt} />
          </label>
        </div>

        <div className="mt-5 flex justify-end gap-3">
          <button type="button" onClick={onClose} disabled={saving}
            className="rounded-lg bg-slate-800 px-4 py-2 text-sm text-slate-200 hover:bg-slate-700 disabled:opacity-60">
            Cancel
          </button>
          <button type="submit" disabled={saving}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60">
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ---------------- Page ---------------- */
export default function Inventory() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [modal, setModal] = useState(null); // null | { item }

  const load = async () => {
    setLoading(true);
    setLoadError("");
    try {
      setItems(await listItems());
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const stats = useMemo(() => {
    const st = items.map(getStatus);
    return [
      { label: "Total Items", value: items.length, icon: Boxes, card: "from-blue-900/70 to-blue-950/70 border-blue-500/30", box: "bg-blue-500/20 text-sky-400" },
      { label: "Total Stock Value", value: `PKR ${items.reduce((s, i) => s + i.selling_price * i.quantity, 0).toLocaleString()}`, icon: Package, card: "from-emerald-900/70 to-emerald-950/70 border-emerald-500/30", box: "bg-emerald-500/20 text-emerald-400" },
      { label: "Low / Out of Stock", value: st.filter((s) => s.key === "low" || s.key === "out").length, icon: AlertTriangle, card: "from-orange-900/70 to-orange-950/70 border-orange-500/30", box: "bg-orange-500/20 text-orange-400" },
      { label: "Expiring / Expired", value: st.filter((s) => s.key === "expiring" || s.key === "expired").length, icon: Clock, card: "from-red-900/70 to-red-950/70 border-red-500/30", box: "bg-red-500/20 text-red-400" },
    ];
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((i) => {
      const matchQ =
        !q || i.name.toLowerCase().includes(q) || i.barcode.includes(q) ||
        (i.supplier || "").toLowerCase().includes(q) || (i.invoice_no || "").toLowerCase().includes(q);
      const matchS = statusFilter === "all" || getStatus(i).key === statusFilter;
      return matchQ && matchS;
    });
  }, [items, query, statusFilter]);

  // Sends the edit to the backend. If it fails, the modal stays open and shows the error.
  const handleSave = async (data) => {
    const saved = await updateItem(modal.item.id, data);
    setItems((list) => list.map((i) => (i.id === saved.id ? saved : i)));
    setModal(null);
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete ${item.name}?`)) return;
    try {
      await deleteItem(item.id);
      setItems((list) => list.filter((i) => i.id !== item.id));
    } catch (err) {
      window.alert(err.message);
    }
  };

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-[#0b1020] via-[#0a0f1f] to-[#0c1226] font-sans text-slate-200 lg:h-screen lg:overflow-hidden">
      <Sidebar active="Inventory" />

      <div className="flex min-w-0 flex-1 flex-col lg:h-full">
        <Header
          title="Inventory"
          subtitle="Manage your products, stock levels and expiry dates."
          searchValue={query}
          onSearch={setQuery}
          placeholder="Search by name, barcode, supplier or invoice no..."
        />

        <main className="flex min-h-0 flex-1 flex-col gap-3 px-6 py-4">
          {loadError && (
            <div className="flex shrink-0 items-center gap-3 rounded-xl border border-red-500/50 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
              <span>{loadError}</span>
              <button onClick={load} className="ml-auto rounded-lg bg-slate-800 px-3 py-1 text-slate-200 hover:bg-slate-700">Try again</button>
            </div>
          )}

          {/* Stat cards */}
          <div className="grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {stats.map(({ label, value, icon: Icon, card, box }) => (
              <div key={label} className={`flex items-center gap-3 rounded-2xl border bg-gradient-to-br p-3 ${card}`}>
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${box}`}>
                  <Icon className="h-6 w-6" />
                </div>
                <div>
                  <div className="text-xs text-slate-300">{label}</div>
                  <div className="text-2xl font-bold leading-tight text-white">{value}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Toolbar */}
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-white/10 bg-slate-900/70 px-3 py-2.5 text-sm text-slate-200 focus:outline-none">
              <option value="all" className="bg-slate-900">All status</option>
              <option value="ok" className="bg-slate-900">In stock</option>
              <option value="low" className="bg-slate-900">Low stock</option>
              <option value="out" className="bg-slate-900">Out of stock</option>
              <option value="expiring" className="bg-slate-900">Expiring soon</option>
              <option value="expired" className="bg-slate-900">Expired</option>
            </select>

            <button onClick={() => navigate("/add-item")}
              className="ml-auto flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-400">
              <Plus className="h-4 w-4" /> Add Item
            </button>
          </div>

          {/* Table — scrolls inside its own panel so the page never scrolls */}
          <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900/60">
            <div className="min-h-0 flex-1 overflow-auto">
              {/* px-6 on every cell gives each column roomy spacing; the table scrolls sideways on narrow screens */}
              <table className="w-full min-w-[1180px] text-sm">
                <thead className="sticky top-0 z-10 bg-slate-900 text-left text-xs uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="px-6 py-3 font-medium">Item</th>
                    <th className="px-6 py-3 font-medium">Supplier</th>
                    <th className="px-6 py-3 font-medium">Invoice No.</th>
                    <th className="px-6 py-3 text-right font-medium">Price</th>
                    <th className="px-6 py-3 font-medium">Quantity</th>
                    <th className="px-6 py-3 font-medium">Expiry</th>
                    <th className="px-6 py-3 font-medium">Status</th>
                    <th className="px-6 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filtered.map((item) => {
                    const st = getStatus(item);
                    const pct = Math.min(100, (item.quantity / 150) * 100);
                    return (
                      <tr key={item.id} className="hover:bg-white/[0.03]">
                        <td className="px-6 py-2.5">
                          <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-800/70 text-xl">
                              {item.image ? <img src={item.image} alt="" className="h-full w-full object-contain" /> : item.emoji}
                            </span>
                            <div>
                              <div className="font-semibold text-white">{item.name}</div>
                              <div className="text-xs text-slate-500">{item.barcode || "No barcode"}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-2.5 text-slate-300">{item.supplier || "—"}</td>
                        <td className="px-6 py-2.5 text-slate-300">{item.invoice_no || "—"}</td>
                        <td className="whitespace-nowrap px-6 py-2.5 text-right font-semibold text-white">PKR {item.selling_price}</td>
                        <td className="px-6 py-2.5">
                          <div className="flex items-center gap-3">
                            <div className="h-2 w-24 shrink-0 overflow-hidden rounded-full bg-slate-700/60">
                              <div
                                className={`h-full rounded-full ${item.quantity <= item.low_stock_alert ? "bg-orange-400" : "bg-emerald-400"}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="min-w-[5rem] whitespace-nowrap text-slate-300">{item.quantity} {item.unit}</span>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-6 py-2.5 text-slate-300">{fmtDate(item.expiry)}</td>
                        <td className="px-6 py-2.5">
                          <span className={`inline-block whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-medium ${st.cls}`}>{st.label}</span>
                        </td>
                        <td className="px-6 py-2.5">
                          <div className="flex justify-end gap-1">
                            <button onClick={() => setModal({ item })} aria-label="Edit"
                              className="rounded-lg p-2 text-sky-400 hover:bg-sky-500/10">
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button onClick={() => handleDelete(item)} aria-label="Delete"
                              className="rounded-lg p-2 text-red-400 hover:bg-red-500/10">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-6 py-12 text-center text-slate-500">
                        {loading ? "Loading items..." : items.length === 0 && !loadError ? "No items yet. Click Add Item to create one." : "No items match your filters."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="shrink-0 border-t border-white/5 px-6 py-2 text-xs text-slate-400">
              {loading ? "Loading..." : `Showing ${filtered.length} of ${items.length} items`}
            </div>
          </section>
        </main>

        <Footer author="Afaq Ahmad" />
      </div>

      {modal && <ItemModal item={modal.item} onClose={() => setModal(null)} onSave={handleSave} />}
    </div>
  );
}