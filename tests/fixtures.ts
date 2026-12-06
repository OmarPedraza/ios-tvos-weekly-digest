import type {
  DigestItem,
  SourceItem
} from "../src/types.js";

export function sourceItem(overrides: Partial<SourceItem> = {}): SourceItem {
  return {
    title: "A new project",
    url: "https://example.test/project",
    date: new Date("2025-01-02T12:00:00Z"),
    source: "Reddit",
    ...overrides
  };
}

export function digestItem(overrides: Partial<DigestItem> = {}): DigestItem {
  return {
    ...sourceItem(),
    section: "💬 Community",
    score: 0,
    tags: [],
    ...overrides
  };
}
