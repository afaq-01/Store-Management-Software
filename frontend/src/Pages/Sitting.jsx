import React, { useState } from "react";
import { KeyRound, Lock } from "lucide-react";

import Sidebar from "../Components/Sidebar";
import Header from "../Components/Header";
import { changePassword, setToken } from "../Data/itemsApi";

const inputCls =
  "w-full rounded-xl border border-white/10 bg-slate-950/60 py-3 pl-11 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-sky-500/60 focus:outline-none focus:ring-1 focus:ring-sky-500/40";

export function Sitting() {
  const [oldPw, setOldPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState(null); // { ok: boolean, text: string }
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (newPw !== confirm) return setMsg({ ok: false, text: "The new passwords don't match." });
    setBusy(true);
    try {
      const { token } = await changePassword(oldPw, newPw);
      setToken(token); // keep this browser logged in with the new token
      setOldPw(""); setNewPw(""); setConfirm("");
      setMsg({ ok: true, text: "Password changed." });
    } catch (err) {
      setMsg({ ok: false, text: err.fieldErrors?.detail || err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-[#0b1020] via-[#0a0f1f] to-[#0c1226] font-sans text-slate-200 lg:h-screen lg:overflow-hidden">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col lg:h-full">
        <Header title="Settings" subtitle="Manage your account." />

        {/* Centers the form both ways in the space under the header */}
        <main className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-6 py-8">
          <form
            onSubmit={submit}
            className="w-full max-w-md rounded-2xl border border-white/10 bg-slate-900/70 p-7 shadow-2xl shadow-blue-950/50 backdrop-blur"
          >
            <div className="mb-6 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-b from-sky-400 to-blue-600 ring-2 ring-white/10">
                <KeyRound className="h-7 w-7 text-white" />
              </div>
              <h2 className="mt-4 text-2xl font-bold text-white">Change Password</h2>
              <p className="mt-1 text-sm text-slate-400">Enter your current password, then choose a new one.</p>
            </div>

            {msg && (
              <div
                role="alert"
                className={`mb-4 rounded-lg border px-3 py-2 text-sm ${
                  msg.ok
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                    : "border-red-500/50 bg-red-500/10 text-red-300"
                }`}
              >
                {msg.text}
              </div>
            )}

            <div className="space-y-4">
              {[
                ["Current password", oldPw, setOldPw, "current-password"],
                ["New password", newPw, setNewPw, "new-password"],
                ["Confirm new password", confirm, setConfirm, "new-password"],
              ].map(([label, value, setter, auto]) => (
                <label key={label} className="block text-xs text-slate-400">
                  {label}
                  <div className="relative mt-1">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      type="password"
                      autoComplete={auto}
                      value={value}
                      onChange={(e) => setter(e.target.value)}
                      placeholder={label}
                      className={inputCls}
                    />
                  </div>
                </label>
              ))}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="mt-6 w-full rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-white transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? "Saving..." : "Change password"}
            </button>
          </form>
        </main>
      </div>
    </div>
  );
}

export default Sitting;