# Branching, commits, pull requests and releases

This is the **adopted strategy for this repository**. Automated rules and workflows may be introduced in stages; the presence of this document does not imply that every validation is already active. Inspect the actual settings and workflows before relying on enforcement.

## Branch model and allowed flows

- `main`: production-ready, tagged releases.
- `develop`: integration of completed changes.
- `release/vX.Y.Z`: release preparation and stabilization; a release branch can accept focused changes before production.
- Short-lived `feat/*`, `fix/*`, `docs/*`, `ci/*` and `chore/*`: feature work, fixes, docs, CI and maintenance. Typically branch from `develop`; for a release-specific correction, branch from the **target release branch**.
- `hotfix/*`: urgent production corrections, branched from `main`.

| Source branch | Allowed PR targets | Merge method |
| --- | --- | --- |
| `feat/*`, `fix/*`, `docs/*`, `ci/*`, `chore/*` | `develop` **or** `release/vX.Y.Z` | Squash |
| `release/vX.Y.Z` | `main`; then propagate release-only changes to `develop` | Merge commit into `main`; back-merge safely preserving history/version |
| `hotfix/*` | `main`; then propagate to `develop` and any affected active release | Merge commit into `main`; follow-up PR as appropriate |
| `main` | `develop` (same repository, release back-merge only) | Merge commit |
| Verified Dependabot branches | `develop` or `release/vX.Y.Z` | Squash |

Do not push directly to `main`, `develop` or release branches. Work through focused PRs, wait for checks and delete short-lived branches after merge. Only one active release branch should exist for a given version. **Avoid merging an arbitrary `develop` branch into a release:** prefer scoped PRs so unfinished work is not accidentally shipped.

GitHub repository-wide merge settings must permit both squash and merge commits. Active target-aware rulesets enforce merge-only on `main` and squash-only on `release/v*`. Both squash and merge commits remain enabled on `develop` to permit history-preserving back-merges; use squash for ordinary changes.

## Branch naming

Use short lowercase kebab-case descriptions, normally three to five words:

```text
feat/add-reddit-fallback
fix/handle-invalid-feed-dates
docs/update-project-context
ci/add-vitest-validation
chore/update-dependencies
hotfix/restore-email-delivery
release/v1.1.0
release/v1.2.0-rc.1
```

```regex
^(feat|fix|docs|ci|chore|hotfix)/[a-z0-9]+(-[a-z0-9]+)*$
^release/v[0-9]+\.[0-9]+\.[0-9]+(-(rc|beta)\.[0-9]+)?$
```

## Commit subjects and PR titles

Use **one Conventional Commits convention** for both commit subjects and PR titles:

```text
<type>(optional-scope): concise description
```

Allowed types: `feat`, `fix`, `docs`, `ci`, `chore`, `test`, `refactor`, `perf`, `build`, `revert` and `release`. `release` is a repository-defined Conventional Commits type. Use `fix:` for urgent fixes, including hotfixes. For incompatible changes, document a `BREAKING CHANGE:` footer and explain impact in the PR.

```text
feat(reddit): add fallback source
fix: handle missing publication dates
ci: run tests on pull requests
docs: update agent context
chore(deps): update dependencies
chore(release): bump version to 1.1.0-rc.1
chore(release): bump version to 1.2.0-dev
release: v1.1.0
```

Validation of **all** ordinary subjects and PR titles uses this pattern, with **no separate version-bump exception**:

```regex
^(feat|fix|docs|ci|chore|test|refactor|perf|build|revert|release)(\([a-z0-9._/-]+\))?: .+$
```

Version bump commits must match `chore(release): bump version to X.Y.Z[-rc.N|-dev]` and modify version-related files only (e.g. `package.json`, `package-lock.json`). Production release PRs to `main` must have the PR title and **resulting merge commit subject** `release: vX.Y.Z`, matching the tag; patch hotfix publication follows the same rule.

In addition to the general pattern, enforce these **type-specific forms**:

```regex
^chore\(release\): bump version to [0-9]+\.[0-9]+\.[0-9]+(-rc\.[0-9]+|-dev)?$
^release: v[0-9]+\.[0-9]+\.[0-9]+$
```


