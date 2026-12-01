# QualityFlow

Software Quality Engineering classroom project. This repository contains an API, a dashboard, and a Task Manager used as a real testing target.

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

For local GitHub integration, copy `.env.example` to `.env` and fill `GITHUB_TOKEN`, `GITHUB_OWNER`, `GITHUB_REPO`, and a unique `QUALITYFLOW_OPERATOR_KEY` of at least 16 characters. The API reads `.env` when started with its npm script. Use a fine-grained token with repository Actions read access for monitoring and Actions write access only if you intend to dispatch workflows. The dashboard asks for the operator key at the moment of dispatch and does not persist it. Never put credentials in frontend code or commit `.env`. No GitHub request has been verified in this environment.

Install the Gitleaks CLI separately before making commits; the pre-commit hook blocks when it is unavailable. `npm install` activates Husky via `prepare`. Git hooks are local and can be bypassed; configure required CI status checks in GitHub. The dashboard distinguishes observed GitHub runs from the educational pipeline map.
