import React, { useState } from "react";
import { Search, X } from "lucide-react";

export default function Header({
  title,
  subtitle = "Here's what's happening in your store today.",
  searchValue,                       // pass a value + onSearch to control the search from the page
  onSearch = () => { },               // called on every keystroke with the new text
  onSearchSubmit = () => { },         // called when Enter is pressed (barcode scanners send Enter)
  placeholder = "Search items by name or barcode..."
}) {
  const controlled = searchValue !== undefined;
  const [inner, setInner] = useState("");
  const value = controlled ? searchValue : inner;

  const change = (v) => {
    if (!controlled) setInner(v);
    onSearch(v);
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter") onSearchSubmit(value.trim());
    if (e.key === "Escape") change("");
  };

  return (
    <header className="flex min-h-[92px] shrink-0 flex-wrap items-center justify-between gap-4 border-b border-white/5 px-6 py-5">
      <div>
        <h1 className="text-3xl font-bold leading-tight text-white">{title ?? "Welcome back!"}</h1>
        <p className="mt-0.5 text-sm text-slate-400">{subtitle}</p>
      </div>

      <div className="flex items-center gap-4">
        <label className="flex w-80 max-w-full items-center gap-3 rounded-xl border border-white/10 bg-slate-900/70 px-4 py-3 focus-within:border-sky-500/60">
          <Search className="h-5 w-5 shrink-0 text-slate-400" />
          <input
            value={value}
            onChange={(e) => change(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            className="w-full bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />
          {value && (
            <button type="button" onClick={() => change("")} aria-label="Clear search" className="text-slate-400 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          )}
        </label>
      </div>
    </header>
  );
}