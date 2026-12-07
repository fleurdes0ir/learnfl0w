export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";

export function isMockModeEnabled(): boolean {
  return process.env.NEXT_PUBLIC_USE_MOCKS === "true";
}

export const USE_MOCKS = isMockModeEnabled();

export function apiUrl(path: string): string {
  const base = API_BASE_URL.replace(/\/+$/, "");
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `${base}${suffix}`;
}
