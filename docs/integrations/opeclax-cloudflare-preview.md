# OPECLAX.AI — Cloudflare Preview integration audit

Date: 2026-12-06
Control plane: VELCLAW
Application repository: https://github.com/zskbot/OPECLAX.AI
Integration branch: `feat/opeclax-cloudflare-preview`

## Decision

Use VELCLAW as the control plane for repository inventory, build orchestration, deployment status and logs. Use Cloudflare Workers/OpenNext as the application runtime. Keep OPECLAX.AI in its own GitHub repository. Do not vendor the app into VELCLAW.

## Repository baselines

- VELCLAW main baseline: `4c7ac66280e58e8e30e8a6424e265fbf460f3579`.
- OPECLAX.AI main baseline: `b5e58572bc8cf27c2e5a801331b0d6191b32989d`.
- Both repositories are writable through the connected GitHub integration.
- This branch is isolated from both default branches.

## VELCLAW findings

- Next.js 16.4.5, React 19.2.1, TypeScript, pnpm 10.15.1.
- Hosting adapter currently supports `render`, `velclawhost`, and `self-hosted`.
- `lib/hosting/index.ts` has no Cloudflare adapter.
- `POST /api/deployments` is session-protected and validates GitHub URL, branch, project name, commit SHA, environment variable names/values, and custom domain before delegating to the selected adapter.
- A previous branch named `feat/cloudflare-unified-pages-preview` is stale/diverged from main (11 commits ahead, 32 behind) and contains only a static Pages scaffold. It is not a safe implementation base.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c75878294d476d3030b2a62312dae844f69239378b567d9e68ee9dcc5c5b45d6 -->

- VELCLAW’s root `AGENTS.md` provides guidance for VELCLAW agents, including security, architecture and testing. Its security rules still apply to this integration. Use VELCLAW’s `package.json` and source code as the authoritative sources for stack versions and scripts. Any edits to `AGENTS.md` require a separately reviewed change.

<!-- /coderabbit-ai-generated:v1 -->

## OPECLAX.AI findings

- Next.js 15.5.29, React 19.1.1, Prisma 6.19.0, OpenNext Cloudflare 1.20.19, Wrangler 4.169.0.
- Existing scripts include `build`, `cf:build`, `cf:preview`, Prisma validation and tests.
- `open-next.config.ts` uses `defineCloudflareConfig()`.
- `wrangler.jsonc` currently names the Worker `okk`; do not use this config for the new isolated OPECLAX Preview deployment.
- `wrangler.jsonc` references an existing Preview D1 binding and a separate preview override. Do not run migrations or point a new deployment at a production database.
- Existing `opeclax`, `opeclax-preview`, and PR-preview Workers are present in the connected Cloudflare account. Their scripts/bindings are existing resources and must not be overwritten.
- The CI workflow runs npm install, Prisma validation, lint, TypeScript, tests, Next build and OpenNext build. Several steps use `continue-on-error`; the final checklist is the actual gate.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f0dc01fa44e00eaa878e4a4b1c5304b592472571c35a6d36e89b0f09e05a898d -->

- VELCLAW’s root `AGENTS.md` provides agent guidance, including security, architecture and testing; its security rules still apply to this integration. Use OPECLAX.AI’s `package.json` and source code as the authoritative sources for its stack versions and scripts.

<!-- /coderabbit-ai-generated:v1 -->

## Cloudflare account and resource evidence

The account ID declared in OPECLAX's existing Wrangler preview variables matches the connected Cloudflare account containing the existing `opeclax` and `opeclax-preview` Workers. This identifies the intended account for Preview work.

Read-only inventory found:
- Existing Workers: `opeclax`, `opeclax-preview`, `opeclax-pr1-c67178a-preview`.
- No existing Cloudflare Pages project sourced from `zskbot/OPECLAX.AI`.
- The existing Workers do not have a Cloudflare Workers Builds configuration registered under their script names.
- The Cloudflare Workers Builds API is available, but creating a build configuration requires a valid Worker script tag, repository connection and build-token UUID. These must be verified before any resource creation.

## Safe implementation plan

1. Add a dedicated Cloudflare hosting adapter to VELCLAW. Keep the existing Render, VelclawHost and self-hosted adapters unchanged.
2. Make deployment target explicit and Preview-only. Reject `main`, production aliases, custom domains and non-preview environment names for this integration path.
3. Add a dedicated OPECLAX Preview Wrangler config with a unique Worker name. Never deploy using the existing `name: okk` config or the existing `opeclax` Worker.
4. Use a separate Preview D1 database only after verifying its ID and bindings. No D1 migrations in the first deployment pass.
5. Connect GitHub to Cloudflare Workers Builds only after verifying the repository connection and token requirements. Do not add secrets to source files or print secret values.
6. Build and deploy the integration branch only. Capture build UUID, commit SHA, Preview URL and logs.
7. Run read-only HTTP smoke tests for `/`, `/api/health`, and unauthenticated API guards. Do not create accounts, API keys, or database records.
8. Expose deployment status and logs in VELCLAW after the provider adapter has been verified.

## Explicit safety boundaries

- No changes to either `main` branch.
- No PR merge.
- No Production deployment, production route, or custom domain.
- No DNS changes.
- No secret value reads, writes, rotations or commits.
- No D1 migration, data mutation or schema change.
- Do not overwrite the existing `opeclax`, `opeclax-preview`, `okk`, or other Workers.

## Validation status

Audit and branch creation only. No application code, Worker, Pages project, DNS, secrets, database or deployment resource has been changed by this audit. Build/test status remains not run for this integration branch.

## Implemented Preview integration surface

- OPECLAX now has a dedicated Wrangler configuration at `wrangler.velclaw-preview.jsonc`.
- The dedicated Worker name is `opeclax-velclaw-preview`; it binds only to the newly created D1 database `opeclax-velclaw-preview-db`.
- The existing root `wrangler.jsonc` remains untouched.
- Cloudflare Workers Builds repository connection was created for GitHub repository `zskbot/OPECLAX.AI`.
- VELCLAW now includes a Cloudflare Workers Builds provider restricted to the exact OPECLAX repository and branch `feat/opeclax-cloudflare-preview`.
- The provider requires a full commit SHA, rejects custom domains, triggers a commit-pinned build, and exposes authenticated status/log lookup at `GET /api/deployments/cloudflare/:id`.

## VELCLAW provider environment

Configure these values only in the VELCLAW Preview/Staging runtime, never in source control:

- `VELCLAW_HOSTING_PROVIDER=cloudflare`
- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN` (dedicated least-privilege token; do not reuse another project's token)
- `CLOUDFLARE_WORKER_SCRIPT_TAG` (system-generated tag returned after the dedicated Worker exists)

Cloudflare Workers Builds also requires a dedicated build token UUID. Do not reuse build tokens belonging to Okk, OCodeJS, or another project.

## Remaining gates

- Dedicated Cloudflare API token and build token are not yet provisioned. The current Cloudflare OAuth connection does not have API Tokens Read/Write scope, so token creation cannot be completed through this connection.
- The Worker script and Workers Builds configuration are not yet created. They must be created after a dedicated token is provisioned and verified.
- CI and OpenNext dry-run must pass on the exact integration branch commit before deploying the application.
- D1 remains empty. No migration has run; `/api/health` is expected to report degraded until schema and required runtime secrets are configured through an explicitly approved step.
