import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const filename = process.env.QUALITYFLOW_DATA_FILE || join(process.cwd(), 'data', 'tasks.json')
let queue = Promise.resolve()

async function read() {
  try {
    return JSON.parse(await readFile(filename, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
}

async function write(tasks) {
  await mkdir(dirname(filename), { recursive: true })
  const temporary = `${filename}.${process.pid}.tmp`
  await writeFile(temporary, JSON.stringify(tasks, null, 2))
  await rename(temporary, filename)
}

export const listTasks = read
export function updateTasks(operation) {
  const next = queue.then(async () => {
    const tasks = await read()
    const result = operation(tasks)
    await write(tasks)
    return result
  })
  queue = next.catch(() => {})
  return next
}
