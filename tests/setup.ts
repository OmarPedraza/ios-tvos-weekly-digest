import {
  beforeEach,
  vi
} from "vitest";

vi.mock("dotenv/config", () => ({}));
vi.mock("../src/utils/logger.js", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
}));

vi.stubEnv("DRY_RUN", "true");
for (const key of ["EMAIL_USER", "EMAIL_PASS", "TARGET_EMAIL", "HF_API_KEY", "NOTION_API_KEY", "NOTION_PARENT_PAGE_ID"]) {
  vi.stubEnv(key, "");
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(() => {
    throw new Error("Mock HTTP before making requests");
  }));
});
