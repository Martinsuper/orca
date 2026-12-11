// Fork panels worker: answers `context.get` (workspace.list / project.list are
// worker-only host methods) and runs the todo reminder scheduler over the same
// storage the panels write (`fork-todos.state.v1`).
//
// Residency: the manifest lists an `editor.save.before` hook whose handler
// always passes. That is deliberate — Orca keeps workers of hook-listing
// plugins running while enabled, which is what lets reminders fire while no
// panel is open. The hook itself changes nothing.

const TODOS_STATE_KEY = 'fork-todos.state.v1'
const TICK_MS = 20_000

/** @param {unknown} state */
function collectTodos(state) {
  const todos = []
  const scopes = state && typeof state === 'object' ? state.scopes : null
  if (!scopes || typeof scopes !== 'object') {
    return todos
  }
  for (const scope of Object.values(scopes)) {
    if (scope && Array.isArray(scope.todos)) {
      todos.push(...scope.todos)
    }
  }
  return todos
}

/** Mirrors the old main-process scheduler's eligibility rule exactly. */
function isReminderDue(todo, now) {
  if (
    !todo ||
    todo.done ||
    typeof todo.reminderAt !== 'number' ||
    !Number.isFinite(todo.reminderAt) ||
    todo.reminderAt <= 0 ||
    todo.reminderAt > now
  ) {
    return false
  }
  return !(
    typeof todo.reminderDeliveredAt === 'number' &&
    Number.isFinite(todo.reminderDeliveredAt) &&
    todo.reminderDeliveredAt >= todo.reminderAt
  )
}

async function reconcileReminders(orca) {
  try {
    if ((await orca.settings.get('remindersEnabled')) === false) {
      return
    }
    const state = await orca.storage.get(TODOS_STATE_KEY)
    if (!state || typeof state !== 'object') {
      return
    }
    const now = Date.now()
    const due = collectTodos(state).filter((todo) => isReminderDue(todo, now))
    if (due.length === 0) {
      return
    }
    const deliveredIds = new Set(due.map((todo) => todo.id))
    for (const todo of due) {
      try {
        await orca.host.call('notifications.show', {
          title: 'Task reminder',
          body: String(todo.title ?? '')
        })
      } catch (error) {
        orca.log(`todo reminder notification failed for ${todo.id}: ${String(error)}`)
      }
    }
    // Mark delivered in the stored copy so a restart does not re-fire them.
    const scopes = state.scopes && typeof state.scopes === 'object' ? state.scopes : {}
    for (const scope of Object.values(scopes)) {
      if (scope && Array.isArray(scope.todos)) {
        scope.todos = scope.todos.map((todo) =>
          deliveredIds.has(todo.id) ? { ...todo, reminderDeliveredAt: now } : todo
        )
      }
    }
    await orca.storage.set(TODOS_STATE_KEY, state)
  } catch (error) {
    orca.log(`todo reminder reconcile failed: ${String(error)}`)
  }
}

async function focusedProjectId(orca) {
  try {
    const context = await orca.host.call('workspace.readContext')
    const workspaceId = context?.workspaceId
    if (!workspaceId) {
      return ''
    }
    const listed = await orca.host.call('workspace.list')
    const row = (listed?.workspaces ?? []).find((entry) => entry.id === workspaceId)
    return typeof row?.projectId === 'string' ? row.projectId : ''
  } catch {
    return ''
  }
}

/** @type {import('orca/worker').Activate} */
export default function activate(orca) {
  orca.panels.handle('context.get', async () => {
    let projects = []
    try {
      const listed = await orca.host.call('project.list', {})
      projects = (listed?.projects ?? []).map((project) => ({
        id: String(project.id),
        name: String(project.name ?? project.id),
        kind: project.kind === 'folder' ? 'folder' : 'git',
        hostId: project.hostId ?? null
      }))
    } catch (error) {
      orca.log(`project.list failed: ${String(error)}`)
    }
    return { projects, focusedProjectId: await focusedProjectId(orca) }
  })

  // Residency hook: passes every save through unchanged (see header comment).
  orca.hooks.on('editor.save.before', () => undefined)

  void reconcileReminders(orca)
  const timer = setInterval(() => {
    void reconcileReminders(orca)
  }, TICK_MS)
  // The IPC channel keeps a real worker alive; unref just keeps short-lived
  // hosts (tests) from being kept open by this timer alone.
  timer.unref?.()
  // A panel write may move a reminder earlier than the next tick.
  orca.storage.onDidChange(({ key }) => {
    if (key === TODOS_STATE_KEY) {
      void reconcileReminders(orca)
    }
  })
}
