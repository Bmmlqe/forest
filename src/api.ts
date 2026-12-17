export async function api<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(
    "/api/" + url,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  if (!res.ok) throw Error(String(res.status));
  return res.json() as Promise<T>;
}
export function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}
export function load(key: string) {
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}
