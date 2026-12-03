import {
  fetchWithTimeout,
  readToken,
  saveToken,
  clearSession,
} from "./browserSession";
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
test("blocked browser storage leaves the public site usable without a false signed-in session", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw Error("blocked");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw Error("blocked");
  });
  vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
    throw Error("blocked");
  });
  expect(readToken()).toBeNull();
  expect(saveToken("test")).toBe(false);
  expect(() => clearSession()).not.toThrow();
});
test("fetch timeout works without AbortSignal static helpers and aborts the underlying request", async () => {
  vi.useFakeTimers();
  vi.spyOn(AbortSignal, "timeout").mockImplementation(() => {
    throw Error("unsupported");
  });
  const aborted = vi.fn();
  vi.stubGlobal(
    "fetch",
    vi.fn(
      (_url, { signal }) =>
        new Promise((resolve) =>
          signal.addEventListener("abort", () => {
            aborted();
            resolve({ ok: false });
          }),
        ),
    ),
  );
  const pending = fetchWithTimeout("/test", {}, 50);
  await vi.advanceTimersByTimeAsync(50);
  await pending;
  expect(aborted).toHaveBeenCalledTimes(1);
});
test("caller cancellation is forwarded and a completed fetch clears its timer", async () => {
  const c = new AbortController();
  let signal;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_u, o) => {
      signal = o.signal;
      return { ok: true };
    }),
  );
  await fetchWithTimeout("/test", { signal: c.signal });
  c.abort();
  expect(signal.aborted).toBe(false);
  c.abort();
  await fetchWithTimeout("/test", { signal: c.signal });
  expect(signal.aborted).toBe(true);
});