For normal squash merges into `develop` or `release/*`, use the PR title as the squash commit subject (configure GitHub's default squash title accordingly). For production merge commits into `main`, explicitly set the merge commit subject to the release title. Auto-generated dependency PRs must use compliant titles or a narrowly scoped, verified bot validation policy; bots are not exempt from testing or required reviews.

## Pull request description and review

Keep PRs focused. The repository's PR template requires:

1. **Summary** — what changed and why.
2. **Testing** — actual checks performed, results or reasons checks were not run.
3. **Risk / Impact** — compatibility, migration, operational impact, or `None` if justified.
4. **Additional Notes** — optional evidence or review context.

A PR-body validator should reject missing required sections, unchanged placeholders and empty descriptions.

### Review ownership

The `.github/CODEOWNERS` entry identifies `@OmarPedraza` as the code owner to request reviews. **Review requests do not enforce approvals.** The proposed required, trusted `validate-pr-approval` status check must pass automatically when the PR is authored by the maintainer, but require a current valid approval from the maintainer when the author is anyone else, including a bot. All PRs must still pass build/tests and other required checks. Do not enable blanket native code-owner approval requirements that would make self-authored PRs unmergeable.

The approval implementation uses a permissionless `pull_request`/`pull_request_review` signal (avoiding the restricted `pull_request_target` event) and a separate `workflow_run` reconciler running trusted default-branch code. It reads current PRs and reviews from the API, requires the latest decisive maintainer review to approve the current head SHA, and publishes `validate-pr-approval` commit statuses. Manual reconciliation via `workflow_dispatch` is a fallback; no scheduled polling is used. Contributors may propose changes to review policies, which must be reviewed by the maintainer before merging. The privileged workflow never checks out PR code or consumes PR artifacts. Commit statuses are asynchronous and shared by PRs with the same head; all open PRs sharing a head must satisfy the policy. A PR can interfere with its review signal, and dismissal-to-status propagation is not atomic. Do not mark this check required until both live author scenarios, fork/Dependabot permissions, status provenance and dismissal handling have been verified; do not rely on it alone as an adversarial security boundary. The workflow must first be present on the default branch (`develop`).

### Dependency updates

`.github/dependabot.yml` schedules weekly (Monday) npm and GitHub Actions version updates, with at most three open version-update PRs per ecosystem. npm minor and patch version updates are grouped; major version updates remain separate for focused compatibility review. npm security updates are grouped separately, when GitHub can resolve a patched version. Security updates require the repository's Dependabot security-update setting to remain enabled and are not limited by the version-update PR cap.

Both update types target the default branch (`develop`); do not specify `target-branch` so security-update customization also applies. Dependabot uses Conventional Commit subjects with the `chore` prefix and dependency scope. Keep the existing required checks and maintainer approval; review changelogs, install-script changes, compatibility with the supported Node.js LTS majors and the full diff (including lockfile or workflow changes) before squash-merging. Review major upgrades even when included in a security group. Check Dependabot job logs and remaining alerts after merging the configuration; a security alert may remain unresolved if no compatible fix is available.

## Versioning and release lifecycle

Follow SemVer and immutable tags (`v1.1.0`, `v1.2.0-rc.1`).

1. Create `release/vX.Y.Z` from `develop` when scope is ready. Stabilize with focused PRs into that release branch, using squash merges.
2. Use a dedicated `chore(release): bump version to X.Y.Z-rc.N` commit when producing a release candidate. Tag that commit `vX.Y.Z-rc.N`.
3. Before production release, use a version-only `chore(release): bump version to X.Y.Z` commit if needed.
4. Open the release PR to `main` with title `release: vX.Y.Z`. Merge using a **merge commit** with the same subject; tag that commit `vX.Y.Z`.
5. Propagate any release-only changes back to `develop` through a PR, using a history-preserving method where necessary. After the release, optionally bump development version in a separate commit using `chore(release): bump version to X.Y.Z-dev` if that versioning approach is adopted.
6. Retain the protected release branch until all follow-up merges are complete. To clean up, the maintainer must explicitly authorize a narrowly scoped, temporary deletion exception for that specific branch and restore the rule immediately afterward. Never move an existing release tag.

A production hotfix is prepared from `main` on `hotfix/*`, bumps the patch number, and is published with a release-style PR/merge commit subject and tag. Merge its fix back to integration (and any active release that needs it).

Version-bump commits must contain **only version-related changes**. No special non-Conventional-Commits format is permitted for bumps or production releases.

## Validation and adoption

| Validation | Where | Target |
| --- | --- | --- |
| Fast staged-file checks | `pre-commit` | `1.1.0` |
| Conventional Commit subject checks | `commit-msg` | `1.1.0` |
| Branch naming, TypeScript build and tests | `pre-push` | `1.1.0` |
| Shared validation script and hook installer | Local hooks and CI | `1.1.0` |
| Deterministic Vitest tests and build | PR GitHub Actions | `1.1.0` |
| Branch flow, title/body and release-format validation | PR CI | `1.1.1` |
| Conditional maintainer approval check | PR CI | `1.1.1` |
| Rulesets, dependency/security automation | GitHub settings and Dependabot | `1.1.1` |
| Release/tag protection and optional automation | GitHub settings/workflows | Before production publishing, once checks are ready |

Repository assets: `.githooks/pre-commit`, `.githooks/commit-msg`, `.githooks/pre-push`, `.github/scripts/validate-standards.sh`, `scripts/install-hooks.sh`. The shared validator exposes `branch <name>` and `subject <subject>` commands used by both hooks and the `validate-pr-policy` CI job. Install the executable hooks with `./scripts/install-hooks.sh`. Pre-commit checks staged whitespace; commit-msg validates the subject; pre-push validates destination branch names and builds/tests a clean checkout of the outgoing revision. Direct pushes to main/develop are rejected locally; active remote rulesets require PRs and prohibit force pushes and deletion on main, develop and release branches. Run `./scripts/test-hooks.sh` to verify hook behavior without external services. Hooks provide local feedback but can be bypassed, so build/test and policy CI remain authoritative. Apply **only existing, passing checks** as required ruleset statuses to avoid blocking all PRs. The `build-and-test` job aggregates the Node.js 22, 24 and 26 matrix results and fails if any matrix job fails or is cancelled; retain its stable name in branch rulesets.

### Live rulesets

| Target | Allowed merge methods | Required checks |
| --- | --- | --- |
| `main` | Merge commit | `build-and-test`, `validate-pr-policy`, `validate-pr-approval` |
| `develop` | Squash; merge commit for back-merges | Same |
| `release/v*` | Squash | Same (initial branch creation exempt from status checks) |
| `v*` tags | Not applicable | Updates, force pushes and deletion prohibited; creation allowed |

All three branch rulesets have no bypass actors, require PRs and resolved review conversations, and do not require native self-approval. All required checks are pinned to GitHub Actions. The tag ruleset protects existing stable and prerelease tags without blocking creation; tag provenance and the release merge subject remain maintainer responsibilities. Verify live settings under Settings → Rulesets before each release. Validate the first release-target and production-target PRs before merging; do not test destructive operations against production refs.

When changing this policy, update the relevant instructions, roadmap and decision record **in the same PR**.

### PR policy check

`validate-pr-policy` runs on PR creation, reopening, new commits, metadata edits and readiness changes. It reads the event JSON without shell interpolation, checks source and target branch flows, validates the PR title and all commits introduced relative to the base SHA, and requires the three populated template sections (HTML comments do not count). It checks version-only bump commits against both npm manifests and requires production PR titles to match the final manifest versions and, for release branches, the stable branch version.

Dependabot's nonstandard branch names are allowed only for the verified `dependabot[bot]` author, of type Bot, in this repository. Its titles and commits must still be Conventional Commits; verified Dependabot PRs are exempt from the template-section requirement. No bot is exempt from build/test or future approval checks.

Run `node --test scripts/test-pr-policy.mjs` for offline policy regression tests (including temporary Git histories). This check does not inspect the eventual merge method, merge commit subject or tag after publication; those remain release procedures and protection tasks. The workflow uses read-only PR CI and no production credentials. The check is configured as required in the active branch rulesets; verify successful runs on new release and production targets before publishing.
