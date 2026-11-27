import {
  expect,
  it
} from "vitest";

import { scoreItem } from "../src/utils/scoring.js";
import { sourceItem } from "./fixtures.js";

it.each([["GitHub", 3], ["RSS", 1], ["Reddit", 0]])("weights %s by %i", (source, weight) => {
  expect(scoreItem(sourceItem({ source }))).toBe(weight);
});

it("adds source, release, tooling, pipeline and platform weights", () => {
  expect(scoreItem(sourceItem({
    source: "GitHub",
    title: "TUIST release for tvOS",
    excerpt: "XcodeGen and Fastlane pipeline"
  }))).toBe(23);
});
