import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const validator = fileURLToPath(new URL("./validate-standards.sh", import.meta.url));
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const check = (kind, value) => execFileSync(validator, [kind, value], { stdio: "pipe" });
const releaseBranch = /^release\/v\d+\.\d+\.\d+(?:-(?:rc|beta)\.\d+)?$/;
const shortBranch = /^(feat|fix|docs|ci|chore)\//;
const releaseTitle = /^release: v(\d+\.\d+\.\d+)$/;

function requirePolicy(condition, message) {
  if (!condition) throw new Error(message);
}

export function validateBody(body) {
  const sections = new Map();
  let section;
  let fence;
  for (const line of (body ?? "").replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/)) {
    const marker = line.match(/^\s*(`{3,}|~{3,})/);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length) fence = undefined;
      continue;
    }
    if (fence) {
      if (section) sections.get(section).push(line);
      continue;
    }
    const heading = line.match(/^ {0,3}#{1,6}\s+(.+?)\s*#*\s*$/);
    if (heading) {
      section = heading[1];
      if (!sections.has(section)) sections.set(section, []);
    } else if (section) sections.get(section).push(line);
  }
  for (const name of ["Summary", "Testing", "Risk / Impact"]) {
    const content = (sections.get(name) ?? []).join("\n").trim();
    requirePolicy(content.split("\n").some(line => {
      const value = line.trim().replace(/^(?:[-*+] |\d+\. )/, "").replace(/^\[[ xX]\]\s*/, "").trim();
      return /[\p{L}\p{N}]/u.test(value) && !/^(?:todo|tbd|n\/a|placeholder)[.!]?$/i.test(value);
    }),
      `Missing or incomplete PR section: ${name}`);
  }
}

function isSameRepository(pr) {
  return pr.head.repo?.id === pr.base.repo?.id && pr.head.repo?.id != null;
}

function isVerifiedDependabot(pr) {
  return pr.user?.login === "dependabot[bot]" && pr.user?.type === "Bot" &&
    isSameRepository(pr) && /^dependabot\/[a-zA-Z0-9._/-]+$/.test(pr.head.ref);
}

export function validateMetadata(pr) {
  const source = pr.head.ref;
  const target = pr.base.ref;
  const sameRepo = isSameRepository(pr);
  const bot = isVerifiedDependabot(pr);
  const hotfix = source.startsWith("hotfix/");
  const release = releaseBranch.test(source);
  if (!(bot || (source === "main" && sameRepo))) check("branch", source);
  check("subject", pr.title);

  const integration = target === "develop" || releaseBranch.test(target);
  const allowed = ((shortBranch.test(source) || bot) && integration) ||
    (release && sameRepo && (target === "main" || target === "develop")) ||
    (hotfix && sameRepo && (target === "main" || integration)) ||
    (source === "main" && sameRepo && target === "develop");
  requirePolicy(allowed, "Disallowed source/target branch flow");
  if (target === "main") {
    const version = pr.title.match(releaseTitle)?.[1];
    requirePolicy(version, "Production PR title must be release: vX.Y.Z");
    if (release) requirePolicy(source === `release/v${version}`, "Release branch and title must match");
    return version;
  }
  requirePolicy(!releaseTitle.test(pr.title), "Release titles are reserved for production PRs");
  return undefined;
}

function readVersionAt(ref, path) {
  return JSON.parse(git("show", `${ref}:${path}`));
}

function withoutVersion(data, path) {
  delete data.version;
  if (path === "package-lock.json" && data.packages?.[""]) delete data.packages[""].version;
  return data;
}

export function validateCommits(base, head) {
  for (const sha of git("rev-list", `${base}..${head}`).split("\n").filter(Boolean)) {
    const subject = git("show", "-s", "--format=%s", sha);
    check("subject", subject);
    if (!subject.startsWith("chore(release):")) continue;
    const version = subject.split(" ").at(-1);
    const paths = git("diff-tree", "--no-commit-id", "--name-only", "-r", sha).split("\n");
    requirePolicy(paths.length === 2 && paths.includes("package.json") && paths.includes("package-lock.json"),
      "Version bump must change only package.json and package-lock.json");
    for (const path of paths) {
      const before = readVersionAt(`${sha}^`, path);
      const after = readVersionAt(sha, path);
      requirePolicy(after.version === version && (path !== "package-lock.json" || after.packages?.[""]?.version === version),
        "Version bump subject and manifest versions must match");
      requirePolicy(JSON.stringify(withoutVersion(before, path)) === JSON.stringify(withoutVersion(after, path)),
        "Version bump must not contain unrelated manifest changes");
    }
  }
}

export function validatePullRequest(pr) {
  const version = validateMetadata(pr);
  if (!isVerifiedDependabot(pr)) validateBody(pr.body);
  validateCommits(pr.base.sha, pr.head.sha);
  if (version) {
    const manifest = readVersionAt(pr.head.sha, "package.json");
    const lock = readVersionAt(pr.head.sha, "package-lock.json");
    requirePolicy(manifest.version === version && lock.version === version && lock.packages?.[""]?.version === version,
      "Production PR title and manifest versions must match");
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
    validatePullRequest(event.pull_request);
    console.log("Git and pull request policy passed.");
  } catch (error) {
    console.error(error.stderr?.toString().trim() || error.message);
    process.exitCode = 1;
  }
}
