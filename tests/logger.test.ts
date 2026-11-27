import {
  expect,
  it,
  vi
} from "vitest";

const { logger } = await vi.importActual<typeof import("../src/utils/logger.js")>("../src/utils/logger.js");

it.each([["info", "log"], ["warn", "warn"], ["error", "error"]] as const)(
  "writes structured %s events at the corresponding console level",
  (level, method) => {
    const output = vi.spyOn(console, method).mockImplementation(() => {});
    logger[level]("digest event", { count: 2 });
    expect(output).toHaveBeenCalledExactlyOnceWith(JSON.stringify({ level, message: "digest event", count: 2 }));
  }
);
