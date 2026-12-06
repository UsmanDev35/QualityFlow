const priorities = new Set(['low', 'medium', 'high'])

export function validateTask(input, existing = {}) {
  const errors = {}
  const title = input.title === undefined ? existing.title : input.title
  const priority = input.priority === undefined ? (existing.priority ?? 'medium') : input.priority
  const dueDate = input.dueDate === undefined ? (existing.dueDate ?? null) : input.dueDate
  const completed = input.completed === undefined ? (existing.completed ?? false) : input.completed
  if (typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 100)
    errors.title = 'Title must contain 3 to 100 characters after trimming whitespace.'
  if (!priorities.has(priority)) errors.priority = 'Priority must be low, medium, or high.'
  if (
    dueDate !== null &&
    (typeof dueDate !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(dueDate) ||
      Number.isNaN(Date.parse(`${dueDate}T00:00:00Z`)) ||
      new Date(`${dueDate}T00:00:00Z`).toISOString().slice(0, 10) !== dueDate)
  )
    errors.dueDate = 'Due date must be a valid YYYY-MM-DD date or null.'
  if (typeof completed !== 'boolean') errors.completed = 'Completed must be true or false.'
  return {
    errors,
    value: { title: typeof title === 'string' ? title.trim() : title, priority, dueDate, completed },
  }
}
