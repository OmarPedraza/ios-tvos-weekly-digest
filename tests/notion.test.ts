import {
  beforeEach,
  expect,
  it,
  vi
} from "vitest";

import { digestItem } from "./fixtures.js";

const notion = vi.hoisted(() => ({
  construct: vi.fn(),
  search: vi.fn(),
  databases: { create: vi.fn(), retrieve: vi.fn() },
  dataSources: { query: vi.fn() },
  pages: { create: vi.fn() }
}));

vi.mock("@notionhq/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@notionhq/client")>()),
  Client: class {
    search = notion.search;
    databases = notion.databases;
    dataSources = notion.dataSources;
    pages = notion.pages;
    constructor(options: unknown) {
      notion.construct(options);
    }
  }
}));

const date = new Date(2024, 11, 30, 12);
const item = digestItem({ tags: ["Swift"] });

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
});

async function service(apiKey = "test-key", parentPageID = "parent-page") {
  // The service initializes its client at import time.
  const { config: freshConfig } = await import("../src/config.js");
  freshConfig.notion = { apiKey, parentPageID };
  return import("../src/services/notion/service.js");
}

it.each([["", "parent-page"], ["test-key", ""]])("skips SDK calls with incomplete credentials", async (key, parent) => {
  const { getWeeklyDatabaseID, saveItem } = await service(key, parent);
  await expect(getWeeklyDatabaseID(date)).resolves.toBeUndefined();
  await saveItem(item, "database");
  expect(notion.construct).not.toHaveBeenCalled();
  expect(notion.search).not.toHaveBeenCalled();
  expect(notion.pages.create).not.toHaveBeenCalled();
});

it("reuses an exact weekly database title across search pages", async () => {
  const { getWeeklyDatabaseID } = await service();
  notion.search.mockImplementation(async ({ query, start_cursor }) => {
    if (!start_cursor) {
      return {
        results: [{ object: "data_source", title: [{ plain_text: `${query} archive` }], parent: { type: "database_id", database_id: "archive" } }],
        has_more: true, next_cursor: "next"
      };
    }
    return {
      results: [{ object: "data_source", title: [{ plain_text: query }], parent: { type: "database_id", database_id: "existing" } }],
      has_more: false
    };
  });

  await expect(getWeeklyDatabaseID(date)).resolves.toBe("existing");
  expect(notion.construct).toHaveBeenCalledExactlyOnceWith({ auth: "test-key" });
  expect(notion.search).toHaveBeenCalledTimes(2);
  expect(notion.search).toHaveBeenNthCalledWith(2, expect.objectContaining({
    query: expect.stringMatching(/^2025 - Week 1 - /),
    start_cursor: "next"
  }));
  expect(notion.databases.create).not.toHaveBeenCalled();
});

it("creates the weekly database with the documented properties when absent", async () => {
  const { getWeeklyDatabaseID } = await service();
  notion.search.mockResolvedValue({ results: [], has_more: false });
  notion.databases.create.mockResolvedValue({ id: "new-database" });

  await expect(getWeeklyDatabaseID(date)).resolves.toBe("new-database");
  expect(notion.databases.create).toHaveBeenCalledExactlyOnceWith({
    parent: { type: "page_id", page_id: "parent-page" },
    title: [{ type: "text", text: { content: expect.stringMatching(/^2025 - Week 1 - /) } }],
    initial_data_source: {
      properties: {
        Title: { title: {} }, Date: { date: {} }, Score: { number: {} },
        Section: { select: { options: [] } }, Source: { select: { options: [] } },
        Summary: { rich_text: {} }, Tags: { multi_select: { options: [] } }, URL: { url: {} }
      }
    }
  });
});

it("uses exact URL equality and skips duplicates found on later pages", async () => {
  const { saveItem } = await service();
  notion.databases.retrieve.mockResolvedValue({ object: "database", data_sources: [{ id: "source" }] });
  notion.dataSources.query
    .mockResolvedValueOnce({ results: [], has_more: true, next_cursor: "next" })
    .mockResolvedValueOnce({ results: [{ id: "page" }], has_more: false });

  await saveItem(item, "database");

  expect(notion.databases.retrieve).toHaveBeenCalledExactlyOnceWith({ database_id: "database" });
  expect(notion.dataSources.query).toHaveBeenNthCalledWith(2, {
    data_source_id: "source", filter: { property: "URL", url: { equals: item.url } },
    page_size: 100, start_cursor: "next"
  });
  expect(notion.pages.create).not.toHaveBeenCalled();
});

it("persists a new item with a trimmed summary limited to 2,000 characters", async () => {
  const { saveItem } = await service();
  notion.databases.retrieve.mockResolvedValue({ object: "database", data_sources: [{ id: "source" }] });
  notion.dataSources.query.mockResolvedValue({ results: [], has_more: false });
  notion.pages.create.mockResolvedValue({ id: "new-page" });

  await saveItem({ ...item, summary: `  ${"x".repeat(2100)}  ` }, "database");

  expect(notion.pages.create).toHaveBeenCalledExactlyOnceWith({
    parent: { database_id: "database" },
    properties: {
      Title: { title: [{ text: { content: item.title } }] },
      Date: { date: { start: item.date.toISOString() } },
      Score: { number: 0 },
      Section: { select: { name: item.section } },
      Source: { select: { name: item.source } },
      Summary: { rich_text: [{ text: { content: "x".repeat(2000) } }] },
      Tags: { multi_select: [{ name: "Swift" }] },
      URL: { url: item.url }
    }
  });
});
