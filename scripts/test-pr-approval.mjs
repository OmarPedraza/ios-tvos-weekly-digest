import { test } from "node:test";
import assert from "node:assert/strict";
import { approved, reconcile } from "../.github/scripts/validate-pr-approval.mjs";

const maintainer = { login: "OmarPedraza", type: "User" };
const external = { login: "contributor", type: "User" };
const bot = { login: "dependabot[bot]", type: "Bot" };
const pr = (user = external, sha = "new", number = 1) => ({
  user, head: { sha }, number, state: "open"
});
const review = (state = "APPROVED", commit_id = "new", id = 1, user = maintainer) =>
  ({ state, commit_id, id, user });

test("maintainer can merge without self-review", () => {
  assert.equal(approved(pr(maintainer), []), true);
});
test("external and bot authors require the maintainer's current approval", () => {
  for (const user of [external, bot]) {
    assert.equal(approved(pr(user), []), false);
    assert.equal(approved(pr(user), [review()]), true);
    assert.equal(approved(pr(user), [review("APPROVED", "old")]), false);
    assert.equal(approved(pr(user), [review("APPROVED", "new", 1, external)]), false);
  }
});
test("comments preserve decisions; dismissals and requested changes invalidate them", () => {
  for (const state of ["DISMISSED", "CHANGES_REQUESTED"]) {
    assert.equal(approved(pr(), [review(state, "new", 2), review()]), false);
    assert.equal(approved(pr(), [review(state), review("APPROVED", "new", 2)]), true);
  }
  assert.equal(approved(pr(), [review(), review("COMMENTED", "new", 2)]), true);
});
test("shared head must satisfy every PR and moved heads fail closed", async () => {
  const prs = [pr(maintainer), pr(external, "new", 2)];
  const statuses = [];
  const api = {
    list: async path => path.startsWith("/pulls?") ? prs : [],
    get: async path => prs[Number(path.split("/").at(-1)) - 1],
    status: async (sha, state) => statuses.push([sha, state])
  };
  await reconcile(api);
  assert.deepEqual(statuses, [["new", "failure"]]);
  api.list = async path => path.startsWith("/pulls?") ? prs : [review()];
  await reconcile(api);
  assert.deepEqual(statuses.at(-1), ["new", "success"]);
  api.get = async () => pr(external, "moved");
  await reconcile(api);
  assert.deepEqual(statuses.at(-1), ["new", "failure"]);
});
