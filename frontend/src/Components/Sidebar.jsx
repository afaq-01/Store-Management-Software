import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  ShoppingCart, LayoutDashboard, Boxes, TrendingUp, FileText, Settings, LogOut,
} from "lucide-react";

import { useAuth } from "../Components/AuthContext";

// `to` must match the paths you define in <Routes> in App.jsx
const NAV = [
  { label: "Dashboard", icon: LayoutDashboard, to: "/" },
  { label: "Inventory", icon: Boxes, to: "/inventory" },
  { label: "Sales", icon: TrendingUp, to: "/sales" },
  { label: "Reports", icon: FileText, to: "/reports" },
  { label: "Settings", icon: Settings, to: "/setting" },
];

export default function Sidebar({ storeName = "Hash-Mart" }) {
  const { logout } = useAuth() ?? {};
  const navigate = useNavigate();

  const handleLogout = async () => {
    if (!window.confirm("Log out of Hash-Mart?")) return;
    try {
      await logout?.();
    } finally {
      navigate("/", { replace: true });
    }
  };

  return (
    <aside className="hidden h-full w-52 shrink-0 flex-col border-r border-white/5 bg-slate-950/80 p-3 lg:flex">
      <div className="flex items-center gap-3 px-2 py-3">
        <ShoppingCart className="h-9 w-9 text-sky-400" strokeWidth={1.8} />
        <span className="text-lg font-semibold text-white">{storeName}</span>
      </div>

      <nav className="mt-2 flex flex-col gap-1">
        {NAV.map(({ label, icon: Icon, to }) => (
          <NavLink
            key={label}
            to={to}
            end={to === "/"}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-4 py-2.5 text-left text-sm font-medium transition ${
                isActive
                  ? "bg-blue-600 text-white shadow-lg shadow-blue-600/30"
                  : "text-slate-300 hover:bg-white/5"
              }`
            }
          >
            <Icon className="h-5 w-5" /> {label}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto space-y-2">
        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-xl bg-red-500/80 px-4 py-2.5 text-sm text-slate-200 hover:bg-red-400"
        >
          <LogOut className="h-4 w-4" /> Logout
        </button>
      </div>
    </aside>
  );
}