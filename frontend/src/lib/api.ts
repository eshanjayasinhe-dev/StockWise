export type User = { id: string; name: string; email: string; role: "owner" | "manager" | "employee" };
export type Product = {
  id: string; name: string; sku: string; category: string; price_lkr: number;
  quantity: number; minimum_quantity: number; created_at: string;
};
export type Sale = {
  id: string; product_id: string; product_name: string; quantity: number;
  unit_price_lkr: number; total_lkr: number; sold_at: string;
};
export type Dashboard = {
  total_products: number; total_units: number; low_stock_products: number; out_of_stock_products: number; inventory_value_lkr: number;
  sales_daily: { date: string; total_lkr: number }[];
  sales_visible: boolean; sales_count_month: number | null; sales_total_lkr_month: number | null; recent_sales: Sale[];
};

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

// Production requests use the same-origin /api rewrite so browsers retain the
// HttpOnly session cookie. Development can still target a local or custom API.
export const apiBase = process.env.NODE_ENV === "production"
  ? ""
  : process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await fetch(`${apiBase}${path}`, { ...init, headers, credentials: "include", cache: "no-store" })
    .catch(() => { throw new ApiError("Can’t reach the server. Check your connection and try again.", 0); });
  if (response.status === 204) return undefined as T;
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = Array.isArray(payload.detail) ? payload.detail.map((item: { loc?: string[]; msg: string }) => `${item.loc?.at(-1) ?? "Field"}: ${item.msg}`).join(". ") : payload.detail;
    throw new ApiError(typeof detail === "string" ? detail : "The request could not be completed.", response.status);
  }
  return payload as T;
}

export const getMe = () => api<User>("/api/auth/me");
export const login = (email: string, password: string) => api<User>("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
export const register = (name: string, email: string, password: string) => api<User>("/api/auth/register", { method: "POST", body: JSON.stringify({ name, email, password }) });
export const logout = () => api<void>("/api/auth/logout", { method: "POST" });


/** Local time formatted for date and datetime-local inputs. */
export const toLocalInput = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
