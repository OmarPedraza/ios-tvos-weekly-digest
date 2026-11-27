import {
  afterEach,
  beforeEach,
  expect,
  it,
  vi
} from "vitest";

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllEnvs());

it("loads a dry-run config without delivery credentials", async () => {
  vi.stubEnv("DRY_RUN", "true");
  vi.stubEnv("EMAIL_USER", "");
  vi.stubEnv("EMAIL_PASS", "");
  vi.stubEnv("TARGET_EMAIL", "");
  const { config } = await import("../src/config.js");
  expect(config.dryRun).toBe(true);
  expect(config.email).toEqual({ user: "", pass: "", target: "" });
});

it.each(["EMAIL_USER", "EMAIL_PASS", "TARGET_EMAIL"])("requires %s for a normal run", async (missing) => {
  vi.stubEnv("DRY_RUN", "false");
  for (const key of ["EMAIL_USER", "EMAIL_PASS", "TARGET_EMAIL"]) {
    vi.stubEnv(key, key === missing ? "" : "test-value");
  }
  await expect(import("../src/config.js")).rejects.toThrow(`Missing env var: ${missing}`);
});
