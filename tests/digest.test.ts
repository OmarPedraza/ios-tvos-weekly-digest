import {
  afterEach,
  beforeEach,
  expect,
  it,
  vi
} from "vitest";

import { config } from "../src/config.js";
import { generateDigest } from "../src/digest.js";
import { sendEmail } from "../src/email/send.js";
import {
  getWeeklyDatabaseID,
  saveItem
} from "../src/services/notion/service.js";
import { summarize } from "../src/services/summarization/summary.js";
import { fetchGitHub } from "../src/sources/github.js";
import { fetchReddit } from "../src/sources/reddit.js";
import { fetchRSS } from "../src/sources/rss.js";
import { sourceItem } from "./fixtures.js";

vi.mock("../src/email/send.js", () => ({ sendEmail: vi.fn() }));
vi.mock("../src/services/notion/service.js", () => ({
  getWeeklyDatabaseID: vi.fn(),
  saveItem: vi.fn()
}));
vi.mock("../src/services/summarization/summary.js", () => ({ summarize: vi.fn() }));
vi.mock("../src/sources/github.js", () => ({ fetchGitHub: vi.fn() }));
vi.mock("../src/sources/reddit.js", () => ({ fetchReddit: vi.fn() }));
vi.mock("../src/sources/rss.js", () => ({ fetchRSS: vi.fn() }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2025-01-06T12:00:00Z"));
  config.dryRun = false;
  vi.mocked(fetchReddit).mockResolvedValue([]);
  vi.mocked(fetchRSS).mockResolvedValue([]);
  vi.mocked(fetchGitHub).mockResolvedValue([]);
  vi.mocked(summarize).mockResolvedValue("summary");
  vi.mocked(getWeeklyDatabaseID).mockResolvedValue("database");
});

afterEach(() => vi.useRealTimers());

it.each(["2025-01-06T00:00:00Z", "2025-01-12T23:59:59.999Z"])(
  "selects the previous UTC week across New Year when run at %s",
  async (now) => {
    vi.setSystemTime(new Date(now));
    vi.mocked(fetchRSS).mockResolvedValue([
      sourceItem({ title: "Before", date: new Date("2024-12-29T23:59:59.999Z") }),
      sourceItem({ title: "Monday", date: new Date("2024-12-30T00:00:00.000Z") }),
      sourceItem({ title: "Sunday", date: new Date("2025-01-05T23:59:59.999Z") }),
      sourceItem({ title: "After", date: new Date("2025-01-06T00:00:00.000Z") })
    ]);

    await generateDigest();

    expect(getWeeklyDatabaseID).toHaveBeenCalledExactlyOnceWith(new Date("2024-12-30T00:00:00Z"));
    expect(vi.mocked(saveItem).mock.calls.map(([item, id]) => [item.title, id])).toEqual([
      ["Sunday", "database"], ["Monday", "database"]
    ]);
    expect(vi.mocked(sendEmail).mock.calls[0][0].map(item => item.title)).toEqual(["Sunday", "Monday"]);
  }
);

it("enriches and delivers surviving sources after another source rejects", async () => {
  vi.mocked(fetchReddit).mockRejectedValue(new Error("collector offline"));
  vi.mocked(fetchRSS).mockResolvedValue([sourceItem({ title: "Article", source: "RSS" })]);
  vi.mocked(fetchGitHub).mockResolvedValue([sourceItem({
    title: "Tuist release",
    source: "GitHub",
    excerpt: "Swift tooling"
  })]);

  await generateDigest();

  expect(summarize).toHaveBeenCalledWith("Swift tooling");
  expect(sendEmail).toHaveBeenCalledExactlyOnceWith([
    expect.objectContaining({ title: "Tuist release", section: "🛠 Tooling", tags: ["Swift", "Tuist"], summary: "summary" }),
    expect.objectContaining({ title: "Article" })
  ], "database");
  expect(sendEmail).toHaveBeenCalledAfter(vi.mocked(saveItem));
});

it("still sends email if Notion is disabled", async () => {
  vi.mocked(getWeeklyDatabaseID).mockResolvedValue(undefined);
  vi.mocked(fetchRSS).mockResolvedValue([sourceItem()]);
  await generateDigest();
  expect(sendEmail).toHaveBeenCalledExactlyOnceWith([expect.objectContaining({ summary: "summary" })], undefined);
});

it("enriches without invoking delivery in dry-run mode", async () => {
  config.dryRun = true;
  vi.mocked(fetchRSS).mockResolvedValue([sourceItem({ excerpt: "preview" })]);
  await generateDigest();
  expect(summarize).toHaveBeenCalledExactlyOnceWith("preview");
  expect(getWeeklyDatabaseID).not.toHaveBeenCalled();
  expect(saveItem).not.toHaveBeenCalled();
  expect(sendEmail).not.toHaveBeenCalled();
});

it("caps inputs before scoring and runs at most three enrichments concurrently", async () => {
  const inputs = Array.from({ length: 105 }, (_, index) => sourceItem({
    title: index < 100 ? `Article ${index}` : `Tuist release ${index}`,
    excerpt: String(index)
  }));
  vi.mocked(fetchRSS).mockResolvedValue(inputs);
  let active = 0;
  let peak = 0;
  vi.mocked(summarize).mockImplementation(async () => {
    active++;
    peak = Math.max(peak, active);
    await new Promise<void>(resolve => setImmediate(resolve));
    active--;
    return "summary";
  });

  await generateDigest();

  expect(peak).toBe(3);
  expect(vi.mocked(summarize).mock.calls.flat()).toEqual(inputs.slice(0, 100).map(item => item.excerpt));
  expect(vi.mocked(sendEmail).mock.calls[0][0]).toHaveLength(100);
});
