# Emergency deployments during a price-data outage

Use this runbook when a change must ship while price data is unavailable and its normal deployment from `main` fails. The override is for one manual emergency build only.

## One-time setup

Add `VERCEL_TOKEN` to the repository's GitHub Actions secrets. The token must have permission to deploy `poe-disenchant-tool` on Vercel.

## Stage the emergency deployment

1. Push the change through the normal `main` workflow. If its automatic deployment fails because price data is unavailable, record the failed deployment's full commit SHA.
2. Open **Actions → Emergency deployment → Run workflow**. Select `main` for the workflow version and enter that SHA. **Allow the emergency outage prerender** is selected by default and sets `ALLOW_UNAVAILABLE_PRERENDER=1` for this build only. Clear it to build without the override.

The [workflow](../.github/workflows/emergency-deploy.yml) requires the requested commit to be the current tip of `main`, creates a clean GitHub checkout, and builds on Vercel with the selected override value. It checks `main` again after staging and fails without printing promotion instructions if `main` advanced during the build. Do not promote that stale staged deployment. No local checkout or Vercel CLI login is needed.

Do not add `ALLOW_UNAVAILABLE_PRERENDER` to Vercel Project Settings or a committed environment file.

Every emergency build is staged without production domains. It does not receive production traffic until you promote it.

## Inspect and promote

Open the deployment URL in the workflow run summary and confirm that the app loads. Complete price data is not required for an emergency deployment.

Immediately before promoting, confirm again that `main` still points to the failed deployment's commit and production has not changed since that failed build. The workflow's post-build check cannot cover changes made afterward. Coordinate with other deployers. Stop if either check fails; promoting would replace newer production code with an older build.

In Vercel, open **Deployments**, select the staged deployment's ellipsis menu, and choose **Promote**.

## Recovery

When price data is available again, run a normal production deployment from `main` without the override. No project setting needs to be removed.

Vercel references: [build environment variables](https://vercel.com/docs/cli/deploy#build-env) and [staged production deployments](https://vercel.com/docs/deployments/promoting-a-deployment#staging-and-promoting-a-production-deployment).
