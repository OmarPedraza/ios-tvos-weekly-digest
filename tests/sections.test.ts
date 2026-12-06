import {
  expect,
  it
} from "vitest";

import { sectionForItem } from "../src/utils/sections.js";
import { sourceItem } from "./fixtures.js";

it.each([
  { tags: ["Fastlane", "CI"], title: "iOS", source: "GitHub", section: "🛠 Tooling" },
  { tags: ["GitHub Actions"], title: "iOS", source: "GitHub", section: "🧪 CI" },
  { tags: [], title: "tvOS", source: "GitHub", section: "🍎 Apple" },
  { tags: [], title: "Project", source: "GitHub", section: "📦 OSS" },
  { tags: [], title: "Project", source: "Reddit", section: "💬 Community" }
])("selects $section for $title with $tags", ({ section, tags, ...item }) => {
  expect(sectionForItem({ ...sourceItem(item), tags })).toBe(section);
});
