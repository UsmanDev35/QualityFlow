import { writeFileSync } from 'node:fs'

writeFileSync('.github/actions/quality-gate/dist/package.json', '{"type":"commonjs"}\n')
