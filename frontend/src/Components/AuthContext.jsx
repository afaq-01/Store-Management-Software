import React, { createContext, useContext, useEffect, useState } from "react";


import {
    getMe,
    getToken,
    login as apiLogin,
    logout as apiLogout,
    setToken
} from "../Data/itemsApi";

import Login from "../Pages/LoginPage";

const AuthContext = createContext(null);

// Any component can ask who is logged in:  const { user, logout } = useAuth();
export const useAuth = () => useContext(AuthContext);

// Wraps the whole app. Until someone has logged in, only the login page is shown, so no other page
// can be opened (even by typing its address).
export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [checking, setChecking] = useState(() => Boolean(getToken())); // a saved login must be checked first

    // The page was opened with a saved login: ask the server if it is still valid
    useEffect(() => {
        if (!getToken()) return;
        getMe()
            .then(setUser)
            .catch(() => { }) // an expired login is cleared by the api helper; a network problem just shows the login page
            .finally(() => setChecking(false));
    }, []);

    // The server said "not logged in" for some request (login expired, or removed): back to the login page
    useEffect(() => {
        const onLoggedOut = () => setUser(null);
        window.addEventListener("hashmart:logout", onLoggedOut);
        return () => window.removeEventListener("hashmart:logout", onLoggedOut);
    }, []);

    const login = async (username, password) => {
        const { token, user: who } = await apiLogin(username, password);
        setToken(token);
        setUser(who);
    };

    const logout = async () => {
        try { await apiLogout(); } catch { /* the login is forgotten here either way */ }
        setToken(null);
        setUser(null);
    };

    if (checking) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-[#0a0f1f] text-sm text-slate-400">Loading...</div>
        );
    }
    if (!user) return <Login onLogin={login} />;

    return <AuthContext.Provider value={{ user, logout }}>{children}</AuthContext.Provider>;
}