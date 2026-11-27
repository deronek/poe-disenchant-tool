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

See [Emergency deployments](emergency-deployments.md) when a code change must ship during a third-party API outage.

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

The workflow uses Chromium to check the deployed page, rendered rows, numeric values, and timestamp format. It runs:

- Every six hours
- After a successful automatic Vercel production deployment
- On manual dispatch

Timestamp freshness is not checked because stale pages revalidate in the background when requested. All runs target the fixed production URL, and preview deployment events are ignored.

#### Run locally

Before running the test, set `VERCEL_AUTOMATION_BYPASS_SECRET` to a dedicated Vercel Protection Bypass for Automation secret and export it into your shell environment. The command expects this variable to already be set:

```bash
PRODUCTION_BASE_URL=https://poe-disenchant-tool.vercel.app pnpm test:production
```

Playwright sends the secret only to the production origin.

#### CI behavior

Add the Vercel bypass secret to GitHub Actions as `VERCEL_AUTOMATION_BYPASS_SECRET`.

Deployment-triggered runs check out the deployed commit and verify that the page has the same commit SHA. They retry authentication and the SHA check every 30 seconds for up to five minutes while Vercel shifts production traffic. Newer production deployments supersede older checks. Vercel's System Environment Variables must be enabled to expose the SHA.

Scheduled and manual runs use the current workflow revision and skip the SHA check. They use a separate concurrency group so they cannot delay deployment checks.

#### Configure scheduled runs

Scheduled runs require the GitHub Actions repository variable `PRODUCTION_SMOKE_SCHEDULE_ENABLED` to be `1`. Set it under **Settings → Secrets and variables → Actions → Variables**. Set it to `0` to pause the schedule; manual and deployment-triggered runs remain enabled.

### Visual regression tests

CI only. Compare rendered pages against committed screenshots in light and dark themes to catch unintended visible changes. Intended visual changes get new snapshots through the Update VRT Snapshots workflow.
