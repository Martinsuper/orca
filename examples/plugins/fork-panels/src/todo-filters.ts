import type { Todo, TodoNav } from './model'

export function todayLocalDate(): string {
  const date = new Date()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function isOverdue(dueDate: string | undefined, done: boolean): boolean {
  return !done && dueDate !== undefined && dueDate !== '' && dueDate < todayLocalDate()
}

/** Ported ordering: overdue first, then earliest due date, then most recently updated. */
export function compareTodosForView(left: Todo, right: Todo): number {
  const leftOverdue = isOverdue(left.dueDate, left.done)
  const rightOverdue = isOverdue(right.dueDate, right.done)
  if (leftOverdue !== rightOverdue) {
    return leftOverdue ? -1 : 1
  }
  if (left.dueDate && right.dueDate && left.dueDate !== right.dueDate) {
    return left.dueDate < right.dueDate ? -1 : 1
  }
  if (left.dueDate && !right.dueDate) {
    return -1
  }
  if (!left.dueDate && right.dueDate) {
    return 1
  }
  return right.updatedAt - left.updatedAt
}

export function filterTodos(todos: Todo[], nav: TodoNav): Todo[] {
  if (nav.kind === 'list') {
    return todos
      .filter((todo) => todo.listId === nav.listId && !todo.done)
      .sort(compareTodosForView)
  }
  switch (nav.view) {
    case 'my-day': {
      const today = todayLocalDate()
      return todos
        .filter((todo) => !todo.done && todo.myDayDate === today)
        .sort(compareTodosForView)
    }
    case 'important':
      return todos.filter((todo) => !todo.done && todo.important).sort(compareTodosForView)
    case 'planned':
      return todos.filter((todo) => !todo.done && todo.dueDate).sort(compareTodosForView)
    case 'completed':
      return todos.filter((todo) => todo.done).sort(compareTodosForView)
    case 'all':
      return todos.filter((todo) => !todo.done).sort(compareTodosForView)
  }
}
