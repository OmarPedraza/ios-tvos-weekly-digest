import { pathToFileURL } from "node:url";

const maintainer = "omarpedraza";
const isMaintainer = user => user?.type === "User" && user.login?.toLowerCase() === maintainer;

export function approved(pr, reviews) {
  if (isMaintainer(pr.user)) return true;
  // Comments do not revoke a decision. Dismissals and changes requested do.
  const latest = reviews.filter(review => isMaintainer(review.user) &&
    ["APPROVED", "CHANGES_REQUESTED", "DISMISSED"].includes(review.state))
    .sort((a, b) => a.id - b.id).at(-1);
  return latest?.state === "APPROVED" && latest.commit_id === pr.head.sha;
}

export async function reconcile(api) {
  const prs = await api.list("/pulls?state=open");
  const groups = new Map();
  for (const pr of prs) {
    const group = groups.get(pr.head.sha) ?? [];
    group.push(pr);
    groups.set(pr.head.sha, group);
  }
  for (const [sha, group] of groups) {
    // Statuses belong to commits, not PRs. Fail closed if any PR sharing
    // this commit lacks approval.
    let pass = true;
    try {
      for (const pr of group) {
        const reviews = isMaintainer(pr.user) ? [] : await api.list(`/pulls/${pr.number}/reviews`);
        if (!approved(pr, reviews)) pass = false;
        const current = await api.get(`/pulls/${pr.number}`);
        if (current.state !== "open" || current.head.sha !== sha) pass = false;
      }
    } catch (error) {
      await api.status(sha, "failure", "Unable to verify maintainer approval");
      throw error;
    }
    await api.status(sha, pass ? "success" : "failure",
      pass ? "Maintainer approval policy satisfied" : "Current maintainer approval required");
  }
}

function githubApi() {
  const base = `${process.env.GITHUB_API_URL}/repos/${process.env.GITHUB_REPOSITORY}`;
  async function request(path, options = {}) {
    const response = await fetch(base + path, {
      ...options,
      headers: {
        Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "X-GitHub-Api-Version": "2022-11-28"
      }
    });
    if (!response.ok) throw new Error(`GitHub API returned ${response.status}`);
    return response.json();
  }
  return {
    get: path => request(path),
    async list(path) {
      const items = [];
      for (let page = 1; ; page++) {
        const batch = await request(`${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${page}`);
        items.push(...batch);
        if (batch.length < 100) return items;
      }
    },
    async status(sha, state, description) {
      const combined = await request(`/commits/${sha}/status`);
      if (combined.statuses.some(status => status.context === "validate-pr-approval" &&
        status.state === state && status.creator?.login === "github-actions[bot]")) return;
      return request(`/statuses/${sha}`, {
        method: "POST",
        body: JSON.stringify({ context: "validate-pr-approval", state, description })
      });
    }
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await reconcile(githubApi());
}
