import { atom, plugin, read, set, update } from 'orca'
import type {} from './protocol'
import { todayLocalDate } from './todo-filters'

export type TodoStep = { id: string; title: string; done: boolean; updatedAt: number }

export type Todo = {
  id: string
  /** Scope key this todo belongs to: '' for global, otherwise a project id. Kept in sync with its scope. */
  scopeKey: string
  title: string
  note: string
  done: boolean
  completedAt?: number
  createdAt: number
  updatedAt: number
  listId: string
  important: boolean
  /** ISO date `YYYY-MM-DD` or undefined. */
  dueDate?: string
  /** Epoch-ms reminder time, or undefined. */
  reminderAt?: number
  /** Epoch-ms when the reminder last fired; the worker scheduler owns this. */
  reminderDeliveredAt?: number
  /** Local `YYYY-MM-DD` when the task was added to My Day. */
  myDayDate?: string
  steps: TodoStep[]
}

export type TodoList = {
  id: string
  scopeKey: string
  title: string
  createdAt: number
  updatedAt: number
}

export type ProjectLink = {
  id: string
  scopeKey: string
  name: string
  url: string
  category: string
  /** Manual sort order within a category (ascending). Missing sorts last, by name. */
  order?: number
  createdAt: number
  updatedAt: number
}

export type TodoScopeData = { todos: Todo[]; lists: TodoList[] }
export type TodosState = { scopes: Record<string, TodoScopeData> }
export type LinksScopeData = { links: ProjectLink[]; folders: string[] }
export type LinksState = { scopes: Record<string, LinksScopeData> }

export type ScopeSelection = 'project' | 'global'
export type TodoSmartView = 'my-day' | 'important' | 'planned' | 'all' | 'completed'
export type TodoNav = { kind: 'smart-view'; view: TodoSmartView } | { kind: 'list'; listId: string }

export const DEFAULT_TODO_LIST_ID = 'default'
export const GLOBAL_SCOPE_KEY = ''

const DEFAULT_TODO_LIST_TITLE = 'Tasks'

/** The full todo state, shared by both panels and read by the worker's reminder scheduler. */
export const todosState = atom<TodosState>(
  'fork-todos.state.v1',
  { scopes: {} },
  { persist: 'storage' }
)
/** The full links state, shared by both panels. */
export const linksState = atom<LinksState>(
  'fork-links.state.v1',
  { scopes: {} },
  { persist: 'storage' }
)

export type PluginProject = {
  id: string
  name: string
  kind: 'git' | 'folder'
  hostId: string | null
}
export const projectsAtom = atom<PluginProject[]>([])
export const focusedProjectAtom = atom<string>('')

export type TodosUi = { scope: ScopeSelection; navByScopeKey: Record<string, TodoNav> }
export const todosUi = atom<TodosUi>(
  'fork-todos.ui.v1',
  { scope: 'project', navByScopeKey: {} },
  { persist: 'storage' }
)
export const linksUi = atom<{ scope: ScopeSelection }>(
  'fork-links.ui.v1',
  { scope: 'project' },
  { persist: 'storage' }
)

