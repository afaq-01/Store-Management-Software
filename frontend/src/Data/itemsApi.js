// Talks to the Django backend.
// The address defaults to the local dev server. To change it, create frontend/.env with:
//   VITE_API_URL=http://127.0.0.1:8000/api
const API = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000/api";

// fieldErrors looks like { barcode: ["Another item already uses this barcode."] }
export class ApiError extends Error {
  constructor(message, fieldErrors = {}) {
    super(message);
    this.fieldErrors = fieldErrors;
  }
}

// Authentication token management
export const setToken = (token) => {
  if (token) {
    localStorage.setItem("hashmartToken", token);
  } else {
    localStorage.removeItem("hashmartToken");
  }
};

export const getToken = () => {
  return localStorage.getItem("hashmartToken");
};


async function request(path, options = {}) {
  let res;

  const { absolute = false, headers = {}, ...fetchOptions } = options;

  const token = getToken();

  const requestHeaders = {
    "Content-Type": "application/json",
    ...headers,
  };

  // Automatically attach authentication token
  if (token) {
    requestHeaders.Authorization = `Token ${token}`;
  }

  try {
    const url = absolute ? path : `${API}${path}`;

    res = await fetch(url, {
      ...fetchOptions,
      headers: requestHeaders,
    });
  } catch {
    throw new ApiError("Can't reach the server. Is the backend running?");
  }

  const data = res.status === 204
    ? null
    : await res.json().catch(() => ({}));

  if (res.ok) return data;

  // Token expired or authentication rejected
  if (res.status === 401) {
    setToken(null);
    window.dispatchEvent(new Event("hashmart:logout"));
    throw new ApiError("Your session has expired. Please log in again.");
  }

  if (res.status === 400) {
    throw new ApiError(
      data.detail || "Please fix the highlighted fields.",
      data
    );
  }

  if (res.status === 404) {
    throw new ApiError("The requested resource was not found.");
  }

  throw new ApiError(
    `Server error (${res.status}). Please try again.`
  );
}


export const listItems = () => request("/items/");
export const createItem = (item) => request("/items/", { method: "POST", body: JSON.stringify(item) });
export const updateItem = (id, item) => request(`/items/${id}/`, { method: "PATCH", body: JSON.stringify(item) });
export const deleteItem = (id) => request(`/items/${id}/`, { method: "DELETE" });

// ---- Selling (Dashboard) ----

// Finds the item a barcode scanner just read. Returns the item, or null if there is none.
export const findItemByBarcode = async (code) => {
  const found = await request(`/items/?barcode=${encodeURIComponent(code)}`);
  return found[0] ?? null;
};

// Reads all saved sales (newest first). Works with or without DRF pagination.
export const listSales = async () => {
  let data = await request("/sales/");          // use the same helper/URL style as listPurchases
  if (Array.isArray(data)) return data;

  const all = [...data.results];
  while (data.next) {                            // follow "next" links if pagination is switched on
    data = await request(data.next, { absolute: true }); // adjust to how your helper takes a full URL
    all.push(...data.results);
  }
  return all;
};

// lines: [{ item: <item id>, qty: <number> }]. The server takes the stock out and returns the sale.
export const createSale = (lines) => request("/sales/", { method: "POST", body: JSON.stringify({ lines }) });
// Puts one sold line back into stock (removes it from the sale)
export const returnSaleLine = (saleId, lineId) => request(`/sales/${saleId}/lines/${lineId}/return/`, { method: "POST" });

// ---- Purchase invoices (the Add Item page) ----

// The server saves the invoice, adds the stock, and creates any product that is new.
export const createPurchase = (invoice) => request("/purchases/", { method: "POST", body: JSON.stringify(invoice) });
export const listPurchases = () => request("/purchases/");
export const listSuppliers = () => request("/purchases/suppliers/");
export const deletePurchase = (id) => request(`/purchases/${id}/`, { method: "DELETE" });

export const listDebts = () => request("/debts/");
export const createDebt = (debt) => request("/debts/", { method: "POST", body: JSON.stringify(debt) });
export const updateDebt = (id, debt) => request(`/debts/${id}/`, { method: "PATCH", body: JSON.stringify(debt) });
export const addDebtPayment = (id, payment) => request(`/debts/${id}/payments/`, { method: "POST", body: JSON.stringify(payment) });
export const deleteDebt = (id) => request(`/debts/${id}/`, { method: "DELETE" });

// Every item with this barcode (the same product from different suppliers), best one to sell first
export const findItemsByBarcode = (code) => request(`/items/?barcode=${encodeURIComponent(code)}`);

export const changePassword = (old_password, new_password) =>
  request("/auth/change-password/", {
    method: "POST",
    body: JSON.stringify({ old_password, new_password }),
  });





// ---- Authentication ----

// Login
export const login = (username, password) =>
  request("/auth/login/", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });

// Get currently logged-in user
export const getMe = () =>
  request("/auth/me/");

// Logout
export const logout = () =>
  request("/auth/logout/", {
    method: "POST",
  });
