import { getBackendBaseUrl } from "./backendBase.mjs";

export async function proxyToBackend(
  path: string,
  init?: RequestInit
): Promise<Response> {
  const base = getBackendBaseUrl();
  const url = `${base}${path}`;
  return fetch(url, {
    cache: "no-store",
    ...init,
  });
}
