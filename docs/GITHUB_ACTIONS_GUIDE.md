# GitHub Actions classroom guide

QualityFlow's testing scope is Vitest, Supertest and React Testing Library. Browser automation is intentionally excluded because another university group is covering it.

This repository has **workflow source**, not verified GitHub runs. Generate the root lockfile and run actionlint locally before pushing. Use protected branches and required checks once the workflow names have been verified on GitHub.

| #   | Concept                | Where to inspect                                      | Classroom demonstration / state                                                                                                                                                       |
| --- | ---------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Workflow triggers      | `ci.yml`, `reusable-test.yml`, `scheduled-checks.yml` | Compare push, PR, manual, weekly and workflow_call events. Implemented, unverified.                                                                                                   |
| 2   | Parallel jobs          | `ci.yml`                                              | Lint, unit, integration, component and audit start without `needs`. Implemented, unverified.                                                                                          |
| 3   | Dependencies           | `ci.yml`                                              | Quality gate waits for checks; build waits for gate. A failed prerequisite skips downstream jobs. Implemented, unverified.                                                            |
| 4   | Matrix                 | `compatibility.yml`                                   | Node 22/24 and three operating systems; `include`, `exclude`, `max-parallel: 2`, `fail-fast: false`. Implemented, unverified.                                                         |
| 5   | Conditions             | `ci.yml`                                              | `success()`, `failure()`, `always()`, `cancelled()` and branch/event gates. Implemented, unverified.                                                                                  |
| 6   | Manual inputs          | `reusable-test.yml`, API dispatch route               | Choices are allowlisted server side. Backend operator key required. Implemented, unverified.                                                                                          |
| 7   | Caching                | `actions/setup-environment/action.yml`                | npm cache key derives from root lockfile; `npm ci` still installs reproducibly. Blocked by missing lockfile.                                                                          |
| 8   | Artifacts              | CI and integration workflows                          | JSON reports, coverage and frontend builds. Uploads unverified.                                                                                                                       |
| 9   | Secrets / variables    | Azure, runner and attestation workflows               | Configure values in GitHub settings; never put token values in YAML or reports. External configuration required.                                                                      |
| 10  | Reusable workflow      | `reusable-test.yml`                                   | `workflow_call` suite/version inputs and status output. Implemented, unverified.                                                                                                      |
| 11  | Composite action       | `actions/setup-environment/action.yml`                | Shares steps within jobs; unlike a reusable workflow it cannot define its own independent runner job. Implemented, unverified.                                                        |
| 12  | JavaScript action      | `actions/quality-gate/`                               | Bundled toolkit action evaluates actual JSON, reports failed checks and sets outputs. Bundling blocked by npm.                                                                        |
| 13  | Concurrency            | `ci.yml`                                              | New CI cancels older branch/PR CI. No production deployment cancellation is configured.                                                                                               |
| 14  | Service container      | `integration-tests.yml`                               | Linux runner starts healthy PostgreSQL; Vitest query tests a transaction. Implemented, unverified.                                                                                    |
| 15  | Schedule               | `scheduled-checks.yml`, `compatibility.yml`           | Weekly cron uses UTC; GitHub may delay scheduled runs. Implemented, unverified.                                                                                                       |
| 16  | Self-hosted runner     | `self-hosted.yml`                                     | Manual and opt-in; requires isolated disposable Linux runner labelled `qualityflow-isolated`. Never use a personal machine for untrusted PRs. External configuration required.        |
| 17  | Job summary            | Custom action and CI outcome job                      | Markdown summary includes check values and failed/cancelled outcomes. Implemented, unverified.                                                                                        |
| 18  | Environment protection | `oidc-azure.yml`                                      | `staging` environment needs reviewer and branch restrictions configured manually in GitHub, subject to repository plan. External configuration required.                              |
| 19  | OIDC                   | `oidc-azure.yml`                                      | `id-token: write` obtains a short-lived token and signs in to an Azure federated identity; enable variable and tenant/client values first. No cloud login verified.                   |
| 20  | Attestation            | `artifact-attestation.yml`                            | Opt-in build provenance for a frontend archive. Verify with `gh attestation verify qualityflow-frontends.tgz --repo OWNER/REPO` after an actual run. External configuration required. |

## Setup gate

1. With registry access, run `npm install` in the repository root and commit the generated `package-lock.json`. Remove old app-level scaffold lockfiles after checking that `npm ci` succeeds from the root.
2. Install `actionlint` and run `actionlint .github/workflows/*.yml`. Run `npm run build:action`; a generated `dist/index.js` is created within the action before CI calls it.
3. Create a fine-grained token for local monitoring with Actions read permission. Grant Actions write only for dispatch. Configure `.env` locally and keep it ignored.
4. Configure branch rules and required check names after the first verified PR run. Enable staging reviewers and cloud federation only when you have the corresponding GitHub plan and Azure identity.
5. Keep `ENABLE_SELF_HOSTED_DEMO`, `ENABLE_AZURE_OIDC`, and `ENABLE_ATTESTATIONS` disabled until those external services are ready.

## Common errors

- `npm ci` fails without a root lockfile: run `npm install` once with registry access and review the generated lockfile.
- A dependent job is skipped: inspect the failed job listed in `needs`, not the skipped job itself.
- Quality gate reports “missing or malformed”: verify the artifact was generated, uploaded, downloaded and stored at the expected path.
- OIDC Azure login fails: verify the federated subject, audience, tenant, client ID and environment name. Never log the token.
- Self-hosted job stays queued: check registration, online status and all required labels.

**Viva prompts:** How does `needs` differ from parallel jobs? Why does a cache not replace `npm ci`? Why does a composite action differ from `workflow_call`? What does OIDC replace? Why should a required report fail closed?
