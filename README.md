# QualityFlow

Software Quality Engineering classroom project. This repository contains an API, a dashboard, and a Task Manager used as a real testing target.

## How the project fits together

| Part                                | Purpose                                                                                                                                                       |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard (React, Vite, React Flow) | Visual pipeline builder and real GitHub workflow, run, job, artifact and quality views.                                                                       |
| API (Express, Octokit)              | Local Task Manager CRUD, local quality reports, GitHub reads and operator-protected workflow controls. Tokens stay on the server.                             |
| Task Manager (React, Vite)          | A real local API testing target. GitHub Pages publishes only a clearly labelled static frontend preview.                                                      |
| GitHub Actions                      | Parallel lint, unit/coverage, integration, component and audit jobs; a required quality gate; build artifacts; optional Pages deployment after successful CI. |

The Pages site cannot run Express, store tasks, or access your local API. Demonstrate live Task Manager CRUD and workflow controls with the three local applications.

## Windows PowerShell setup

Open **`D:\QualityFlow\QualityFlow`** in VS Code. Run commands there, not in its parent `D:\QualityFlow`.

```powershell
cd D:\QualityFlow\QualityFlow
node --version
npm --version
npm install
npm run dev
```

If `node` reports that no nvm version is active, run `nvm list` and `nvm use 24` after installing Node 24, or use a working Node installation. On this machine `C:\Program Files\nodejs\node.exe` is Node 24.13.0; add `C:\Program Files\nodejs` to your PowerShell session's `PATH` when the nvm shim takes precedence:

```powershell
$env:PATH='C:\Program Files\nodejs;'+$env:PATH
node --version
npm install
npm run dev
```

The dashboard is at <http://127.0.0.1:5173>, the Task Manager at <http://127.0.0.1:5174>, and the API health endpoint at <http://127.0.0.1:5000/api/health>. Each Vite app proxies `/api` to the backend. Data lives in the ignored `data/tasks.json` file. To run services individually: `npm run dev:api`, `npm run dev:dashboard`, `npm run dev:demo`.

## Current checks

After installing dependencies from the root lockfile, run `npm run lint`, `npm run format:check`, `npm test`, `npm run test:coverage`, `npm run build:action`, `npm run build`, and `npm run quality:check`. Testing uses Vitest, Supertest and React Testing Library; browser automation is outside this project's scope. See [testing guide](docs/TESTING_GUIDE.md), [GitHub Actions guide](docs/GITHUB_ACTIONS_GUIDE.md), and [implementation status](docs/IMPLEMENTATION_STATUS.md).

### Connect the dashboard to GitHub

1. In GitHub, create a **fine-grained personal access token** under **Settings → Developer settings → Personal access tokens → Fine-grained tokens**. Limit it to the QualityFlow repository. For dashboard monitoring, grant repository **Actions: Read**, **Contents: Read**, and **Deployments: Read**; repository metadata access is included automatically. Add **Actions: Read and write** only if you will dispatch workflows, rerun jobs, or cancel runs. Do not grant unrelated permissions.
2. From the repository root in PowerShell, create the ignored local config and open it:

   ```powershell
   if (-not (Test-Path .env)) { Copy-Item .env.example .env }
   code .env
   ```

3. Set these values in `.env` (do not add `VITE_` to secret variables):

   ```dotenv
   PORT=5000
   GITHUB_TOKEN=<paste-the-token-locally>
   GITHUB_OWNER=UsmanDev35
   GITHUB_REPO=QualityFlow
   QUALITYFLOW_OPERATOR_KEY=<unique-random-value-at-least-16-characters>
   MIN_COVERAGE=80
   ```

   `GITHUB_TOKEN`, `GITHUB_OWNER`, and `GITHUB_REPO` are required for live GitHub reads. `QUALITYFLOW_OPERATOR_KEY` is only required for dispatch, rerun, and cancellation; leave it blank for monitoring-only use. `PORT` defaults to `5000` and `MIN_COVERAGE` to `80`. Generate an operator key locally with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` and paste its output into `.env`. `QUALITYFLOW_REPO_PATH` is optional; set it to `D:\QualityFlow\QualityFlow` only if the API is started with a working directory outside this repository. `GITHUB_WEBHOOK_SECRET` is unused by the current API and can remain blank.

4. Save `.env`, then start the API and frontends from the repository root:

   ```powershell
   npm run dev
   ```

   Open <http://127.0.0.1:5173> for the dashboard and <http://127.0.0.1:5174> for the Task Manager. The API binds to loopback at port 5000. To check the API and GitHub connection without printing the token, run:

   ```powershell
   Invoke-RestMethod http://127.0.0.1:5000/api/health
   Invoke-RestMethod http://127.0.0.1:5000/api/github/connection
   ```

   Restart the API after changing `.env`. The dashboard submits the operator key only with a dispatch/rerun/cancel request and does not persist it. Without Actions write permission, GitHub will reject those mutations; do not use them if you configured a read-only token. `.env` is ignored by Git; never commit it, put credentials in frontend code, share the token, or include it in screenshots or logs.

Install the Gitleaks CLI separately before making commits; the pre-commit hook blocks when it is unavailable. `npm install` activates Husky via `prepare`. Git hooks are local and can be bypassed; configure required CI status checks in GitHub. The dashboard distinguishes observed GitHub runs from the educational pipeline map.

## Demonstration and delivery

1. Start the three local apps with `npm run dev`; create, edit, complete and delete a task at port 5174.
2. Open the dashboard at port 5173. Inspect the GitHub connection, real CI runs, jobs, steps, runners, artifacts and report statuses. Create a pipeline with two dependent jobs and a Node/OS matrix; preview its YAML without dispatching it.
3. Show `.github/workflows/ci.yml`: independent checks run in parallel; the quality gate waits for them; the production build waits for the gate. The compatibility workflow demonstrates OS and Node matrices.
4. Show Husky's commit and push checks, a pull request template, CODEOWNERS and the GitHub branch rule. Review a PR's required CI results before merging.
5. After separate approval, enable the Pages source and repository variable described in [GitHub setup](docs/GITHUB_SETUP.md). A successful main-branch CI run then publishes the Task Manager static preview. The local API remains local.

Deployment is opt-in and currently unverified remotely. See [GitHub Actions guide](docs/GITHUB_ACTIONS_GUIDE.md) for workflow concepts and [implementation status](docs/IMPLEMENTATION_STATUS.md) for actual results and remaining limitations.