export function newId(): string {
  const cryptoObject = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObject && typeof cryptoObject.randomUUID === 'function') {
    return cryptoObject.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/** The scope key a scope selection resolves to right now; '' means global, null means "no project focused". */
export function resolveScopeKey(scope: ScopeSelection): string | null {
  if (scope === 'global') {
    return GLOBAL_SCOPE_KEY
  }
  const focused = read(focusedProjectAtom)
  return focused === '' ? null : focused
}

export function projectNameFor(scopeKey: string): string {
  return read(projectsAtom).find((project) => project.id === scopeKey)?.name ?? scopeKey
}

/** Asks the worker for the project list + focused project (worker-only host methods). */
export async function loadContext(): Promise<void> {
  const context = await plugin.request('context.get', { refresh: true })
  set(projectsAtom, context.projects)
  set(focusedProjectAtom, context.focusedProjectId)
}

export function makeDefaultTodoList(scopeKey: string, now: number): TodoList {
  return {
    id: DEFAULT_TODO_LIST_ID,
    scopeKey,
    title: DEFAULT_TODO_LIST_TITLE,
    createdAt: now,
    updatedAt: now
  }
}

/** Read-side scope view: a missing scope reads as just the default list, without writing back. */
export function readTodosScope(state: TodosState, scopeKey: string): TodoScopeData {
  const scope = state.scopes[scopeKey]
  if (!scope) {
    return { todos: [], lists: [makeDefaultTodoList(scopeKey, 0)] }
  }
  const lists =
    scope.lists.length === 0
      ? [makeDefaultTodoList(scopeKey, 0)]
      : scope.lists.some((list) => list.id === DEFAULT_TODO_LIST_ID)
        ? scope.lists
        : [makeDefaultTodoList(scopeKey, 0), ...scope.lists]
  return { todos: scope.todos, lists }
}

/** Write-side scope transform: guarantees the scope and its default list exist before applying fn. */
function updateTodosScope(scopeKey: string, fn: (scope: TodoScopeData) => TodoScopeData): void {
  update(todosState, (state) => {
    const now = Date.now()
    const current = state.scopes[scopeKey] ?? {
      todos: [],
      lists: [makeDefaultTodoList(scopeKey, now)]
    }
    const lists = current.lists.some((list) => list.id === DEFAULT_TODO_LIST_ID)
      ? current.lists
      : [makeDefaultTodoList(scopeKey, now), ...current.lists]
    const next = fn({ todos: current.todos, lists })
    return { scopes: { ...state.scopes, [scopeKey]: next } }
  })
}

export type TodoForm = {
  title: string
  note: string
  important: boolean
  dueDate: string
  /** Local datetime text `YYYY-MM-DDTHH:mm`, empty for no reminder. */
  reminderText: string
  myDay: boolean
  steps: TodoStep[]
}

export function formFromTodo(todo: Todo): TodoForm {
  return {
    title: todo.title,
    note: todo.note,
    important: todo.important,
    dueDate: todo.dueDate ?? '',
    reminderText: todo.reminderAt ? toLocalDatetimeText(todo.reminderAt) : '',
    myDay: todo.myDayDate === todayLocalDate(),
    steps: todo.steps.map((step) => ({ ...step }))
  }
}

export function emptyTodoForm(): TodoForm {
  return {
    title: '',
    note: '',
    important: false,
    dueDate: '',
    reminderText: '',
    myDay: false,
    steps: []
  }
}

/** Formats epoch-ms as local `YYYY-MM-DDTHH:mm` text for the reminder input. */
export function toLocalDatetimeText(epochMs: number): string {
  const date = new Date(epochMs)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}T${hours}:${minutes}`
}

/** Parses `YYYY-MM-DD` or empty text; returns undefined for empty, throws on malformed input. */
export function parseDueDate(text: string): string | undefined {
  const trimmed = text.trim()
  if (trimmed === '') {
    return undefined
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new Error('Due date must be YYYY-MM-DD (or empty).')
  }
  return trimmed
}

/** Parses local datetime text to epoch-ms; throws on malformed input. */
export function parseReminderText(text: string): number | undefined {
  const trimmed = text.trim()
  if (trimmed === '') {
    return undefined
  }
  const parsed = Date.parse(trimmed)
  if (!Number.isFinite(parsed)) {
    throw new Error('Reminder must look like YYYY-MM-DDTHH:mm (or be empty).')
  }
  return parsed
}

export function saveTodo(
  scopeKey: string,
  listId: string,
  existingId: string | null,
  form: TodoForm
): Todo {
  const now = Date.now()
  const title = form.title.trim()
  if (!title) {
    throw new Error('Title is required.')
  }
  const dueDate = parseDueDate(form.dueDate)
  const reminderAt = parseReminderText(form.reminderText)
  let saved: Todo | null = null
  updateTodosScope(scopeKey, (scope) => {
    const existing = existingId ? scope.todos.find((todo) => todo.id === existingId) : undefined
    saved = {
      id: existing?.id ?? newId(),
      scopeKey,
      title,
      note: form.note,
      done: existing?.done ?? false,
      completedAt: existing?.completedAt,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      listId: existing?.listId ?? listId,
      important: form.important,
      dueDate,
      reminderAt,
      reminderDeliveredAt:
        reminderAt === existing?.reminderAt ? existing?.reminderDeliveredAt : undefined,
      myDayDate: form.myDay ? todayLocalDate() : undefined,
      steps: form.steps
    }
    const todos = existing
      ? scope.todos.map((todo) => (todo.id === saved!.id ? saved! : todo))
      : [...scope.todos, saved!]
    return { ...scope, todos }
  })
  return saved!
}

export function toggleTodoDone(scopeKey: string, todoId: string, done: boolean): void {
  const now = Date.now()
  updateTodosScope(scopeKey, (scope) => ({
    ...scope,
    todos: scope.todos.map((todo) =>
      todo.id === todoId
        ? { ...todo, done, completedAt: done ? now : undefined, updatedAt: now }
        : todo
    )
  }))
}

export function removeTodo(scopeKey: string, todoId: string): void {
  updateTodosScope(scopeKey, (scope) => ({
    ...scope,
    todos: scope.todos.filter((todo) => todo.id !== todoId)
  }))
}

export function saveTodoList(scopeKey: string, title: string): void {
  const trimmed = title.trim()
  if (!trimmed) {
    return
  }
  const now = Date.now()
  updateTodosScope(scopeKey, (scope) => ({
    ...scope,
    lists: [
      ...scope.lists,
      { id: newId(), scopeKey, title: trimmed, createdAt: now, updatedAt: now }
    ]
  }))
}

/** Deleting a list moves its todos to the default list; the default list itself cannot be deleted. */
export function removeTodoList(scopeKey: string, listId: string): void {
  if (listId === DEFAULT_TODO_LIST_ID) {
    return
  }
  updateTodosScope(scopeKey, (scope) => ({
    lists: scope.lists.filter((list) => list.id !== listId),
    todos: scope.todos.map((todo) =>
      todo.listId === listId
        ? { ...todo, listId: DEFAULT_TODO_LIST_ID, updatedAt: Date.now() }
        : todo
    )
  }))
}
