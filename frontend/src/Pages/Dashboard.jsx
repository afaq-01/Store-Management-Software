import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ShoppingCart, Package, DollarSign, AlertTriangle, Clock, CheckCircle2,
  Calendar, Truck, ArrowRight, ArrowUp, ArrowDown, Zap, QrCode, Wallet,
  PlusSquare, ScanLine, Settings, Trash2, Printer,
} from "lucide-react";

import Sidebar from "../Components/Sidebar";
import Header from "../Components/Header";
import Footer from "../Components/Footer";
import { findItemsByBarcode, createSale, listSales, listItems } from "../Data/itemsApi";
/* ---------------- Settings ---------------- */
// An item counts as "short expiry" when it expires within this many days (same as the Inventory page)
const EXPIRY_WARN_DAYS = 7;

// How many items the Stock Status card shows
const STOCK_LIMIT = 3;

// Where the "View All" buttons go (must match the Inventory route in your router)
const INVENTORY_PATH = "/inventory";

/* ---------------- Look of the cards ---------------- */
// The numbers are worked out inside the page from real data.
const STAT_STYLES = {
  sales: { icon: ShoppingCart, card: "from-blue-900/70 to-blue-950/70 border-blue-500/30", iconBox: "bg-blue-500/20 text-sky-400" },
  items: { icon: Package, card: "from-emerald-900/70 to-emerald-950/70 border-emerald-500/30", iconBox: "bg-emerald-500/20 text-emerald-400" },
  profit: { icon: DollarSign, card: "from-purple-900/70 to-purple-950/70 border-purple-500/30", iconBox: "bg-purple-500/20 text-purple-400" },
  low: { icon: Package, card: "from-orange-900/70 to-orange-950/70 border-orange-500/30", iconBox: "bg-orange-500/20 text-orange-400" },
};

const toneClasses = {
  red: "bg-red-500/15 border-red-500/40 text-red-400",
  amber: "bg-orange-500/15 border-orange-500/40 text-orange-400",
  yellow: "bg-yellow-500/15 border-yellow-500/40 text-yellow-400",
};

// Colored bar on the left edge of each short-expiry row
const toneBar = {
  red: "border-l-red-500",
  amber: "border-l-orange-400",
  yellow: "border-l-yellow-400",
};

// Colours for the message under the scan box
const statusClasses = {
  ok: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  warn: "border-orange-500/40 bg-orange-500/10 text-orange-300",
  error: "border-red-500/40 bg-red-500/10 text-red-300",
  info: "border-white/10 bg-slate-800/60 text-slate-300",
};

/* ---------------- Helpers ---------------- */
const sameDay = (iso, d) => {
  const x = new Date(iso);
  return x.getFullYear() === d.getFullYear() && x.getMonth() === d.getMonth() && x.getDate() === d.getDate();
};

// % change compared with yesterday. null when yesterday had nothing to compare with.
const pctChange = (now, before) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);

const pkr = (n) => `PKR ${Number(n).toLocaleString()}`;

// Quantity may be "" while the user is typing, so always read it through this helper.
const qtyOf = (s) => Number(s.scanQty) || 0;

// Several items can share a barcode (the same product from different suppliers). Given those items
// (the best one to sell first comes first) and what is already in this sale, returns the first one that
// still has stock left, or null when every supplier's stock is already in the sale.
const nextItemToSell = (found, cart) =>
  found.find((it) => {
    const line = cart.find((p) => p.id === it.id);
    return it.quantity - (line ? qtyOf(line) : 0) > 0;
  }) ?? null;

// The price this sale charges for ONE unit. It starts as the item's normal selling price and the
// cashier can change it (for this sale only). While the box is empty, the normal price is used.
const priceOf = (s) => {
  const n = Number(s.price);
  return s.price === "" || !Number.isFinite(n) ? Number(s.listPrice) : n;
};
const costOf = (s) => Number(s.cost) || 0; // what the shop paid for one unit
const belowCost = (s) => priceOf(s) < costOf(s);

const nowTime = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

// Dark-themed, always-visible scrollbar. Add to any element that should scroll on overflow.
// The CSS for this class is in SCROLLBAR_CSS below (plain CSS, so it doesn't depend on Tailwind).
const scrollbar = "thin-scroll";

