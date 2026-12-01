# QualityFlow working conventions

- Repository root: `D:\QualityFlow\QualityFlow`. Maintain one npm workspace root and three applications under `apps/`.
- Use JavaScript and JSX, ES modules, Express for the API, React and Vite for the frontends. Keep API and persistence concerns out of React components.
- Bind local services to loopback. Keep tokens on the server. Validate all untrusted inputs before changing data or invoking tools.
- Dashboard values must come from real integrations or be explicitly labelled educational examples. Never claim unverified GitHub runs or deployments.
- Add meaningful tests for behavior and boundary conditions. Document verification results and blockers in `docs/IMPLEMENTATION_STATUS.md`.
- Keep implementation understandable to students: explain workflows, Git hooks, tests and quality gates beside the feature they demonstrate.
