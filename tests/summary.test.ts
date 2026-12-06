import {
  beforeEach,
  expect,
  it,
  vi
} from "vitest";

import { config } from "../src/config.js";
import { summarize } from "../src/services/summarization/summary.js";

const longest = "Swift developers can validate their tooling changes against a representative project before upgrading the rest of their workspace";
const second = "A repeatable build makes it easier to investigate failures and share results with teammates";
const text = `Short intro. ${longest}.   ${second}. Subscribe to our newsletter.`;
const fallback = `${longest}. ${second}`;

beforeEach(() => {
  config.hfAPIKey = "";
});

it.each([undefined, "", "Short excerpt."])("returns short input unchanged (%s)", async (input) => {
  config.hfAPIKey = "test-key";
  await expect(summarize(input)).resolves.toBe(input ?? "");
  expect(fetch).not.toHaveBeenCalled();
});

it("cleans boilerplate and keeps the two densest sentences without credentials", async () => {
  expect((await summarize(text)).replace(/\.+$/, "")).toBe(fallback);
  expect(fetch).not.toHaveBeenCalled();
});

it("summarizes bounded chunks and then consolidates their summaries", async () => {
  config.hfAPIKey = "test-key";
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json([{ summary_text: "First partial." }]))
    .mockResolvedValueOnce(Response.json({ summary_text: "Second partial." }))
    .mockResolvedValueOnce(Response.json([{ summary_text: "Final summary." }]));
  vi.stubGlobal("fetch", request);

  await expect(summarize("x".repeat(1201))).resolves.toBe("Final summary.");
  expect(request.mock.calls.map(([, options]) => JSON.parse(options.body).inputs)).toEqual([
    "x".repeat(1200), "x", "First partial. Second partial."
  ]);
  expect(request).toHaveBeenCalledWith(
    "https://router.huggingface.co/hf-inference/models/sshleifer/distilbart-cnn-12-6",
    expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({ Authorization: "Bearer test-key" })
    })
  );
});

it.each([
  ["an HTTP error", () => new Response("Forbidden", { status: 403 })],
  ["invalid JSON", () => new Response("invalid JSON")],
  ["a provider error", () => Response.json({ error: { message: "Unavailable" } })],
  ["a missing summary", () => Response.json([])]
] as const)("falls back when Hugging Face returns %s", async (_failure, response) => {
  config.hfAPIKey = "test-key";
  const request = vi.fn(async () => response());
  vi.stubGlobal("fetch", request);

  expect((await summarize(text)).replace(/\.+$/, "")).toBe(fallback);
  expect(request).toHaveBeenCalledTimes(2);
});
