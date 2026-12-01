# GitHub setup for QualityFlow

The user's PowerShell checks on 1 December 2026 passed audit, Gitleaks, Trivy, actionlint, quality gate, coverage, full tests and isolated PostgreSQL integration. No GitHub Actions run has yet been observed. The root lockfile is the workspace lockfile; redundant app scaffold lockfiles have been removed.

Before the first commit, review staged paths, run `gitleaks git --staged --redact --no-banner`, and allow the Husky hooks to execute. The optional OIDC, attestation and self-hosted runner workflows are manually dispatched and variable-gated; the release verification workflow requires a published release or manual dispatch. None is triggered by the first push. The `QualityFlow CI` workflow is triggered by a push to `main` when its path filter matches project files.

QualityFlow is on the `main` branch and uses the existing `origin` remote. Local verification is not the same as a GitHub Actions run; configure repository access and then verify the first run in Actions.

## Before the first push

1. In VS Code, open `D:\QualityFlow\QualityFlow` and confirm `git status`, `git remote -v`, and `git branch --show-current`.
2. Confirm `package-lock.json` is tracked with the project and `npm ci` succeeds from the root.
3. Review all changed files and ensure `.env`, credentials, `node_modules`, local task data and generated reports are not staged.
4. Install Gitleaks and actionlint locally and run the repository's secret check and workflow validation.
5. Run `npm run lint`, `npm run format:check`, `npm test`, `npm run test:coverage`, `npm run build:action`, and `npm run build`.

## Repository configuration

- Enable GitHub Actions for the repository.
- Add collaborators by their actual GitHub usernames; do not guess names.
- After the first successful workflow run, protect `main` with a ruleset or branch protection rule. Require pull requests, appropriate approvals, and the exact required CI check names shown by GitHub.
- Configure a `staging` environment with reviewers only if using the Azure OIDC example. Keep opt-in variables disabled until Azure federation is ready.
- Keep `ENABLE_SELF_HOSTED_DEMO`, `ENABLE_AZURE_OIDC`, and `ENABLE_ATTESTATIONS` unset/false until their external prerequisites exist.
- Dependabot is defined in `.github/dependabot.yml`; verify its alerts and update PRs in repository settings.

## Local dashboard GitHub connection

Copy `.env.example` to the repository root `.env` and configure `GITHUB_TOKEN`, `GITHUB_OWNER`, `GITHUB_REPO`, and `QUALITYFLOW_OPERATOR_KEY`. Use a fine-grained token scoped to this repository. Grant Actions read permission for monitoring; add Actions write only if you intend to use dispatch/rerun/cancel. Never put the token in frontend variables or commit `.env`.

## Optional integrations

- Self-hosted execution requires a disposable isolated runner labelled `qualityflow-isolated`. Do not expose it to untrusted pull requests.
- Azure OIDC requires federated credentials matching the repository, workflow and `staging` environment, plus the documented repository variables.
- Artifact attestations require GitHub permissions and platform support. Verify an attestation only after an actual workflow produces it.
- GitHub Pages deployment is not configured. No staging or production deployment is active.

## First Actions run

### Local tools and isolated database check

From PowerShell in the project root, install the three missing CLIs with WinGet, restart the terminal, and run:

```powershell
winget install --id Gitleaks.Gitleaks --exact
winget install --id rhysd.actionlint --exact
winget install --id AquaSecurity.Trivy --exact
gitleaks version
actionlint -version
trivy --version
actionlint
gitleaks dir . --redact --no-banner
trivy fs --scanners vuln,secret .
```

The pre-commit hook uses `gitleaks git --staged --redact --no-banner`; run it only after staging the intended files. Trivy needs network access to fetch its vulnerability database. Use a dedicated container name and port for the database test:

```powershell
$qfContainer = 'qualityflow-pg-test-55439'
docker run --name $qfContainer -e POSTGRES_DB=qualityflow_test -e POSTGRES_USER=qualityflow -e POSTGRES_PASSWORD=local_test_only -p 127.0.0.1:55439:5432 -d postgres:17
for ($attempt = 0; $attempt -lt 30; $attempt++) { docker exec $qfContainer pg_isready -U qualityflow -d qualityflow_test; if ($LASTEXITCODE -eq 0) { break }; Start-Sleep -Seconds 1 }
if ($LASTEXITCODE -ne 0) { throw 'Test database did not become ready.' }
$env:TEST_DATABASE_URL = 'postgresql://qualityflow:local_test_only@127.0.0.1:55439/qualityflow_test'
npm run test:integration
Remove-Item Env:TEST_DATABASE_URL
docker stop $qfContainer
docker rm $qfContainer
```

Use the cleanup commands only for the dedicated container created above. `npm run quality:check` requires registry access and fails closed if the audit report cannot be obtained.

The first workflow execution requires a user-approved commit and push. Afterward, open Actions, inspect the `QualityFlow CI` run and each job, verify downloaded report/build artifacts, and only then configure required check names. Workflow source alone does not prove remote execution.
