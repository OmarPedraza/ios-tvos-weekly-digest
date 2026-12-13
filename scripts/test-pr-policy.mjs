import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateMetadata, validateBody, validateCommits, validatePullRequest } from "../.github/scripts/validate-pr-policy.mjs";

const body = "## Summary\nChange policy\n## Testing\nOffline tests passed\n## Risk / Impact\nNone";
function pr(source, target, title = "ci: validate policy", user = { login: "contributor", type: "User" }) {
  return { head: { ref: source, repo: { id: 1 } }, base: { ref: target, repo: { id: 1 } }, title, user, body };
}

test("allowed branch flows and production titles", () => {
  for (const example of [
    pr("feat/add-source", "develop"), pr("fix/stabilize", "release/v1.1.1"),
    pr("release/v1.1.1", "main", "release: v1.1.1"),
    pr("release/v1.1.1", "develop"), pr("main", "develop"),
    pr("hotfix/repair", "main", "release: v1.1.1"),
    pr("hotfix/repair", "develop"), pr("hotfix/repair", "release/v1.2.0")
  ]) assert.doesNotThrow(() => validateMetadata(example));
});
test("reject invalid flows, names and titles", () => {
  for (const example of [
    pr("feat/Bad", "develop"), pr("develop", "release/v1.1.1"),
    pr("feat/add-source", "main", "release: v1.1.1"),
    pr("release/v1.1.1", "main", "release: v1.1.2"),
    pr("release/v1.1.1", "main"), pr("feat/add-source", "develop", "release: v1.1.1"),
    pr("feat/add-source", "develop", "bad title"),
    pr("fix/repair", "release/1.1.1"), pr("hotfix/repair", "main", "fix: repair")
  ]) assert.throws(() => validateMetadata(example));
});
test("Dependabot exception requires verified same-repository bot and compliant title", () => {
  const bot = { login: "dependabot[bot]", type: "Bot" };
  const example = pr("dependabot/npm_and_yarn/nodemailer-10", "develop", "chore(deps): bump nodemailer", bot);
  assert.doesNotThrow(() => validateMetadata(example));
  assert.throws(() => validateMetadata({ ...example, user: { login: "contributor", type: "User" } }));
  assert.throws(() => validateMetadata({ ...example, head: { ...example.head, repo: { id: 2 } } }));
  assert.throws(() => validateMetadata({ ...example, title: "Bump nodemailer" }));
  assert.throws(() => validateMetadata({ ...example, base: { ...example.base, ref: "main" } }));
});
test("body sections require actual content when validated", () => {
  assert.doesNotThrow(() => validateBody(body));
  assert.doesNotThrow(() => validateBody(body.replaceAll("\n", "\r\n") + "\r\n## Additional Notes"));
  for (const invalid of [null, "", body.replace("Change policy", "<!-- What changed and why? -->"),
    body.replace("Offline tests passed", "- TODO"), body.replace("## Risk / Impact", "## Other"),
    "<!-- " + body + " -->", "```md\n" + body + "\n```"]) assert.throws(() => validateBody(invalid));
});
test("validate actual Git range, version-only bumps and production manifest", () => {
  const directory = mkdtempSync(join(tmpdir(), "git-policy-"));
  const previous = process.cwd();
  try {
    process.chdir(directory);
    const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
    git("init", "-q");
    git("config", "user.name", "Test");
    git("config", "user.email", "test@example.invalid");
    const writeVersion = (version, extra = {}) => {
      writeFileSync("package.json", JSON.stringify({ name: "fixture", version, ...extra }));
      writeFileSync("package-lock.json", JSON.stringify({ name: "fixture", version, packages: { "": { version } } }));
    };
    const commit = (subject) => { git("add", "."); git("commit", "-qm", subject); return git("rev-parse", "HEAD"); };
    writeVersion("1.0.0");
    const base = commit("legacy history");
    writeVersion("1.0.1");
    const head = commit("chore(release): bump version to 1.0.1");
    assert.doesNotThrow(() => validateCommits(base, head));
    const release = pr("release/v1.0.1", "main", "release: v1.0.1");
    release.base.sha = base;
    release.head.sha = head;
    assert.doesNotThrow(() => validatePullRequest(release));
    const bot = pr("dependabot/npm_and_yarn/nodemailer-10", "develop", "chore(deps): bump nodemailer", { login: "dependabot[bot]", type: "Bot" });
    bot.base.sha = base;
    bot.head.sha = head;
    bot.body = "Bumps nodemailer from 8 to 10.";
    assert.doesNotThrow(() => validatePullRequest(bot));
    const human = { ...bot, user: { login: "contributor", type: "User" }, head: { ...bot.head, ref: "fix/update-dependency" } };
    assert.throws(() => validatePullRequest(human), /Missing or incomplete PR section/);
    assert.throws(() => validatePullRequest({ ...bot, title: "Bad title" }));
    assert.throws(() => validatePullRequest({ ...bot, base: { ...bot.base, ref: "main" } }));
    assert.throws(() => validatePullRequest({ ...bot, head: { ...bot.head, repo: { id: 2 } } }));
    assert.throws(() => validatePullRequest({ ...bot, user: { login: "dependabot[bot]", type: "User" } }));
    assert.throws(() => validatePullRequest({ ...release, title: "release: v1.0.2", head: { ...release.head, ref: "release/v1.0.2" } }));
    writeVersion("1.0.2", { dependencies: { unexpected: "1.0.0" } });
    const dirty = commit("chore(release): bump version to 1.0.2");
    assert.throws(() => validateCommits(head, dirty));
    writeFileSync("other.txt", "unexpected");
    const invalid = commit("invalid subject");
    assert.throws(() => validateCommits(dirty, invalid));
    assert.throws(() => validatePullRequest({ ...bot, head: { ...bot.head, sha: invalid }, base: { ...bot.base, sha: dirty } }));
  } finally {
    process.chdir(previous);
    rmSync(directory, { recursive: true, force: true });
  }
});
