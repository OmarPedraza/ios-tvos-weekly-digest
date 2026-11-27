import {
  afterEach,
  beforeEach,
  expect,
  it,
  vi
} from "vitest";

import { fetchWithTimeout } from "../src/utils/fetchWithTimeout.js";

const url = "https://example.test/feed";
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("delegates request options and clears the timer on success", async () => {
  const response = new Response("ok");
  const fetch = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetch);

  await expect(fetchWithTimeout(url, { method: "POST" }, 1000)).resolves.toBe(response);
  expect(fetch).toHaveBeenCalledWith(url, { method: "POST", signal: expect.any(AbortSignal) });
  expect(vi.getTimerCount()).toBe(0);
});

it("aborts an outstanding request at the deadline", async () => {
  vi.stubGlobal("fetch", vi.fn((_url, { signal }: { signal: AbortSignal }) =>
    new Promise<Response>((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    })
  ));

  const assertion = expect(fetchWithTimeout(url, {}, 1000)).rejects.toMatchObject({ name: "AbortError" });
  await vi.advanceTimersByTimeAsync(1000);
  await assertion;
  expect(vi.getTimerCount()).toBe(0);
});

it("clears the timer when fetch rejects", async () => {
  const error = new Error("offline");
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(error));
  await expect(fetchWithTimeout(url)).rejects.toBe(error);
  expect(vi.getTimerCount()).toBe(0);
});
