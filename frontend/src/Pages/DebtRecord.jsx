import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Pencil, Trash2, Wallet, X } from "lucide-react";

import Sidebar from "../Components/Sidebar";
import Header from "../Components/Header";
import Footer from "../Components/Footer";
import { listDebts, createDebt, updateDebt, deleteDebt } from "../Data/itemsApi";

/* ---------------- Helpers ---------------- */
const pkr = (n) => `PKR ${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const fmtIso = (iso) =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";
const fmtDateTime = (iso) =>
  new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const todayStr = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD
const asList = (data) => (Array.isArray(data) ? data : data?.results ?? []);
const round2 = (n) => Math.round(Number(n) * 100) / 100;

const flat = (v) =>
  Array.isArray(v) ? v.flatMap(flat) : v && typeof v === "object" ? Object.values(v).flatMap(flat) : [String(v)];
const firstError = (v) => (v ? flat(v)[0] : undefined);

// Money typed into a box: digits and one decimal point, up to 2 decimals
const cleanMoney = (raw) => {
  let v = String(raw).replace(/[^\d.]/g, "");
  const dot = v.indexOf(".");
  if (dot !== -1) v = v.slice(0, dot + 1) + v.slice(dot + 1).replace(/\./g, "").slice(0, 2);
  return v.slice(0, 12);
};

// The server sends numbers as text; the page works with real numbers.
const normalize = (d) => ({ ...d, amount: round2(d.amount), paid: round2(d.paid), remaining: round2(d.remaining) });

const inputCls =
  "w-full rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-500/60 focus:outline-none";
const panelCls = "flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900/60";

const emptyForm = () => ({ customer: "", phone: "", amount: "", date: todayStr(), note: "" });
const formFromDebt = (d) => ({
  customer: d.customer || "",
  phone: d.phone || "",
  amount: String(d.amount),
  date: d.date || todayStr(),
  note: d.note || "",
});

const Err = ({ msg }) => (msg ? <span className="mt-0.5 block text-red-400">{msg}</span> : null);

/* ---------------- Form: add or edit a record ---------------- */
function DebtForm({ customers, editing, onSaved, onCancelEdit }) {
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState("");
  const [saving, setSaving] = useState(false);

  // Fill the form when a record is picked for editing, reset when edit ends
  useEffect(() => {
    setForm(editing ? formFromDebt(editing) : emptyForm());
    setErrors({});
    setBanner("");
  }, [editing?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const known = customers.get(form.customer.trim().toLowerCase());

  // Picking a customer who is already on file fills in the phone number
  const onCustomer = (e) => {
    const value = e.target.value;
    const match = customers.get(value.trim().toLowerCase());
    setForm((f) => ({ ...f, customer: value, phone: f.phone || match?.phone || "" }));
  };

  const save = async (e) => {
    e.preventDefault();
    if (saving) return;
    setBanner("");

    const er = {};
    if (!form.customer.trim()) er.customer = "Enter the customer's name";
    if (!(Number(form.amount) > 0)) er.amount = "Enter an amount greater than 0";
    else if (editing && Number(form.amount) < editing.paid - 0.001)
      er.amount = `Amount can't be less than what is already paid (${pkr(editing.paid)})`;
    if (!form.date) er.date = "Pick the date";
    setErrors(er);
    if (Object.keys(er).length) return;

    const payload = {
      customer: form.customer.trim(),
      phone: form.phone.trim(),
      amount: form.amount,
      date: form.date,
      note: form.note.trim(),
    };

    setSaving(true);
    try {
      const d = editing ? await updateDebt(editing.id, payload) : await createDebt(payload);
      setForm(emptyForm());
      setErrors({});
      onSaved(
        editing
          ? `Updated: ${d.customer} owes ${pkr(d.amount)} (${fmtIso(d.date)}).`
          : `Saved: ${d.customer} owes ${pkr(d.amount)} (${fmtIso(d.date)}).`
      );
    } catch (err) {
      const fe = err.fieldErrors ?? {};
      setErrors({
        customer: firstError(fe.customer), phone: firstError(fe.phone), amount: firstError(fe.amount),
        date: firstError(fe.date), note: firstError(fe.note),
      });
      const other = Object.keys(fe).filter((k) => !["customer", "phone", "amount", "date", "note"].includes(k));
      setBanner(other.length ? other.map((k) => `${k}: ${flat(fe[k]).join(" ")}`).join(" · ") : Object.keys(fe).length ? "" : err.message);
    } finally {
      setSaving(false);
    }
  };

  const clear = () => {
    if (editing) onCancelEdit();
    else { setForm(emptyForm()); setErrors({}); setBanner(""); }
  };

  return (
    <form onSubmit={save} className={`${panelCls} overflow-auto p-5`}>
      <div className="mb-4 flex items-center gap-2.5">
        {editing ? <Pencil className="h-5 w-5 text-orange-400" /> : <Wallet className="h-5 w-5 text-sky-400" />}
        <h2 className="text-base font-semibold text-white">{editing ? "Edit debt record" : "New debt record"}</h2>
      </div>

      {editing && (
        <div className="mb-3 rounded-lg border border-orange-500/30 bg-orange-500/10 px-3 py-2 text-xs text-orange-200">
          Editing the record of <b>{editing.customer}</b>. Already paid: {pkr(editing.paid)}.
        </div>
      )}
      {banner && (
        <div className="mb-3 rounded-lg border border-red-500/50 bg-red-500/10 px-3 py-2 text-sm text-red-300">{banner}</div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <label className="text-xs text-slate-400">
          Customer name
          <input
            autoFocus value={form.customer} onChange={onCustomer} list="debt-customers"
            placeholder="Type a name or pick an old customer" className={`${inputCls} mt-1`}
          />
          <datalist id="debt-customers">{[...customers.values()].map((c) => <option key={c.name} value={c.name} />)}</datalist>
          <Err msg={errors.customer} />
          {!editing && known && known.owes > 0 && (
            <span className="mt-0.5 flex items-center gap-1 text-orange-300">
              <AlertTriangle className="h-3 w-3" /> Already owes {pkr(known.owes)}
            </span>
          )}
        </label>

        <label className="text-xs text-slate-400">
          Phone (optional)
          <input type="tel" value={form.phone} onChange={set("phone")} maxLength={30} placeholder="03xx xxxxxxx" className={`${inputCls} mt-1`} />
          <Err msg={errors.phone} />
        </label>

        <label className="text-xs text-slate-400">
          Amount (PKR)
          <input
            inputMode="decimal" value={form.amount}
            onChange={(e) => setForm((f) => ({ ...f, amount: cleanMoney(e.target.value) }))}
            placeholder="0" className={`${inputCls} mt-1 text-base font-semibold`}
          />
          <Err msg={errors.amount} />
        </label>

        <label className="text-xs text-slate-400">
          Date
          <input type="date" value={form.date} onChange={set("date")} className={`${inputCls} mt-1 [color-scheme:dark]`} />
          <Err msg={errors.date} />
        </label>

        <label className="text-xs text-slate-400 sm:col-span-2 lg:col-span-1 xl:col-span-2">
          Note (optional)
          <input value={form.note} onChange={set("note")} maxLength={300} placeholder="What was taken, or a reminder" className={`${inputCls} mt-1`} />
          <Err msg={errors.note} />
        </label>
      </div>

      <div className="mt-5 flex justify-end gap-3">
        <button type="button" onClick={clear} disabled={saving}
          className="rounded-lg bg-slate-800 px-4 py-2 text-sm text-slate-200 hover:bg-slate-700 disabled:opacity-60">
          {editing ? "Cancel" : "Clear"}
        </button>
        <button type="submit" disabled={saving}
          className="rounded-xl bg-emerald-500 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60">
          {saving ? "Saving..." : editing ? "Save changes" : "Save record"}
        </button>
      </div>
    </form>
  );
}

/* ---------------- Window: debt details ---------------- */
function DetailModal({ debt, busy, onClose, onEdit, onDelete }) {
  const rows = [
    ["Amount", pkr(debt.amount)],
    ["Date", fmtIso(debt.date)],
    ["Phone", debt.phone || "—"],
    ["Note", debt.note || "—"],
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="max-h-[90vh] w-full max-w-md overflow-auto rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="truncate text-lg font-semibold text-white">{debt.customer}</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <dl className="space-y-2 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="text-slate-400">{label}</dt>
              <dd className={`text-right ${label === "Amount" ? "text-base font-bold text-white" : "text-slate-200"}`}>{value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-5 flex justify-end gap-3">
          <button type="button" onClick={() => onDelete(debt)} disabled={busy}
            className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm text-red-300 hover:bg-red-500/20 disabled:opacity-50">
            Delete
          </button>
          <button type="button" onClick={() => onEdit(debt)}
            className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-500">
            Edit
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Debt list: name, edit, delete ---------------- */
function DebtList({ debts, query, loading, error, onRetry, onView, onEdit, onDelete, busyId, editingId }) {
  const q = query.trim().toLowerCase();
  const shown = useMemo(
    () =>
      debts.filter(
        (d) =>
          !q ||
          d.customer.toLowerCase().includes(q) ||
          (d.phone || "").toLowerCase().includes(q) ||
          (d.note || "").toLowerCase().includes(q)
      ),
    [debts, q]
  );

  return (
    <section className={`${panelCls} min-h-[24rem]`}>
      <div className="shrink-0 border-b border-white/5 px-4 py-3">
        <h2 className="text-base font-semibold text-white">Debt list</h2>
        <div className="text-xs text-slate-400">
          {shown.length} record{shown.length === 1 ? "" : "s"}
        </div>
      </div>

      {error && (
        <div className="m-3 flex shrink-0 items-center gap-3 rounded-xl border border-red-500/50 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
          <span>{error}</span>
          <button onClick={onRetry} className="ml-auto rounded-lg bg-slate-800 px-3 py-1 text-slate-200 hover:bg-slate-700">Try again</button>
        </div>
      )}

      <ul className="min-h-0 flex-1 divide-y divide-white/5 overflow-auto">
        {shown.map((d) => (
          <li
            key={d.id}
            className={`flex items-center gap-3 px-4 py-3 ${editingId === d.id ? "bg-orange-500/10" : "hover:bg-white/[0.03]"}`}
          >
            <button onClick={() => onView(d)} title="View details"
              className="min-w-0 flex-1 truncate text-left text-sm font-semibold text-white hover:text-sky-300">
              {d.customer}
            </button>

            <div className="flex items-center gap-1.5">
              <button onClick={() => onEdit(d)} aria-label="Edit record" title="Edit this record"
                className="rounded-lg border border-sky-500/40 bg-sky-500/15 p-1.5 text-sky-300 hover:bg-sky-500/25">
                <Pencil className="h-4 w-4" />
              </button>
              <button onClick={() => onDelete(d)} disabled={busyId === d.id} aria-label="Delete record" title="Delete this record"
                className="rounded-lg border border-red-500/40 bg-red-500/10 p-1.5 text-red-400 hover:bg-red-500/20 disabled:opacity-50">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </li>
        ))}
        {shown.length === 0 && (
          <li className="px-4 py-14 text-center text-sm text-slate-500">
            {loading ? "Loading..." : debts.length === 0 && !error ? "No debt records yet. Add one using the form." : "Nothing matches your search."}
          </li>
        )}
      </ul>
    </section>
  );
}

/* ---------------- Page ---------------- */
export default function DebtRecord() {
  const [query, setQuery] = useState("");
  const [debts, setDebts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null); // { type: "ok" | "error", text }
  const [editing, setEditing] = useState(null); // the record loaded into the form
  const [viewing, setViewing] = useState(null); // the record whose details window is open
  const [busyId, setBusyId] = useState(null); // the record being deleted

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      setDebts(asList(await listDebts()).map(normalize));
    } catch (err) {
      setDebts([]);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Customers already on file (for the name suggestions) and what each still owes
  const customers = useMemo(() => {
    const map = new Map();
    debts.forEach((d) => {
      const key = d.customer.trim().toLowerCase();
      const entry = map.get(key) ?? { name: d.customer, phone: "", owes: 0 };
      entry.owes += d.remaining;
      if (!entry.phone && d.phone) entry.phone = d.phone;
      map.set(key, entry);
    });
    return map;
  }, [debts]);

  const handleSaved = (text) => {
    setEditing(null);
    setNotice({ type: "ok", text });
    load();
  };

  const handleDelete = async (d) => {
    const extra = d.payments?.length ? `\n\nIts ${d.payments.length} payment(s) are deleted too.` : "";
    if (!window.confirm(`Delete the record of ${d.customer} (${pkr(d.amount)})?${extra}`)) return;
    setBusyId(d.id);
    setNotice(null);
    try {
      await deleteDebt(d.id);
      setDebts((list) => list.filter((x) => x.id !== d.id));
      if (editing?.id === d.id) setEditing(null);
      if (viewing?.id === d.id) setViewing(null);
      setNotice({ type: "ok", text: `Record of ${d.customer} deleted.` });
    } catch (err) {
      setNotice({ type: "error", text: err.message });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-[#0b1020] via-[#0a0f1f] to-[#0c1226] font-sans text-slate-200 lg:h-screen lg:overflow-hidden">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col lg:h-full">
        <Header
          title="Debt Record"
          subtitle="Save what customers owe you."
          searchValue={query}
          onSearch={setQuery}
          placeholder="Search by customer, phone or note..."
        />

        <main className="flex min-h-0 flex-1 flex-col gap-3 px-6 py-4">
          {notice && (
            <div className={`flex shrink-0 items-center gap-3 rounded-xl border px-4 py-2.5 text-sm ${
              notice.type === "ok" ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-300" : "border-red-500/50 bg-red-500/10 text-red-300"
            }`}>
              {notice.type === "ok" && <CheckCircle2 className="h-5 w-5 shrink-0" />}
              <span>{notice.text}</span>
              <button onClick={() => setNotice(null)} className="ml-auto text-xs opacity-80 hover:opacity-100">Dismiss</button>
            </div>
          )}

          <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
            <DebtForm
              customers={customers}
              editing={editing}
              onSaved={handleSaved}
              onCancelEdit={() => setEditing(null)}
            />
            <DebtList
              debts={debts}
              query={query}
              loading={loading}
              error={error}
              onRetry={load}
              onView={setViewing}
              onEdit={(d) => { setNotice(null); setEditing(d); }}
              onDelete={handleDelete}
              busyId={busyId}
              editingId={editing?.id}
            />
          </div>
        </main>

        <Footer author="Afaq Ahmad" />
      </div>

      {viewing && (
        <DetailModal
          debt={viewing}
          busy={busyId === viewing.id}
          onClose={() => setViewing(null)}
          onEdit={(d) => { setViewing(null); setNotice(null); setEditing(d); }}
          onDelete={handleDelete}
        />
      )}
    </div>
  );
}