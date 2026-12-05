import { writeFileSync } from 'node:fs'

writeFileSync('.github/actions/quality-gate/dist/package.json', '{"type":"module"}\n')
