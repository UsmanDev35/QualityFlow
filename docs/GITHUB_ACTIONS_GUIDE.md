# GitHub Actions classroom guide

The project demonstrates CI, quality gates and an opt-in static deployment. Read the files under `.github/workflows/` beside the live GitHub Actions run; source code alone is not evidence of a successful run. CI run `47494080542` passed all eight jobs and matrix run `47494579388` passed five OS/Node combinations. New local changes still need a new approved push and run.

## Main CI: `.github/workflows/ci.yml`

| Stage           | How to explain it                                                                                                                                                      |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Triggers        | Push to `main` or `develop` for configured source paths, PR to `main`, or manual dispatch.                                                                             |
| Parallel checks | Lint, unit/coverage, PostgreSQL integration, React component tests and npm audit run independently.                                                                    |
| Quality gate    | `needs` waits for all checks. The bundled custom action evaluates their real reports and the configured 80% validator coverage threshold; missing reports fail closed. |
| Build           | Runs only after the quality gate succeeds and uploads both frontend builds as an artifact.                                                                             |
| Summary         | Shows job outcomes, including failures and cancellation. CI concurrency cancels superseded runs.                                                                       |

The shared `reusable-test.yml` defines entire test jobs. The `setup-environment` composite action shares checkout-adjacent Node/npm setup steps within a job. These are distinct from the custom JavaScript quality-gate action. The lockfile makes `npm ci` reproducible; caching speeds downloads but never replaces installation. PostgreSQL runs as an isolated service container during integration tests.

## Compatibility and security

`compatibility.yml` demonstrates Ubuntu, Windows and macOS with Node 22 and 24. Windows 22 is excluded; Ubuntu 24 is included as the primary combination. `fail-fast: false` lets other combinations finish, and `max-parallel: 2` limits concurrency. Manual and scheduled triggers are configured. The separate scheduled checks use npm audit and existing security/quality tools. Gitleaks checks staged changes locally; Dependabot proposes dependency updates. Keep tokens in server-side `.env` or GitHub-managed secrets, never in Vite variables or workflow outputs.

Optional self-hosted runner, Azure OIDC and attestation workflows are present for illustration but remain disabled by unset variables. They are outside the required demonstration and must not block CI.

## Deployment: `.github/workflows/deploy-pages.yml`

A completed, successful `QualityFlow CI` run on this repository's `main` branch can start the Pages workflow. Its jobs require `ENABLE_PAGES_DEPLOYMENT=true`, which must remain unset until approved. The workflow builds the Task Manager frontend at `/QualityFlow/`, uploads a Pages artifact, then reports the deployed URL. A manual CI dispatch on `main` can initiate the same guarded sequence. A failed quality gate or build prevents deployment. GitHub Pages itself requires `pages: write` and `id-token: write` permissions in the deploy job; this is GitHub Pages authentication, not an Azure integration.

The Pages result is a **static UI preview**. It cannot call the locally running Express API, perform CRUD, or host the dashboard. Run the three applications locally for the full demo. See [GitHub setup](GITHUB_SETUP.md) for the exact approval and enablement steps.

## Suggested presentation

1. Show a PR's independent CI checks and explain why the quality gate waits for all five.
2. Open a real run to inspect its jobs, steps, runners, artifacts and summary in GitHub and the local dashboard.
3. Use React Flow to create a dependent build job and an OS/Node matrix, then display the generated YAML and a cycle validation error.
4. Show the quality-gate report and 80% configured validator threshold, plus Husky, Commitlint, Gitleaks, CODEOWNERS and the PR template.
5. Explain the opt-in Pages workflow and why its public static preview cannot edit tasks. Show a deployment URL only after GitHub confirms a successful deployment.
