# Development

## Local setup

```bash
pnpm install
pnpm dev
```

Open http://localhost:3000

Dev mode serves local price data from `data/prices/dev-data`, not live poe.ninja data. Catalyst and divine rates are hardcoded. Run `pnpm populate-devdata` to refresh that data from poe.ninja.

Other commands:

```bash
pnpm lint  # prettier check, eslint, typecheck
pnpm build # production build, fetches live prices from poe.ninja
```

Two files hold the dust data in `data/dust/`:

- `poe-dust-original.js`: the source dataset, with a raw dust value and inventory footprint per unique
- `poe-dust.js`: what the app reads, generated from the source by `pnpm dust:process`

The prebuild hook validates the generated file before every `pnpm build`. To validate or regenerate manually:

```bash
pnpm dust:validate # validate the current dataset
pnpm dust:process  # regenerate from source data, then validate
```

## Tech stack

- Next.js 16, React 19, TypeScript
- Tailwind CSS 4, shadcn/ui
- TanStack Table for data management
- Zod for data validation
- Vitest for unit testing
- Playwright for E2E testing

## Testing

The unit, E2E, and visual regression suites run on pull requests in CI. To run them locally:

### Unit tests

These cover implementations that needed verification rather than the whole codebase. `pnpm test:unit` runs logic tests in Node, and `pnpm test:unit:ui` renders components in jsdom.

### E2E tests

A large Playwright suite that drives the app in real browsers: desktop Chromium and mobile Chromium. It runs slower than the other suites.

```bash
pnpm test:install # one-time setup: download browser binaries
pnpm test:desktop # headless run of the desktop suite
pnpm test:mobile  # headless run of the mobile suite
pnpm test:ui      # interactive mode
```

### Production smoke test

The Production smoke test workflow runs every six hours, on manual dispatch, and after Vercel reports a successful automatic production deployment. It uses Chromium to check the deployed page, rendered rows, numeric values, and timestamp format. Timestamp freshness is not enforced, because stale pages only revalidate in the background after being requested.

Create a dedicated Vercel Protection Bypass for Automation secret and add it to GitHub Actions as `VERCEL_AUTOMATION_BYPASS_SECRET`. Playwright sends the secret only to the production origin. To run it locally:

```bash
PRODUCTION_BASE_URL=https://poe-disenchant-tool.vercel.app \
VERCEL_AUTOMATION_BYPASS_SECRET=your-secret \
pnpm test:production
```

Deployment-triggered runs check out the deployed commit and require the page's commit SHA to match the deployment event. They retry authentication and check the SHA every 30 seconds for up to five minutes while Vercel shifts production traffic. A newer production deployment event supersedes older deployment checks. Scheduled and manual runs use a separate concurrency group and cannot delay them. Vercel's System Environment Variables must be enabled to expose the SHA. Scheduled and manual runs use the current workflow revision and skip this check. All runs target the fixed production URL, and deployment events for preview environments are ignored.

Scheduled runs require the GitHub Actions repository variable `PRODUCTION_SMOKE_SCHEDULE_ENABLED` to be `1`. Set it to `0` under **Settings → Secrets and variables → Actions → Variables** to pause only the schedule. Manual and deployment-triggered runs remain enabled.

### Visual regression tests

CI only. Compare rendered pages against committed screenshots in light and dark themes to catch unintended visible changes. Intended visual changes get new snapshots through the Update VRT Snapshots workflow.