const SCROLLBAR_CSS = `
.thin-scroll { overflow-y: auto; overflow-x: hidden; scrollbar-gutter: stable; }
.thin-scroll::-webkit-scrollbar { width: 8px; height: 8px; }
.thin-scroll.scroll-y { overflow-y: scroll; }
.thin-scroll::-webkit-scrollbar-track { background: rgba(148, 163, 184, 0.12); border-radius: 9999px; }
.thin-scroll::-webkit-scrollbar-thumb { background: #64748b; border-radius: 9999px; }
.thin-scroll::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
@supports not selector(::-webkit-scrollbar) {
  .thin-scroll { scrollbar-width: thin; scrollbar-color: #64748b transparent; }
}
`;

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const daysLeft = (iso) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${iso}T00:00:00`);
  return Math.round((target - today) / 86400000);
};

const fmtDay = (iso) =>
  iso
    ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
    : "—";

const expiryInfo = (iso) => {
  const d = daysLeft(iso);
  const tone = d <= 3 ? "red" : d <= 7 ? "amber" : "yellow";
  const label =
    d < 0 ? (d === -1 ? "Expired yesterday" : `Expired ${-d}d ago`)
      : d === 0 ? "Expires today"
        : d === 1 ? "1 day left"
          : `${d} days left`;
  return { tone, label };
};

// Turns the server's error answer into one readable sentence
const flat = (v) =>
  Array.isArray(v) ? v.flatMap(flat) : v && typeof v === "object" ? Object.values(v).flatMap(flat) : [String(v)];
const saleErrorText = (err) => (err.fieldErrors?.lines ? flat(err.fieldErrors.lines).join(" ") : err.message);

// One row of the sale, built from an item the server returned
const toLine = (item) => ({
  id: item.id,
  name: item.name,
  emoji: item.emoji,
  image: item.image,
  price: item.selling_price, // the price charged in this sale (the cashier can change it)
  listPrice: item.selling_price, // the item's normal selling price
  cost: item.purchase_price, // what the shop paid for it
  unit: item.unit,
  stock: item.quantity,
  expiry: item.expiry,
  supplier: item.supplier,
  scanQty: 1,
  time: nowTime(),
});

// 80mm thermal-style receipt, built from the sale the server saved (so prices and number are the real ones)
const receiptHtml = (sale) => {
  const when = new Date(sale.created_at);
  const rows = sale.lines
    .map(
      (l) => `
          <tr>
            <td class="name">${escapeHtml(l.name)}</td>
            <td class="num">${l.qty} x ${Number(l.price).toLocaleString()}</td>
            <td class="num amt">${Number(l.total).toLocaleString()}</td>
          </tr>`
    )
    .join("");
  const itemCount = sale.lines.reduce((n, l) => n + l.qty, 0);

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Receipt ${escapeHtml(sale.number)}</title>
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    * { box-sizing: border-box; }
    body { font-family: "Courier New", monospace; font-size: 12px; color: #000; width: 72mm; margin: 0 auto; padding: 8px 0; }
    h1 { font-size: 16px; text-align: center; margin: 0 0 2px; }
    .center { text-align: center; }
    .muted { font-size: 11px; }
    hr { border: 0; border-top: 1px dashed #000; margin: 8px 0; }
    table { width: 100%; border-collapse: collapse; }
    th { text-align: left; font-weight: bold; padding-bottom: 4px; }
    td { padding: 2px 0; vertical-align: top; }
    .num { text-align: right; white-space: nowrap; }
    .amt { padding-left: 6px; }
    .total { display: flex; justify-content: space-between; font-size: 14px; font-weight: bold; }
  </style>
</head>
<body>
  <h1>HASH-MART RECEIPT</h1>
  <div class="center muted">Receipt ${escapeHtml(sale.number)}</div>
  <div class="center muted">${escapeHtml(when.toLocaleDateString())} ${escapeHtml(when.toLocaleTimeString())}</div>
  <hr />
  <table>
    <thead>
      <tr><th>Item</th><th class="num">Qty x Price</th><th class="num amt">PKR</th></tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <hr />
  <div class="muted" style="display:flex;justify-content:space-between"><span>Items</span><span>${itemCount}</span></div>
  <div class="total"><span>TOTAL</span><span>${escapeHtml(pkr(sale.total))}</span></div>
  <hr />
  <div class="center">Thank you for shopping!</div>
  <br/>
  <div class="center">Software Developer : Afaq Ahmad</div>
  <div class="center">Contact # 03495615693</div>

  <script>window.onload = function () { window.print(); };</script>
</body>
</html>`;
};

/* ---------------- Small building blocks ---------------- */
const Panel = ({ className = "", children }) => (
  <section className={`flex min-h-0 flex-col overflow-hidden rounded-2xl border bg-slate-900/60 p-4 ${className}`}>
    {children}
  </section>
);

const PanelHeader = ({ icon: Icon, iconClass, title, link, onLink }) => (
  <div className="mb-2 flex shrink-0 items-center justify-between">
    <div className="flex items-center gap-2.5">
      <Icon className={`h-5 w-5 ${iconClass}`} />
      <h2 className="text-base font-semibold text-white">{title}</h2>
    </div>
    {link && (
      <button onClick={onLink} className="flex items-center gap-1 text-xs font-medium text-sky-400 hover:text-sky-300">
        View All <ArrowRight className="h-3 w-3" />
      </button>
    )}
  </div>
);

