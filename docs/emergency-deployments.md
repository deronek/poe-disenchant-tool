# Emergency deployments during a price-data outage

Use this runbook when a change must ship while price data is unavailable and its normal deployment from `main` fails. The override is for one manual emergency build only.

## 1. Check out the failed commit

Push the change through the normal `main` workflow. If its automatic deployment fails because price data is unavailable, record the failed deployment's commit SHA from GitHub or Vercel.

Create a fresh clone so local or ignored files are not uploaded. Check out that exact commit:

```bash
git clone https://github.com/deronek/poe-disenchant-tool.git poe-disenchant-tool-emergency
cd poe-disenchant-tool-emergency
git switch --detach <failed-deployment-commit-sha>
git rev-parse HEAD
```

Do not continue unless the last command prints the same commit SHA.

## 2. Stage the emergency deployment

Authenticate with `vercel login` or set `VERCEL_TOKEN`. Create a production deployment without assigning the production domain:

```bash
pnpm dlx vercel@latest deploy \
  --prod \
  --skip-domain \
  --project poe-disenchant-tool \
  --build-env ALLOW_UNAVAILABLE_PRERENDER=1
```

Add `--scope <team>` when the project belongs to a Vercel team.

Use `--build-env`, not `--env`. Do not save `ALLOW_UNAVAILABLE_PRERENDER` in Vercel Project Settings or a committed environment file.

## 3. Inspect and promote

Open the deployment URL printed by the CLI. Check that:

- the price-data-unavailable warning and empty table are visible;
- no current "last updated" time is shown;
- affected leagues show the same outage state.

Before promoting, confirm that `main` still points to the failed deployment's commit and production has not changed since you staged the emergency deployment. Coordinate with other deployers. Stop if either check fails; promoting would replace newer production code with an older build.

Promote the inspected deployment:

```bash
pnpm dlx vercel@latest promote <deployment-url>
```

For a break-glass deployment that should go live immediately, omit `--skip-domain` and the promotion step.

## Recovery

When price data is available again, run a normal production deployment from `main` without the override. No project setting needs to be removed.

Vercel CLI references: [build environment variables](https://vercel.com/docs/cli/deploy#build-env), [staged production deployments](https://vercel.com/docs/cli/deploying-from-cli#deploying-a-staged-production-build), and [promotion](https://vercel.com/docs/cli/promote).
