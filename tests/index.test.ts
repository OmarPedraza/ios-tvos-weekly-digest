import {
  beforeEach,
  expect,
  it,
  vi
} from "vitest";

import { generateDigest } from "../src/digest.js";
import { logger } from "../src/utils/logger.js";

vi.mock("../src/digest.js", () => ({ generateDigest: vi.fn() }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});

it("starts one digest run", async () => {
  vi.mocked(generateDigest).mockResolvedValue(undefined);
  await import("../src/index.js");
  expect(generateDigest).toHaveBeenCalledTimes(1);
  expect(logger.error).not.toHaveBeenCalled();
});

it("logs a terminal failure and exits with status 1", async () => {
  const exit = vi.spyOn(process, "exit").mockImplementation(() => undefined as never);
  vi.mocked(generateDigest).mockRejectedValueOnce(new Error("delivery failed"));

  await import("../src/index.js");

  expect(logger.error).toHaveBeenCalledExactlyOnceWith("Digest run failed", { error: "delivery failed" });
  expect(exit).toHaveBeenCalledExactlyOnceWith(1);
});
