import {
  expect,
  it
} from "vitest";

import { extractTags } from "../src/utils/tags.js";
import { sourceItem } from "./fixtures.js";

it("extracts unique, case-insensitive tags across both text fields", () => {
  expect(extractTags(sourceItem({
    title: "SWIFT with XcodeGen and Tuist",
    excerpt: "Swift, Fastlane and CI on GitHub Actions"
  }))).toEqual(["Swift", "Xcode", "XcodeGen", "Tuist", "Fastlane", "CI", "GitHub Actions"]);
});

it("handles missing text", () => {
  expect(extractTags(sourceItem({ title: undefined }))).toEqual([]);
});
