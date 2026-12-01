# Emergency deployments during a price-data outage

Use this runbook when a change must ship while price data is unavailable and its normal deployment from `main` fails. The override is for one manual emergency build only.

## One-time setup

Add `VERCEL_TOKEN` to the repository's GitHub Actions secrets. The token must have permission to deploy `poe-disenchant-tool` on Vercel.

## Stage the emergency deployment

1. Push the change through the normal `main` workflow. If its automatic deployment fails because price data is unavailable, record the failed deployment's full commit SHA.
2. Open **Actions → Emergency deployment → Run workflow**. Select `main` for the workflow version and enter that SHA. Both boolean inputs are selected by default:
   - **Allow the emergency outage prerender** sets `ALLOW_UNAVAILABLE_PRERENDER=1` for this build only. Clear it to build without the override.
   - **Keep production domains unassigned for manual promotion** keeps the deployment staged. Clear it to assign production domains automatically after a successful build.

Before clearing **Keep production domains unassigned for manual promotion**, confirm that `main` still points to the failed deployment's commit and production has not changed since that failed build. Coordinate with other deployers. The workflow refuses automatic production deployment if `main` has advanced, but it cannot coordinate other deployment activity for you.

The [workflow](../.github/workflows/emergency-deploy.yml) checks that the commit is reachable from `main`, creates a clean GitHub checkout, and builds on Vercel with the selected override value. No local checkout or Vercel CLI login is needed.

Do not add `ALLOW_UNAVAILABLE_PRERENDER` to Vercel Project Settings or a committed environment file.

When **Keep production domains unassigned for manual promotion** is selected, the build does not receive production traffic. The **Promote** step below assigns the production domains after inspection. When it is cleared, Vercel assigns the domains automatically and no promotion step is needed.

## Inspect and promote

Open the deployment URL in the workflow run summary. Check that:

- the price-data-unavailable warning and empty table are visible;
- no current "last updated" time is shown;
- affected leagues show the same outage state.

Before promoting, confirm that `main` still points to the failed deployment's commit and production has not changed since you staged the emergency deployment. Coordinate with other deployers. Stop if either check fails; promoting would replace newer production code with an older build.

In Vercel, open **Deployments**, select the staged deployment's ellipsis menu, and choose **Promote**.

## Recovery

When price data is available again, run a normal production deployment from `main` without the override. No project setting needs to be removed.

Vercel references: [build environment variables](https://vercel.com/docs/cli/deploy#build-env) and [staged production deployments](https://vercel.com/docs/deployments/promoting-a-deployment#staging-and-promoting-a-production-deployment).
