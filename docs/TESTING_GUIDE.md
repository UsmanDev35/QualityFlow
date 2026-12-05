# QualityFlow Testing Guide

QualityFlow uses Vitest, Supertest and React Testing Library for automated unit, API integration and component tests. Browser automation is outside this project's scope.

| Level           | Command                    | Coverage                                                                                                  |
| --------------- | -------------------------- | --------------------------------------------------------------------------------------------------------- |
| Unit            | `npm run test:unit`        | Runtime validation, positive/negative cases, boundaries and pipeline rules                                |
| API integration | `npm run test:integration` | Express routes, validation, persistence and isolated PostgreSQL query                                     |
| Component       | `npm run test:component`   | React Task Manager form and interactions in jsdom                                                         |
| Full suite      | `npm test`                 | All configured Vitest suites                                                                              |
| Coverage        | `npm run test:coverage`    | V8 statement, branch, function and line coverage; each threshold is 80% for the configured task validator |
| Quality gate    | `npm run quality:check`    | Requires valid test, coverage, lint, audit and build reports                                              |

The PostgreSQL integration test uses `TEST_DATABASE_URL` and should target a disposable database or CI service container. Never point it at a shared or production database.

The Task Manager component suite also checks the GitHub Pages build mode: it must display the static preview label, disable task creation and make no API request. Ordinary local mode continues to use the Express API for CRUD. The Pages site cannot be used for an end-to-end CRUD demonstration.

Positive tests check accepted data. Negative tests check rejection of malformed data. Boundary tests exercise exact size and date limits. Unit tests isolate validation logic; API tests exercise routes and persistence; component tests exercise UI behavior. Coverage records executed code paths and does not prove correctness by itself.

For a failure demonstration, work in a disposable branch: alter a validation boundary and run its focused test, then restore the intended behavior. For pipeline cycle detection, introduce a dependency cycle in the builder; the YAML generator rejects it. Missing quality reports must cause the quality gate to fail closed.
