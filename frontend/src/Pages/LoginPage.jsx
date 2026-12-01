import React, { useState } from "react";
import { Eye, EyeOff, Lock, LogIn, ShoppingCart, User } from "lucide-react";

const inputCls =
  "w-full rounded-xl border border-white/10 bg-slate-950/60 py-3 pl-11 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-sky-500/60 focus:outline-none focus:ring-1 focus:ring-sky-500/40";

// The server explains a refused login in { detail: "..." }
const messageOf = (err) => {
  const d = err.fieldErrors?.detail;
  return d ? [].concat(d).join(" ") : err.message;
};

export default function Login({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    if (!username.trim() || !password) {
      setError("Enter your username and password.");
      return;
    }
    setBusy(true);
    try {
      await onLogin(username.trim(), password); // on success this page is replaced by the app
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#0b1020] via-[#0a0f1f] to-[#0c1226] px-4 font-sans text-slate-200">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border border-white/10 bg-slate-900/70 p-7 shadow-2xl backdrop-blur">
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-b from-sky-400 to-blue-600 ring-2 ring-white/10">
            <ShoppingCart className="h-7 w-7 text-white" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-white">Hash-Mart</h1>
          <p className="mt-1 text-sm text-slate-400">Log in to continue</p>
        </div>

        {error && (
          <div role="alert" className="mb-4 rounded-lg border border-red-500/50 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {error}
          </div>
        )}

        <label className="block text-xs text-slate-400">
          Username
          <div className="relative mt-1">
            <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              autoFocus
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Your username"
              className={inputCls}
            />
          </div>
        </label>

        <label className="mt-4 block text-xs text-slate-400">
          Password
          <div className="relative mt-1">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type={show ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Your password"
              className={`${inputCls} pr-11`}
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              aria-label={show ? "Hide password" : "Show password"}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </label>

        <button
          type="submit"
          disabled={busy}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-white transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <LogIn className="h-4 w-4" /> {busy ? "Logging in..." : "Log in"}
        </button>
      </form>
    </div>
  );
}