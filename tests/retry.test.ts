import {
  afterEach,
  expect,
  it,
  vi
} from "vitest";

import {
  createHTTPRetryError,
  getErrorMessage,
  RetryError,
  withRetry
} from "../src/utils/retry.js";

afterEach(() => vi.useRealTimers());

it("backs off exponentially before recovering", async () => {
  vi.useFakeTimers();
  const operation = vi.fn()
    .mockRejectedValueOnce(new RetryError("rate limited", 429))
    .mockRejectedValueOnce({ status: 503 })
    .mockResolvedValueOnce("ok");

  const result = withRetry(operation, { delayMs: 50, factor: 3 });
  await vi.advanceTimersByTimeAsync(49);
  expect(operation).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(operation).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(149);
  expect(operation).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(1);
  await expect(result).resolves.toBe("ok");
});

it.each([400, 401, 403, 404])("fails immediately for HTTP %i", async (status) => {
  const error = new RetryError("client error", status);
  const operation = vi.fn().mockRejectedValue(error);
  await expect(withRetry(operation)).rejects.toBe(error);
  expect(operation).toHaveBeenCalledTimes(1);
});

it("propagates the last network failure after exhausting retries", async () => {
  vi.useFakeTimers();
  const error = new Error("connection failed");
  const operation = vi.fn().mockRejectedValue(error);
  const assertion = expect(withRetry(operation, { retries: 2 })).rejects.toBe(error);

  await vi.runAllTimersAsync();
  await assertion;
  expect(operation).toHaveBeenCalledTimes(3);
});

it("captures HTTP status and trimmed response detail", async () => {
  const error = await createHTTPRetryError("Feed", new Response(" denied ", {
    status: 403, statusText: "Forbidden"
  }));
  expect(error).toMatchObject({ status: 403, message: "Feed: HTTP 403 Forbidden body=denied" });
});

it("formats thrown values without failing on circular objects", () => {
  const circular: Record<string, unknown> = {};
  circular.self = circular;
  expect(getErrorMessage("error")).toBe("error");
  expect(getErrorMessage({ reason: "offline" })).toBe('{"reason":"offline"}');
  expect(getErrorMessage(circular)).toBe("Unknown error");
});
