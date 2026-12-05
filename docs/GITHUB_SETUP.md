# GitHub setup and release checklist

The repository is `UsmanDev35/QualityFlow` on `main`. CI commit `a1de641` passed all eight jobs in run `47494080542`; the compatibility matrix passed in run `47494579388`. Those runs verify the committed version. New dashboard and Pages changes remain local until a separately approved commit and push.

## Local GitHub connection

Keep the existing root `.env` ignored. On the API machine set `GITHUB_TOKEN`, `GITHUB_OWNER=UsmanDev35`, `GITHUB_REPO=QualityFlow`, `PORT=5000`, `MIN_COVERAGE=80` and a random `QUALITYFLOW_OPERATOR_KEY` of at least 16 characters. Give a fine-grained token access only to QualityFlow: Actions read, Contents read and Deployments read for monitoring; Actions read/write is needed for dispatch, rerun and cancel. The dashboard never needs the token in Vite variables. Restart the API when `.env` changes. `gh auth status` checks CLI authentication, which is separate from the API's token.

```powershell
cd D:\QualityFlow\QualityFlow
npm run dev
Invoke-RestMethod http://127.0.0.1:5000/api/health
Invoke-RestMethod http://127.0.0.1:5000/api/github/connection
```

The dashboard is `http://127.0.0.1:5173` and the Task Manager is `http://127.0.0.1:5174`. If `/api/github/connection` fails in the normal PowerShell terminal, confirm the API process is listening at port 5000 and restart it after editing `.env`. Keep all secrets out of screenshots and support messages.

## Git hooks and pull requests

`npm install` enables Husky. Pre-commit checks staged secrets with Gitleaks and formats/lints staged files; commit-msg uses Commitlint; pre-push runs unit tests. The post-commit, post-merge and post-checkout hooks report local events. Do not bypass these hooks. Use a conventional commit such as `feat: prepare Task Manager Pages deployment`.

The existing PR template asks for verification and secret review. `.github/CODEOWNERS` names the repository owner for review. Work on a topic branch, push that branch after approval, and open a PR into `main`; do not merge until required CI checks pass. Never merge Dependabot PRs automatically. The GitHub CLI can inspect and, **after approval**, create a PR (`gh pr create`) or configure branch rules through `gh api`. No remote governance changes have been made for this project completion phase.

With sufficient repository administration permission, `gh api` can also change the Pages source and the Actions repository variable. All three settings are remote changes; the GitHub Settings screens below are the simpler path for this project. Token creation and entering the ignored local `.env` values remain actions for the repository owner. No automation in this document applies settings without your approval.

### Main branch rule (manual approval required)

In **Settings → Rules → Rulesets**, create a branch ruleset for `main`. Require a pull request before merging and require status checks from the real `QualityFlow CI` run. Select the exact check names shown by GitHub for **quality-gate** and **build**: build depends on the gate, and the gate depends on lint, unit/coverage, integration, component and security. Require at least one approval only if another authorized reviewer can provide it; otherwise a sole owner could lock themselves out. Enable the rule after reviewing its effect on current branch permissions. GitHub CLI can manage rulesets with `gh api`, but using the Settings UI is simpler and is an explicit remote settings change that needs your approval.

## Task Manager deployment (separate approval required)

The new `.github/workflows/deploy-pages.yml` waits for a successful `QualityFlow CI` run on `main` from this repository. The build and deploy jobs remain **skipped by default** because the repository variable `ENABLE_PAGES_DEPLOYMENT` is unset. Manually dispatching **QualityFlow CI** on `main` is the controlled way to request another deployment once enabled. The workflow checks out the exact CI-tested commit, builds the Task Manager with Vite base `/QualityFlow/`, uploads the Pages artifact, then publishes the URL in the GitHub Pages environment and job summary. GitHub Pages requires its deploy job to hold `pages: write` and `id-token: write`; this permission is for Pages itself and does not enable the optional Azure OIDC example.

When you approve activation, go to **Settings → Pages → Build and deployment → Source: GitHub Actions**. Then go to **Settings → Secrets and variables → Actions → Variables** and set `ENABLE_PAGES_DEPLOYMENT=true`. These two remote settings and any deployment must be approved separately. A subsequent successful main-branch CI run triggers publishing. The expected URL, **only after a successful deployment**, is `https://usmandev35.github.io/QualityFlow/`; use the run's reported `page_url` as the authoritative URL.

**Pages hosts static frontend files only.** The published page explicitly says live tasks and editing need the local Express API; it sends no task requests and disables task creation. The local dashboard and API stay local, and no credentials are uploaded. Do not represent the Pages preview as live CRUD.

## Before committing and after pushing

```powershell
git status --short
git diff --check
npm run lint
npm run format:check
npm test
npm run test:coverage
npm run build:action
npm run build
npm run quality:check
actionlint
git add -A
git diff --cached --check
git diff --cached --stat
git diff --cached --name-only
gitleaks git --staged --redact --no-banner
```

Confirm `.env`, `data/`, reports, generated `dist/` and local credentials are absent from the staged paths. Obtain approval before `git commit` or `git push`. After a future push, `gh run list --workflow ci.yml --limit 5` and `gh run view <RUN_ID>` can inspect the new remote CI; only then can this release be described as remotely verified. The optional Azure OIDC, self-hosted runner and attestation workflows remain variable gated and outside this project's required scope.
