# QualityFlow implementation status

## Dashboard usability update (6 December 2026)

Workflow run details now expand immediately below the selected run, with jobs, steps, runners and artifacts in the same table context. The detail button reports its expanded state and closes the row when clicked again. The dashboard now has an accessible light/dark toggle; the chosen palette is saved locally and applies to navigation, cards, forms, tables and the pipeline builder. Focused dashboard tests passed 4/4, ESLint passed and the dashboard production build passed. An in-app browser could not reach the local dev server from this session, so final visual verification in the user's running dashboard remains a manual check. No remote workflow or repository setting was changed.

The remaining sections summarize verification through 5 December 2026. Earlier first-push notes, removed Playwright work and historical environment failures have been consolidated here.

## Project scope

Three npm workspace applications: a React/Vite dashboard, an Express API and a React/Vite Task Manager. React Flow builds and validates workflow YAML. Local API routes serve Task Manager CRUD, quality reports and GitHub run information; workflow dispatch, rerun and cancellation require an operator key. The root `.env` is ignored and contains local credentials; it must never be copied to the frontend or committed. Vitest, Supertest, React Testing Library, ESLint, Prettier, Husky, Commitlint, Gitleaks, npm audit, the custom quality gate and an 80% measured validator coverage policy remain in scope. Playwright is intentionally excluded.

## Verified evidence

| Area                                | Actual result                                                                                                                                                                                                                                                         |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| First committed CI                  | Commit `a1de641`: [run 47494080542](https://github.com/UsmanDev35/QualityFlow/actions/runs/47494080542), eight jobs passed, four artifacts uploaded. Custom quality action bundled and ran under Node 24.                                                             |
| Hosted compatibility                | [Run 47494579388](https://github.com/UsmanDev35/QualityFlow/actions/runs/47494579388): Ubuntu 22/24, Windows 24 and macOS 22/24 passed; Windows 22 excluded intentionally.                                                                                            |
| Isolated PostgreSQL, local security | The user previously verified PostgreSQL integration (three passed), the full suite (13 passed, none skipped with the database available), audit/Gitleaks/Trivy with zero findings, and actionlint in normal PowerShell. These are local results, not new remote runs. |
| Dashboard and builder, local        | API, builder and dashboard mock-backed tests passed earlier; React Flow is the active builder. Generated example YAML was accepted by actionlint. The existing quality report endpoint returned passing test, coverage, lint and security statuses.                   |
| API authorization, local            | Missing/incorrect operator keys returned HTTP 403. A configured key reached input validation and returned HTTP 400 for an invalid workflow ID. No workflow was dispatched.                                                                                            |

The prior handover's combined focused run passed 12/14 while other build and lint processes were running; two dashboard tests hit a five-second timeout. Rerunning that file alone passed 3/3. Its unit run passed 11/11, and lint, formatting and both frontend builds passed. No implementation defect was confirmed by those timeouts. See the final verification section below for results of the new changes.

## Work prepared locally; not yet committed

- Dashboard/API monitoring and operator-protected controls, plus completed React Flow pipeline builder, remain in the uncommitted worktree. Repository runs, jobs, steps and artifacts are sourced from GitHub when the API is connected. The local `.env` was recognized, but this Codex environment received HTTP 500 with request ID `UNKNOWN` for `GET /repos/UsmanDev35/QualityFlow`; live authenticated data could not be verified here. In normal PowerShell check `/api/github/connection` while the API is listening at port 5000.
- `.github/CODEOWNERS` and the existing PR template provide simple review ownership. Six Husky hooks remain: pre-commit, commit-msg, pre-push, post-commit, post-merge and post-checkout. Repository branch rules are not yet configured remotely.
- `.github/workflows/deploy-pages.yml` prepares a GitHub Pages deployment of the Task Manager. It follows only a successful main-branch CI run from this repository and stays skipped until `ENABLE_PAGES_DEPLOYMENT=true` is explicitly set in GitHub. It builds the exact CI-tested commit with Vite base `/QualityFlow/`, uploads a Pages artifact and reports the deployment URL. The published frontend is labelled static: local Express tasks are unavailable and creation is disabled. The local dashboard and API are not deployed.
- Existing optional Azure OIDC, attestation and self-hosted runner workflows remain disabled behind their own variables and are outside the required project scope. GitHub Pages itself requires its own `id-token: write` permission in its deployment job.

## Final verification of the local changes

- Final ESLint and Prettier checks passed. `actionlint` accepted all workflows after a YAML quoting correction; `git diff --check` passed and `.env` is untracked.
- The Pages-mode Task Manager build succeeded. Its HTML pointed to `/QualityFlow/assets/`, its JavaScript contained the static-preview label and its component test verified no API request or task creation.
- The refreshed full `npm run test:report` passed **21 tests**, with **one PostgreSQL test skipped** because this Codex session had no isolated test database. Coverage of the configured task validator was **100% statements, branches, functions and lines**, exceeding the 80% policy. The user's earlier isolated PostgreSQL verification remains valid for the older commit; it has not been repeated here.
- `npm run build:action` bundled the custom Node 24 action; `npm run test:action` passed **3/3** execution tests. Both normal frontend builds passed after the fixes; the Pages-mode build again confirmed `/QualityFlow/` asset paths.
- The initial `npm run quality:check` failed closed: a dashboard test hit the five-second timeout during concurrent full-suite execution; the test's realistic multi-action interaction now has a 15-second timeout and passed in the refreshed full suite. The added frontend initially produced two lint findings, corrected in source. This restricted session also could not resolve `registry.npmjs.org`, so the fresh npm audit report was unavailable. The previous user's normal PowerShell audit result was zero vulnerabilities; **a new normal-terminal `npm run quality:check` is still required for these changes**. A failing or missing audit report is never counted as a pass.
- The previous remote CI and matrix runs verify commit `a1de641`, not these uncommitted changes. No Pages deployment, commit, push or remote settings change occurred in this phase.

## Remaining approvals and limitations

1. Obtain approval before committing or pushing the current worktree. Inspect the staged paths and run Gitleaks against staged changes first. A new CI run must pass before describing the new commit as remotely verified.
2. Obtain separate approval before enabling GitHub Pages, setting `ENABLE_PAGES_DEPLOYMENT=true`, deploying or changing branch rules. Configure a simple main-branch PR requirement and the real CI quality-gate/build check names only after reviewing GitHub settings.
3. GitHub Pages cannot serve Express or local task data. Full CRUD, dashboard GitHub monitoring and workflow controls require the locally running API and the user's configured GitHub token. No deployment has been performed in this completion phase.

## Task title validation demonstration (7 December 2026)

The Task Manager now checks the trimmed title length before making a create or update request. Titles must contain 3 to 100 characters after trimming whitespace; the API validator enforces the same rule. The form shows a specific inline error for whitespace-only or out-of-range titles. Unit, API integration and component tests cover the behavior. Local verification passed: unit tests 11/11; API integration tests 2/2 with the optional PostgreSQL service test skipped because `TEST_DATABASE_URL` was not configured; Task Manager component tests 4/4; ESLint, changed-file Prettier checks, both frontend builds and `git diff --check` passed. The changes are uncommitted on `feature/task-validation-demo`; no remote workflow was triggered. The PostgreSQL 17 service test is configured in the PR CI reusable workflow and should run there.
