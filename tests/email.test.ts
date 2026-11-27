import nodemailer from "nodemailer";
import {
  beforeEach,
  expect,
  it,
  vi
} from "vitest";

import { config } from "../src/config.js";
import { sendEmail } from "../src/email/send.js";
import { renderHTMLDigest } from "../src/email/template.js";
import { digestItem } from "./fixtures.js";

const { sendMail } = vi.hoisted(() => ({ sendMail: vi.fn() }));
vi.mock("nodemailer", () => ({ default: { createTransport: vi.fn(() => ({ sendMail })) } }));

beforeEach(() => {
  vi.clearAllMocks();
  sendMail.mockResolvedValue({ messageId: "test-id", accepted: ["reader@example.test"], rejected: [] });
  config.email = { user: "digest@example.test", pass: "test-password", target: "reader@example.test" };
});

it("renders grouped items in score order with article details and a Notion link", () => {
  const html = renderHTMLDigest([
    digestItem({ title: "Lower score", score: 1 }),
    digestItem({ title: "Higher score", score: 5, summary: "Article summary", tags: ["Swift", "Xcode"] }),
    digestItem({ title: "Tool release", section: "🛠 Tooling" })
  ], "abc-def");

  expect(html).toContain("💬 Community</h2>");
  expect(html).toContain("🛠 Tooling</h2>");
  expect(html.indexOf("Higher score")).toBeLessThan(html.indexOf("Lower score"));
  expect(html).toContain('href="https://example.test/project"');
  expect(html).toContain("Article summary");
  expect(html).toContain("Swift · Xcode");
  expect(html).toContain('href="https://www.notion.so/abcdef"');
});

it("renders an empty digest without a Notion link", () => {
  const html = renderHTMLDigest([]);
  expect(html).toContain("Weekly Digest</h1>");
  expect(html).not.toContain("Open in Notion");
  expect(html).not.toContain("<h2");
});

it("sends matching HTML and score-ordered plain text through secure SMTP", async () => {
  await sendEmail([
    digestItem({ title: "First", score: 1 }),
    digestItem({ title: "Second", score: 2, url: "https://example.test/second" })
  ], "abc-def");

  expect(nodemailer.createTransport).toHaveBeenCalledExactlyOnceWith({
    host: "smtp.gmail.com", port: 465, secure: true,
    auth: { user: "digest@example.test", pass: "test-password" }
  });
  expect(sendMail).toHaveBeenCalledExactlyOnceWith({
    from: "digest@example.test", to: "reader@example.test",
    subject: "📱 iOS & tvOS Weekly Digest",
    html: expect.stringContaining("https://www.notion.so/abcdef"),
    text: "• Second\n  https://example.test/second\n\n• First\n  https://example.test/project"
  });
});

it("propagates permanent delivery failures", async () => {
  const failure = Object.assign(new Error("Authentication failed"), { status: 401 });
  sendMail.mockRejectedValueOnce(failure);
  await expect(sendEmail([])).rejects.toBe(failure);
  expect(sendMail).toHaveBeenCalledTimes(1);
});
