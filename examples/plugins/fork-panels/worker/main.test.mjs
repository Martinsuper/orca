// Worker logic tests with a plain in-memory stand-in for the `orca` object:
// no Orca app or host is involved. Run with `orca plugin test .`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import activate from './main.mjs'

const STATE_KEY = 'fork-todos.state.v1'

function makeOrca({ storage = {}, settings = {} } = {}) {
  const handlers = new Map()
  const calls = []
  const storageSubscribers = []
  const orca = {
    panels: {
      handle: (name, handler) => handlers.set(name, handler)
    },
    hooks: { on: () => {} },
    storage: {
      get: async (key) => storage[key] ?? null,
      set: async (key, value) => {
        storage[key] = value
      },
      onDidChange: (handler) => storageSubscribers.push(handler)
    },
    settings: {
      get: async (key) => settings[key]
    },
    host: {
      call: async (method, params) => {
        calls.push({ method, params })
        if (method === 'workspace.readContext') {
          return { workspaceId: 'ws-1', branch: 'main', displayName: 'Demo', terminals: [] }
        }
        if (method === 'workspace.list') {
          return { workspaces: [{ id: 'ws-1', projectId: 'proj-1' }], truncated: false }
        }
        if (method === 'project.list') {
          return { projects: [{ id: 'proj-1', name: 'Demo', kind: 'git', hostId: 'local' }] }
        }
        if (method === 'notifications.show') {
          return { delivered: true }
        }
        throw new Error(`unexpected host method ${method}`)
      }
    },
    log: () => {}
  }
  return { orca, handlers, calls, storageSubscribers, storage }
}

async function flush() {
  for (let i = 0; i < 5; i++) {
    await new Promise((resolve) => setImmediate(resolve))
  }
}

function todo(overrides) {
  return {
    id: 'todo-1',
    scopeKey: 'proj-1',
    title: 'Ship it',
    note: '',
    done: false,
    createdAt: 1,
    updatedAt: 1,
    listId: 'default',
    important: false,
    steps: [],
    reminderAt: Date.now() - 1000,
    ...overrides
  }
}

test('context.get maps projects and resolves the focused project', async () => {
  const { orca, handlers } = makeOrca()
  activate(orca)
  const handler = handlers.get('context.get')
  assert.ok(handler, 'context.get handler registered')
  const result = await handler({ refresh: true })
  assert.deepEqual(result, {
    projects: [{ id: 'proj-1', name: 'Demo', kind: 'git', hostId: 'local' }],
    focusedProjectId: 'proj-1'
  })
})

test('a due reminder fires once and is stamped delivered', async () => {
  const state = { scopes: { 'proj-1': { todos: [todo({})], lists: [] } } }
  const { orca, calls, storage } = makeOrca({ storage: { [STATE_KEY]: state } })
  activate(orca)
  await flush()
  const notifications = calls.filter((call) => call.method === 'notifications.show')
  assert.equal(notifications.length, 1)
  assert.deepEqual(notifications[0].params, { title: 'Task reminder', body: 'Ship it' })
  const stamped = storage[STATE_KEY].scopes['proj-1'].todos[0]
  assert.ok(typeof stamped.reminderDeliveredAt === 'number')
  assert.ok(stamped.reminderDeliveredAt >= stamped.reminderAt)
})

test('already-delivered, future and done reminders do not fire', async () => {
  const now = Date.now()
  const state = {
    scopes: {
      'proj-1': {
        todos: [
          todo({ id: 'delivered', reminderAt: now - 5000, reminderDeliveredAt: now - 4000 }),
          todo({ id: 'future', reminderAt: now + 60_000 }),
          todo({ id: 'done', done: true, reminderAt: now - 5000 })
        ],
        lists: []
      }
    }
  }
  const { orca, calls } = makeOrca({ storage: { [STATE_KEY]: state } })
  activate(orca)
  await flush()
  assert.equal(calls.filter((call) => call.method === 'notifications.show').length, 0)
})

test('remindersEnabled=false suppresses notifications', async () => {
  const state = { scopes: { '': { todos: [todo({ scopeKey: '' })], lists: [] } } }
  const { orca, calls } = makeOrca({
    storage: { [STATE_KEY]: state },
    settings: { remindersEnabled: false }
  })
  activate(orca)
  await flush()
  assert.equal(calls.filter((call) => call.method === 'notifications.show').length, 0)
})