const ItemPic = ({ line, className }) =>
  line.image ? <img src={line.image} alt="" className={`${className} object-contain`} /> : <span>{line.emoji}</span>;

/* ---------------- Page ---------------- */
export default function Dashboard() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [scanned, setScanned] = useState([]); // the sale being rung up right now
  const [code, setCode] = useState("");
  const [status, setStatus] = useState(null); // { type: "ok" | "warn" | "error" | "info", text }
  const [saving, setSaving] = useState(false);
  const [lastSale, setLastSale] = useState(null); // the sale that was saved most recently, used by the Print button
  const scanRef = useRef(null);
  const savingRef = useRef(false); // stops a double click / double Shift from saving the sale twice

  // Real data for the cards
  const [allSales, setAllSales] = useState([]);
  const [allItems, setAllItems] = useState([]);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState("");

  const loadStats = async () => {
    try {
      const [s, i] = await Promise.all([listSales(), listItems()]);
      setAllSales(s);
      setAllItems(i);
      setStatsError("");
    } catch (err) {
      setStatsError(err.message);
    } finally {
      setStatsLoading(false);
    }
  };

  useEffect(() => { loadStats(); }, []);

  // The three cards at the top
  const stats = useMemo(() => {
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    const sumFor = (day, pick) =>
      allSales.filter((s) => sameDay(s.created_at, day)).reduce((t, s) => t + pick(s), 0);
    const total = (s) => Number(s.total);
    const units = (s) => s.lines.reduce((n, l) => n + l.qty, 0);

    const salesToday = sumFor(today, total);
    const itemsToday = sumFor(today, units);
    const lowCount = allItems.filter((i) => i.quantity <= i.low_stock_alert).length;
    const show = (v) => (statsLoading ? "…" : v);

    return [
      { ...STAT_STYLES.sales, label: "Total Sales Today", value: show(pkr(salesToday)), change: pctChange(salesToday, sumFor(yesterday, total)) },
      { ...STAT_STYLES.items, label: "Items Sold", value: show(itemsToday), change: pctChange(itemsToday, sumFor(yesterday, units)) },
      { ...STAT_STYLES.low, label: "Low Stock Items", value: show(lowCount), warn: lowCount > 0 },
    ];
  }, [allSales, allItems, statsLoading]);

  // Always holds the latest list, so two scans arriving back-to-back never use an out-of-date copy.
  const cartRef = useRef([]);
  const updateCart = (fn) => {
    const next = fn(cartRef.current);
    cartRef.current = next;
    setScanned(next);
  };

  // Keep the scan box focused. If the cashier starts typing (or a scanner starts "typing")
  // while no field is selected, the characters go into the scan box.
  useEffect(() => {
    scanRef.current?.focus();
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
      const t = e.target;
      if (t instanceof HTMLElement && (["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) || t.isContentEditable)) return;
      scanRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const q = query.trim().toLowerCase();
  const match = (name) => !q || name.toLowerCase().includes(q);

  // Short Expiry card: real items that have expired or expire soon, most urgent first.
  // Items with no stock left are skipped.
  const expiringItems = allItems
    .filter((i) => i.expiry && i.quantity > 0 && daysLeft(i.expiry) <= EXPIRY_WARN_DAYS)
    .sort((a, b) => a.expiry.localeCompare(b.expiry));
  const expiringF = expiringItems.filter((e) => match(e.name));

  // Stock Status card: real items, running-low ones first, then the least stock first
  const maxQty = Math.max(1, ...allItems.map((i) => i.quantity)); // bar length is measured against the best-stocked item
  const stockItems = [...allItems].sort((a, b) => {
    const lowA = a.quantity <= a.low_stock_alert;
    const lowB = b.quantity <= b.low_stock_alert;
    if (lowA !== lowB) return lowA ? -1 : 1;
    return a.quantity - b.quantity;
  });
  const stockMatches = stockItems.filter((s) => match(s.name));
  const stockF = stockMatches.slice(0, STOCK_LIMIT);

  const scannedF = scanned.filter((s) => match(s.name));

  // Total always covers every scanned item, even when the search filters the rows.
  const totalAmount = scanned.reduce((sum, s) => sum + priceOf(s) * qtyOf(s), 0);

  // Newest scan is always first in the list.
  const lastScanned = scanned[0] || null;
  const lastExpired = lastScanned?.expiry && daysLeft(lastScanned.expiry) < 0;

  // A scanner types the barcode and presses Enter.
  const onScanKey = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const value = code.trim();
    setCode("");
    if (value) handleScan(value);
  };

  const handleScan = async (value) => {
    setStatus({ type: "info", text: `Looking up ${value}...` });
    try {
      // every supplier's item with this barcode, the one to sell first at the top
      const found = await findItemsByBarcode(value);
      if (found.length === 0) return setStatus({ type: "error", text: `No item found with barcode ${value}.` });

      // the first supplier that still has stock left after what is already in this sale
      const item = nextItemToSell(found, cartRef.current);
      if (!item) {
        const total = found.reduce((t, it) => t + it.quantity, 0);
        return setStatus({
          type: "error",
          text: total <= 0
            ? `${found[0].name} is out of stock.`
            : `No more ${found[0].name} in stock: all ${total} ${found[0].unit} are already in this sale.`,
        });
      }

      // A repeat scan raises the quantity and moves the row to the top; a new item gets a new row.
      updateCart((prev) => {
        const existing = prev.find((p) => p.id === item.id);
        if (!existing) return [toLine(item), ...prev];
        const updated = { ...existing, stock: item.quantity, scanQty: qtyOf(existing) + 1, time: nowTime() };
        return [updated, ...prev.filter((p) => p.id !== item.id)];
      });

      const expired = item.expiry && daysLeft(item.expiry) < 0;
      const switched = item.id !== found[0].id; // the first choice is used up in this sale
      setStatus(
        expired
          ? { type: "warn", text: `${item.name} expired on ${fmtDay(item.expiry)}.` }
          : switched
            ? { type: "ok", text: `${item.name} added from ${item.supplier || "another supplier"}: the first supplier's stock is used up in this sale.` }
            : { type: "ok", text: `${item.name} added.` }
      );
    } catch (err) {
      setStatus({ type: "error", text: err.message });
    }
  };

  const clearScanned = () => { updateCart(() => []); setStatus(null); scanRef.current?.focus(); };

  // Sets an item's quantity from the input field. Digits only, 1 up to the stock available;
  // empty is allowed while typing.
  const setQty = (id, raw) => {
    const digits = String(raw).replace(/\D/g, "").slice(0, 4);

    const line = cartRef.current.find((p) => p.id === id);
    if (line && digits !== "" && Number(digits) > line.stock) {
      setStatus({ type: "warn", text: `Only ${line.stock} ${line.unit} of ${line.name}${line.supplier ? ` from ${line.supplier}` : ""} in stock. Scan the barcode again to add more from another supplier, if there is stock.` });
    }
    updateCart((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const value = digits === "" ? "" : Math.min(Math.max(1, Number(digits)), p.stock);
        return { ...p, scanQty: value };
      })
    );
  };

  // When the field loses focus, an empty / invalid quantity goes back to 1.
  const fixQty = (id) =>
    updateCart((prev) => prev.map((p) => (p.id === id && qtyOf(p) < 1 ? { ...p, scanQty: 1 } : p)));

  // Changes the price of one item for THIS sale only (the item's normal price is not touched).
  // Digits and one decimal point, up to 2 decimals.
  const setPrice = (id, raw) => {
    let v = String(raw).replace(/[^\d.]/g, "");
    const dot = v.indexOf(".");
    if (dot !== -1) v = v.slice(0, dot + 1) + v.slice(dot + 1).replace(/\./g, "").slice(0, 2);
    v = v.slice(0, 11);
    updateCart((prev) => prev.map((p) => (p.id === id ? { ...p, price: v } : p)));
  };

  // When the field loses focus, an empty / invalid price goes back to the normal price.
  const fixPrice = (id) =>
    updateCart((prev) =>
      prev.map((p) => (p.id === id && (p.price === "" || !Number.isFinite(Number(p.price))) ? { ...p, price: p.listPrice } : p))
    );

  // Removes one item (the whole row) from the sale.
  const deleteScanned = (id) => updateCart((prev) => prev.filter((p) => p.id !== id));

  // Saves the sale on the server (stock goes down, date and time are stored) and clears the list.
  const completeSale = async () => {
    if (saving || savingRef.current || cartRef.current.length === 0) return;
    const cart = cartRef.current;

    // Selling below the purchase price is allowed, but the cashier must confirm it.
    const losing = cart.filter(belowCost);
    if (losing.length) {
      const list = losing.map((s) => `• ${s.name}: ${pkr(priceOf(s))} (you paid ${pkr(costOf(s))})`).join("\n");
      if (!window.confirm(`These items are being sold for LESS than you paid for them:\n\n${list}\n\nSell anyway?`)) return;
    }

    const lines = cart.map((s) => ({ item: s.id, qty: Math.max(1, qtyOf(s)), price: priceOf(s) }));

    savingRef.current = true;
    setSaving(true);
    try {
      const sale = await createSale(lines);
      updateCart(() => []);   // clears the Recently Scanned list
      setLastSale(sale);      // keeps the saved sale so it can be printed
      loadStats();            // refreshes the cards: today's totals and stock levels just changed
      setStatus({ type: "ok", text: `Sale ${sale.number} completed. Total ${pkr(sale.total)}.` });
    } catch (err) {
      setStatus({ type: "error", text: saleErrorText(err) });
    } finally {
      savingRef.current = false;
      setSaving(false);
      scanRef.current?.focus();
    }
  };

  // Pressing and releasing the Shift key on its own also completes the sale.
  // If another key is pressed while Shift is held (a capital letter, Shift+Tab, a scanner
  // typing an uppercase barcode), it is NOT treated as a sale shortcut.
  const completeRef = useRef(completeSale);
  completeRef.current = completeSale; // always the latest version, so the key handler never uses old data
  useEffect(() => {
    let shiftAlone = false;
    const onDown = (e) => {
      if (e.key === "Shift") {
        if (!e.repeat) shiftAlone = true;
      } else {
        shiftAlone = false;
      }
    };
    const onUp = (e) => {
      if (e.key !== "Shift") return;
      if (shiftAlone) completeRef.current();
      shiftAlone = false;
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
    };
  }, []);

  // Prints the receipt of the last saved sale.
  const printLastSale = () => {
    if (!lastSale) return;
    const w = window.open("", "_blank", "width=380,height=640");
    if (!w) {
      setStatus({ type: "warn", text: "The receipt window was blocked. Allow pop-ups for this site." });
      return;
    }
    w.document.write(receiptHtml(lastSale));
    w.document.close();
  };

  return (
    // Desktop (lg+): exactly one screen tall, no page scroll.
    // Smaller screens: falls back to normal scrolling so nothing gets cut off.
    <div className="flex min-h-screen bg-gradient-to-br from-[#0b1020] via-[#0a0f1f] to-[#0c1226] font-sans text-slate-200 lg:h-screen lg:overflow-hidden">
      <style>{SCROLLBAR_CSS}</style>
      <Sidebar active="Dashboard" />

      <div className="flex min-w-0 flex-1 flex-col lg:h-full">
        <Header userName="Adil" searchValue={query} onSearch={setQuery} />

        <main className="flex min-h-0 flex-1 flex-col gap-3 px-6 py-4">
          {statsError && (
            <div className="flex shrink-0 items-center gap-3 rounded-xl border border-red-500/50 bg-red-500/10 px-4 py-2 text-sm text-red-300">
              <span>{statsError}</span>
              <button onClick={loadStats} className="ml-auto rounded-lg bg-slate-800 px-3 py-1 text-slate-200 hover:bg-slate-700">Try again</button>
            </div>
          )}

          {/* Stat cards: 3 cards share the full width */}
          <div className="grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-3">
            {stats.map(({ label, value, change, warn, icon: Icon, card, iconBox }) => (
              <div key={label} className={`relative flex items-center gap-3 rounded-2xl border bg-gradient-to-br p-3 ${card}`}>
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconBox}`}>
                  <Icon className="h-6 w-6" />
                </div>
                <div>
                  <div className="text-xs text-slate-300">{label}</div>
                  <div className="text-2xl font-bold leading-tight text-white">{value}</div>
                </div>

                {change != null && (
                  <span className={`absolute bottom-2 right-3 flex items-center text-xs font-semibold ${change >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                    {change >= 0 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />} {Math.abs(change)}%
                  </span>
                )}

                {warn && <AlertTriangle className="absolute bottom-2 right-3 h-4 w-4 text-orange-400" />}
              </div>
            ))}
          </div>

          {/* Row 2: Recently scanned + Last scanned */}
          <div className="grid min-h-0 flex-[1.15] grid-cols-1 gap-3 lg:grid-cols-5 lg:grid-rows-[minmax(0,1fr)]">
            {/* Recently Scanned */}
            <Panel className="border-white/10 lg:col-span-2">
              <div className="mb-2 flex shrink-0 items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <ScanLine className="h-5 w-5 text-sky-400" />
                  <h2 className="text-base font-semibold text-white">Recently Scanned</h2>
                </div>
                <button
                  onClick={clearScanned}
                  disabled={scanned.length === 0 || saving}
                  className="flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/15 px-2.5 py-1 text-xs font-medium text-red-400 transition hover:bg-red-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 className="h-3 w-3" /> Clear
                </button>
              </div>

              {/* Scrollable list */}
              {/* Outer box sets the height; the inner box fills it and scrolls when the rows are taller. */}
              <div className="relative h-64 shrink-0 lg:h-auto lg:min-h-[7rem] lg:flex-1">
                <div className={`absolute inset-0 overscroll-contain ${scrollbar} scroll-y`}>
                  {scannedF.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-xs text-slate-500">
                      {scanned.length === 0 ? "No items scanned yet" : "No matching items"}
                    </div>
                  ) : (
                    <table className="w-full text-xs">
                      <thead className="sticky top-0 z-10 bg-slate-900">
                        <tr className="text-left text-slate-400">
                          <th className="pb-1 font-normal">Item</th>
                          <th className="pb-1 text-center font-normal">Qty</th>
                          <th className="pb-1 text-center font-normal">Price</th>
                          <th className="pb-1 text-right font-normal">Time</th>
                          <th className="w-6 pb-1" aria-label="Delete"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {scannedF.map((s) => (
                          <tr key={s.id} className={belowCost(s) ? "bg-red-500/5" : ""}>
                            <td className="py-1">
                              <span className="flex items-center gap-2 font-medium text-white">
                                <span className="flex h-5 w-5 shrink-0 items-center justify-center text-base"><ItemPic line={s} className="h-5 w-5" /></span> {s.name}
                              </span>
                              {belowCost(s) ? (
                                <span className="mt-0.5 flex items-center gap-1 text-[10px] font-medium text-red-400">
                                  <AlertTriangle className="h-3 w-3 shrink-0" /> Below purchase price ({pkr(costOf(s))})
                                </span>
                              ) : priceOf(s) !== Number(s.listPrice) ? (
                                <span className="mt-0.5 block text-[10px] text-amber-300">Normal price {pkr(s.listPrice)}</span>
                              ) : null}
                            </td>
                            <td className="py-1 text-center text-white">
                              <input
                                type="text"
                                inputMode="numeric"
                                value={s.scanQty}
                                onChange={(e) => setQty(s.id, e.target.value)}
                                onBlur={() => fixQty(s.id)}
                                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); scanRef.current?.focus(); } }}
                                onFocus={(e) => e.target.select()}
                                aria-label={`Quantity of ${s.name}`}
                                className="w-12 rounded-md border border-white/10 bg-slate-800/70 px-1 py-0.5 text-center text-xs font-semibold tabular-nums text-white outline-none transition focus:border-sky-400 focus:ring-1 focus:ring-sky-400"
                              />
                            </td>
                            <td className="py-1 text-center">
                              <input
                                type="text"
                                inputMode="decimal"
                                value={s.price}
                                onChange={(e) => setPrice(s.id, e.target.value)}
                                onBlur={() => fixPrice(s.id)}
                                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); scanRef.current?.focus(); } }}
                                onFocus={(e) => e.target.select()}
                                aria-label={`Price of ${s.name} for this sale`}
                                title="Change the price for this sale only"
                                className={`w-16 rounded-md border px-1 py-0.5 text-center text-xs font-semibold tabular-nums outline-none transition focus:ring-1 ${belowCost(s)
                                  ? "border-red-500/70 bg-red-500/15 text-red-300 focus:border-red-400 focus:ring-red-400"
                                  : priceOf(s) !== Number(s.listPrice)
                                    ? "border-amber-500/50 bg-slate-800/70 text-amber-200 focus:border-amber-400 focus:ring-amber-400"
                                    : "border-white/10 bg-slate-800/70 text-white focus:border-sky-400 focus:ring-sky-400"
                                  }`}
                              />
                            </td>
                            <td className="py-1 text-right text-slate-300">{s.time}</td>
                            <td className="py-1 pl-1 text-right">
                              <button
                                onClick={() => deleteScanned(s.id)}
                                title={`Remove ${s.name}`}
                                aria-label={`Remove ${s.name}`}
                                className="rounded-md p-1 text-slate-400 transition hover:bg-red-500/20 hover:text-red-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              {/* Total at the bottom */}
              <div className="mt-2 flex shrink-0 items-center justify-between rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5">
                <span className="text-xs font-medium text-emerald-300">Total Amount</span>
                <span className="text-sm font-bold text-emerald-400">{pkr(totalAmount)}</span>
              </div>

              {/* Save the sale, or print the last saved one */}
              <div className="mt-2 grid shrink-0 grid-cols-2 gap-2">
                <button
                  onClick={completeSale}
                  disabled={scanned.length === 0 || saving}
                  title="Click, or press the Shift key"
                  className="flex items-center justify-center gap-2 rounded-lg bg-emerald-600 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <CheckCircle2 className="h-4 w-4" /> {saving ? "Saving sale..." : "Complete Sale"}
                </button>
                <button
                  onClick={printLastSale}
                  disabled={!lastSale || saving}
                  title={lastSale ? `Print receipt ${lastSale.number}` : "Complete a sale first"}
                  className="flex items-center justify-center gap-2 rounded-lg bg-sky-600 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Printer className="h-4 w-4" /> Print Receipt
                </button>
              </div>
            </Panel>

            <Panel className="border-emerald-500/40 shadow-[0_0_30px_-10px] shadow-indigo-500/40 lg:col-span-3">
              <div className="grid min-h-0 flex-1 gap-3 md:grid-cols-[1fr_210px]">
                <div className="flex min-h-0 flex-col">
                  <div className="mb-2 flex shrink-0 items-center gap-2.5">
                    <CheckCircle2 className="h-6 w-6 text-emerald-400" />
                    <h2 className="text-base font-semibold text-white">Last Scanned Item</h2>
                  </div>

                  {lastScanned ? (
                    <>
                      <div className="flex min-h-0 flex-1 items-center gap-4 rounded-xl border border-white/5 bg-slate-950/50 p-3">
                        <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-800/60 text-6xl">
                          <ItemPic line={lastScanned} className="h-full w-full" />
                        </div>
                        <div className="flex-1">
                          <div className="text-xl font-bold leading-tight text-white">{lastScanned.name}</div>
                          <div className="text-xl font-bold leading-tight text-emerald-400">{pkr(lastScanned.price)}</div>
                          <dl className="mt-1.5 space-y-0.5 text-xs text-slate-400">
                            {[
                              [Calendar, "Expiry Date:", fmtDay(lastScanned.expiry)],
                              [Package, "In stock:", `${lastScanned.stock} ${lastScanned.unit}`],
                              [Truck, "Supplier:", lastScanned.supplier || "—"],
                            ].map(([Icon, k, v]) => (
                              <div key={k} className="flex items-center gap-2">
                                <Icon className="h-3.5 w-3.5" />
                                <dt className="w-20">{k}</dt>
                                <dd className="font-semibold text-white">{v}</dd>
                              </div>
                            ))}
                          </dl>
                        </div>
                      </div>
                      {lastExpired ? (
                        <div className="mt-2 flex shrink-0 items-center justify-center gap-2 rounded-lg border border-orange-500/50 bg-orange-500/10 py-1.5 text-xs font-medium text-orange-300">
                          <AlertTriangle className="h-4 w-4" /> This item has expired. Check before selling.
                        </div>
                      ) : (
                        <div className="mt-2 flex shrink-0 items-center justify-center gap-2 rounded-lg border border-emerald-500/50 bg-emerald-500/10 py-1.5 text-xs font-medium text-emerald-300">
                          <CheckCircle2 className="h-4 w-4" /> Item Found Successfully!
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/10 bg-slate-950/50 p-3 text-center">
                      <ScanLine className="h-8 w-8 text-slate-500" />
                      <p className="text-xs text-slate-400">No item scanned yet. Scan a product to see its details here.</p>
                    </div>
                  )}
                </div>

                {/* Scan box: a barcode scanner types into this field, then presses Enter */}
                <div className="flex min-h-0 flex-col items-center justify-center rounded-xl border border-white/10 bg-slate-950/50 p-3 text-center">
                  <ScanLine className="h-8 w-8 text-sky-400" />
                  <h3 className="mt-1 text-sm font-semibold text-white">Scan Product</h3>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-400">Scan a barcode, or type it and press Enter</p>
                  <input
                    ref={scanRef}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    onKeyDown={onScanKey}
                    placeholder="Barcode..."
                    autoComplete="off"
                    aria-label="Scan barcode"
                    className="mt-2 w-full rounded-lg border border-sky-500/40 bg-slate-900 px-3 py-2 text-center text-sm text-white outline-none placeholder:text-slate-500 focus:border-sky-400 focus:ring-1 focus:ring-sky-400"
                  />
                  <div className={`mt-2 min-h-[2.5rem] w-full rounded-lg border px-2 py-1.5 text-[11px] leading-snug ${statusClasses[status?.type ?? "info"]}`}>
                    {status ? status.text : "Ready to scan"}
                  </div>
                </div>
              </div>
            </Panel>
          </div>

          {/* Row 3: Short expiry, Stock status, Quick actions */}
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)]">
            {/* Short Expiry */}
            <Panel className="border-red-500/40 lg:col-span-4">
              <div className="mb-2 flex shrink-0 items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <AlertTriangle className="h-6 w-6 text-red-500" />
                  <h2 className="text-base font-semibold text-white">Short Expiry Items</h2>
                </div>
                <button
                  onClick={() => navigate(INVENTORY_PATH, { state: { status: "expiring" } })}
                  className="flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/15 px-2.5 py-1 text-xs font-medium text-red-400 hover:bg-red-500/25"
                >
                  View All <ArrowRight className="h-3 w-3" />
                </button>
              </div>
              <ul className={`flex min-h-0 flex-1 flex-col gap-2 ${scrollbar}`}>
                {expiringF.length === 0 && (
                  <li className="flex flex-1 items-center justify-center text-xs text-slate-500">
                    {statsLoading
                      ? "Loading..."
                      : expiringItems.length === 0
                        ? "No items are close to expiry."
                        : "No matching items"}
                  </li>
                )}
                {expiringF.map((e) => {
                  const info = expiryInfo(e.expiry);
                  return (
                    <li
                      key={e.id}
                      className={`flex shrink-0 items-center gap-3 rounded-xl border border-white/5 border-l-4 bg-slate-950/50 px-3 py-2 ${toneBar[info.tone]}`}
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-800/70 text-2xl">
                        <ItemPic line={e} className="h-full w-full" />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-white">{e.name}</div>
                        <div className="mt-0.5 flex items-center gap-3 text-xs text-slate-400">
                          <span className="flex min-w-0 items-center gap-1">
                            <Truck className="h-3 w-3 shrink-0" />
                            <span className="truncate">{e.supplier || "No supplier"}</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1 text-slate-300">
                            <Package className="h-3 w-3" />
                            {e.quantity} {e.unit}
                          </span>
                        </div>
                      </div>

                      <span className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-medium ${toneClasses[info.tone]}`}>
                        <Clock className="h-3.5 w-3.5" /> {info.label}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Panel>

            {/* Stock Status */}
            <Panel className="border-white/10 lg:col-span-4">
              <PanelHeader
                icon={Package} iconClass="text-sky-400" title="Stock Status" link
                onLink={() => navigate(INVENTORY_PATH, { state: { status: "low" } })}
              />
              <ul className={`flex min-h-0 flex-1 flex-col divide-y divide-white/5 ${scrollbar}`}>
                {stockF.length === 0 && (
                  <li className="flex flex-1 items-center justify-center text-xs text-slate-500">
                    {statsLoading
                      ? "Loading..."
                      : stockItems.length === 0
                        ? "No items yet. Add one from the Add Item page."
                        : "No matching items"}
                  </li>
                )}
                {stockF.map((s) => {
                  const out = s.quantity === 0;
                  const low = s.quantity <= s.low_stock_alert; // each item has its own alert level
                  const pct = s.quantity > 0 ? Math.max(4, Math.round((s.quantity / maxQty) * 100)) : 0;
                  const bar = out ? "bg-red-400" : low ? "bg-orange-400" : "bg-emerald-400";
                  return (
                    <li key={s.id} className="flex shrink-0 items-center gap-3 py-2 text-xs">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-md bg-slate-800/70 text-base">
                        <ItemPic line={s} className="h-full w-full" />
                      </span>
                      <span className="w-28 shrink-0 truncate text-slate-200" title={s.name}>{s.name}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-700/60">
                        <div className={`h-full rounded-full ${bar}`} style={{ width: `${pct}%` }} />
                      </div>
                      <span className={`flex w-24 shrink-0 items-center justify-end gap-1 whitespace-nowrap ${out ? "text-red-400" : low ? "text-orange-300" : "text-slate-300"}`}>
                        {low && <AlertTriangle className="h-3.5 w-3.5" />}
                        {s.quantity} {s.unit}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {stockMatches.length > STOCK_LIMIT && (
                <div className="mt-1 shrink-0 text-center text-[11px] text-slate-500">
                  +{stockMatches.length - STOCK_LIMIT} more items. Use View All to see them.
                </div>
              )}
            </Panel>

            {/* Quick Actions */}
            <Panel className="border-white/10 lg:col-span-4">
              <div className="mb-2 flex shrink-0 items-center gap-2.5">
                <Zap className="h-5 w-5 text-yellow-400" />
                <h2 className="text-base font-semibold text-white">Quick Actions</h2>
              </div>
              <div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-2.5">
                {[
                  // Change the "to" paths to match your router
                  { label: "Debt Record", icon: Wallet, cls: "bg-blue-600 hover:bg-blue-500", to: "/debt-record" },
                  { label: "Add Item", icon: PlusSquare, cls: "bg-emerald-500 hover:bg-emerald-400", to: "/add-item" },
                  { label: "QR Codes", icon: QrCode, cls: "bg-purple-600 hover:bg-purple-500", to: "/qr-codes" },
                  { label: "Settings", icon: Settings, cls: "bg-slate-700/70 hover:bg-slate-700", to: "/setting"  },
                ].map(({ label, sub, icon: Icon, cls, to }) => (
                  <button
                    key={label}
                    onClick={() => to && navigate(to)}
                    className={`flex flex-col items-center justify-center gap-0.5 rounded-xl text-white transition ${cls}`}
                  >
                    <Icon className="h-5 w-5" />
                    <span className="text-xs font-semibold leading-none">{label}</span>
                    {sub && <span className="text-[10px] leading-none opacity-80">{sub}</span>}
                  </button>
                ))}
              </div>
            </Panel>
          </div>
        </main>

        <Footer author="Afaq Ahmad" />
      </div>
    </div>
  );
}