import {
  expect,
  it,
  vi
} from "vitest";

import { fetchGitHub } from "../src/sources/github.js";
import { fetchReddit } from "../src/sources/reddit.js";
import { fetchRSS } from "../src/sources/rss.js";

it("parses RSS and Atom while isolating bad dates and feed failures", async () => {
  const rss = `<rss version="2.0"><channel><title>News</title>
    <item><title>RSS article</title><link>https://example.test/rss</link><pubDate>Thu, 02 Jan 2025 12:00:00 GMT</pubDate><description>RSS excerpt</description></item>
    <item><title>Undated</title></item>
    <item><title>Invalid date</title><pubDate>invalid</pubDate></item>
  </channel></rss>`;
  const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><title>News</title>
    <entry><title>Atom article</title><link href="https://example.test/atom"/><updated>2025-01-03T12:00:00Z</updated><content type="text">Atom excerpt</content></entry>
  </feed>`;
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response("Forbidden", { status: 403 }))
    .mockResolvedValueOnce(new Response(rss))
    .mockResolvedValueOnce(new Response("malformed XML"))
    .mockResolvedValueOnce(new Response(atom))
    .mockImplementation(async () => new Response("<rss><channel><title>Empty</title></channel></rss>"));
  vi.stubGlobal("fetch", fetch);

  expect(await fetchRSS()).toEqual([
    { title: "RSS article", url: "https://example.test/rss", date: new Date("2025-01-02T12:00:00Z"), excerpt: "RSS excerpt", source: "RSS" },
    { title: "Atom article", url: "https://example.test/atom", date: new Date("2025-01-03T12:00:00Z"), excerpt: "Atom excerpt", source: "RSS" }
  ]);
  expect(fetch).toHaveBeenCalledTimes(7);
});

it("picks the first GitHub release and skips unavailable or empty repositories", async () => {
  const release = {
    tag_name: "v2",
    html_url: "https://example.test/v2",
    published_at: "2025-01-02T12:00:00Z",
    body: "Release notes"
  };
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response("", { status: 404 }))
    .mockResolvedValueOnce(Response.json([release, { ...release, tag_name: "v1" }]))
    .mockResolvedValueOnce(Response.json({ unexpected: true }))
    .mockImplementation(async () => Response.json([]));
  vi.stubGlobal("fetch", fetch);

  expect(await fetchGitHub()).toEqual([{
    title: "apple/swift-package-manager v2",
    url: release.html_url,
    date: new Date(release.published_at),
    excerpt: release.body,
    source: "GitHub"
  }]);
  expect(fetch).toHaveBeenCalledTimes(5);
  expect(fetch).toHaveBeenCalledWith("https://api.github.com/repos/apple/swift/releases", expect.objectContaining({
    headers: expect.objectContaining({ Accept: "application/vnd.github+json" })
  }));
});

it("maps Reddit timestamps and permalinks and continues after a blocked subreddit", async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response("Forbidden", { status: 403 }))
    .mockResolvedValueOnce(Response.json({ data: { children: [{ data: {
      title: "Swift discussion",
      permalink: "/r/Swift/example",
      created_utc: 1735819200,
      selftext: "Post excerpt"
    } }] } }))
    .mockResolvedValueOnce(Response.json({ unexpected: true }))
    .mockImplementation(async () => Response.json({ data: { children: [] } }));
  vi.stubGlobal("fetch", fetch);

  expect(await fetchReddit()).toEqual([{
    title: "Swift discussion",
    url: "https://reddit.com/r/Swift/example",
    date: new Date("2025-01-02T12:00:00Z"),
    excerpt: "Post excerpt",
    source: "Reddit"
  }]);
  expect(fetch).toHaveBeenCalledTimes(6);
  expect(fetch).toHaveBeenCalledWith("https://www.reddit.com/r/Swift/top.json?limit=5&t=week", expect.any(Object));
});
