# iOS & tvOS Weekly Digest

A TypeScript CLI that collects public iOS/tvOS development news, enriches it and produces a weekly digest delivered by email and optionally saved to Notion.

## How it works

1. Collect articles and releases from RSS/Atom, GitHub and Reddit.
2. Filter to the **previous complete Monday–Sunday week (UTC)**.
3. Score, tag, categorize and optionally summarize the selected items.
4. In normal mode, save entries in the week's Notion database (when configured) and send an HTML/text email.
5. With `DRY_RUN=true`, skip Notion writes and email delivery.

The main pipeline lives in `src/digest.ts`. Individual collection failures are isolated, and optional summarization has a local fallback.

## Requirements

- Node.js 22.12+ (22.x), 24.x or 26.x LTS; Node.js 26 recommended
- npm 10+ compatible with the selected Node.js version

## Install and run

```bash
npm ci
npm run digest       # compile and execute once
```

Other commands:

```bash
npm run build        # TypeScript compilation to dist/
npm run start        # execute previously built output
DRY_RUN=true npm run digest
```

Dry-run digest commands still fetch sources and may call the configured summary API. The Vitest suite uses mocked integrations and requires no credentials.

```bash
npm test                # run the suite once
npm run test:watch      # rerun on changes
npm run test:coverage   # report V8 coverage
```

The minimum Node.js version is 22.12 because of the locked test toolchain. PR validation installs locked dependencies, builds and runs the suite on the latest patches of Node.js 22, 24 and 26. The `.nvmrc` selects Node.js 26 for local development. Use the latest available security-patched release of your supported major.

## Environment configuration

Copy `.env.example` to an ignored `.env` or supply equivalent environment variables at runtime.

| Variable | Purpose |
| --- | --- |
| `EMAIL_USER` | SMTP account; required for normal email delivery. |
| `EMAIL_PASS` | SMTP credential; required for normal email delivery. |
| `TARGET_EMAIL` | Digest recipient; required for normal email delivery. |
| `NOTION_API_KEY` | Optional Notion integration credential. |
| `NOTION_PARENT_PAGE_ID` | Optional parent page; needed together with `NOTION_API_KEY`. |
| `HF_API_KEY` | Optional Hugging Face summary key in the currently verified implementation; a different provider is planned. |
| `DRY_RUN` | Set to `true` to skip Notion writes and email. |

Never commit credentials or real `.env` values. When Notion credentials are missing, persistence is disabled, but normal email delivery remains available.

## Scheduling

The CLI runs once and exits, so it can be invoked manually or from any supported external scheduler. `run-weekly-digest.sh` is an optional wrapper that uses a lock and appends output to an ignored log. The repository also contains `.github/workflows/weekly.yml`, which uses Node.js 26 and `npm ci`. If using scheduled runs, **enable only the intended delivery path(s)** to avoid duplicate emails.

When migrating an existing scheduler from Node.js 20, switch its PATH to the Node.js 26 installation (including its npm executable), verify `node -v` and `npm -v` in the scheduled environment, run `npm ci`, `npm run build`, `npm test` and a manual `DRY_RUN=true npm run digest` smoke test. Confirm the next normal scheduled execution succeeds before removing the old runtime; first verify that no other installed package or task still needs it.

## Repository layout

```text
src/
  config.ts
  digest.ts
  index.ts
  types.ts
  email/                 # HTML/text rendering and SMTP
  services/notion/       # weekly database and entries
  services/summarization/# optional summaries and fallback
  sources/               # RSS, GitHub and Reddit
  utils/                 # timeouts, retry, logging and heuristics
```

## Development and contribution

The project uses pull requests and the Git workflow documented in [`docs/branching-strategy.md`](docs/branching-strategy.md). Read [`CONTRIBUTING.md`](CONTRIBUTING.md) for local development and validation.

For development clones, run `./scripts/install-hooks.sh` after cloning to enable local Git validation. Run `./scripts/test-hooks.sh` to test the hooks independently.

More technical context:

- [Architecture](docs/architecture.md)
- [Decisions](docs/decisions.md)
- [Release roadmap](docs/roadmap.md)
- [Known issues](docs/known-issues.md)
- [Instructions for coding agents](AGENTS.md)

## License

MIT
