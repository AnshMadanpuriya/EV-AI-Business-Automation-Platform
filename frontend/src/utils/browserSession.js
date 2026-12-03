// Private browsing / disabled storage must not take down the public website.
export const readToken = () => {
  try {
    return localStorage.getItem("ev_token");
  } catch {
    return null;
  }
};
export function clearSession() {
  try {
    localStorage.removeItem("ev_token");
    localStorage.removeItem("ev_user");
  } catch {}
}
export function saveToken(token) {
  try {
    localStorage.setItem("ev_token", token);
    return true;
  } catch {
    return false;
  }
}
// Support browsers that implement AbortController but not AbortSignal.any/timeout.
export async function fetchWithTimeout(url, options = {}, timeout = 15000) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (options.signal?.aborted) abort();
  else options.signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, timeout);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", abort);
  }
}
