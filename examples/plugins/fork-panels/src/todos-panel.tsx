import {
  atom,
  Badge,
  Button,
  Checkbox,
  EmptyState,
  Heading,
  Input,
  on,
  read,
  Row,
  Select,
  set,
  Stack,
  Text,
  update,
  type PanelContext
} from 'orca'
import type {} from './protocol'
import {
  DEFAULT_TODO_LIST_ID,
  emptyTodoForm,
  loadContext,
  projectNameFor,
  readTodosScope,
  removeTodo,
  removeTodoList,
  resolveScopeKey,
  saveTodo,
  saveTodoList,
  todosState,
  todosUi,
  toggleTodoDone,
  type TodoNav,
  type TodoSmartView
} from './model'
import { filterTodos, isOverdue, todayLocalDate } from './todo-filters'
import { openTodoEditor, TodoEditor } from './todo-editor'

const draftTitle = atom('')
const newListTitle = atom('')

const SMART_VIEWS: { view: TodoSmartView; label: string }[] = [
  { view: 'my-day', label: 'My Day' },
  { view: 'important', label: 'Important' },
  { view: 'planned', label: 'Planned' },
  { view: 'all', label: 'All' },
  { view: 'completed', label: 'Completed' }
]

function setNav(scopeKey: string, nav: TodoNav): void {
  update(todosUi, (ui) => ({ ...ui, navByScopeKey: { ...ui.navByScopeKey, [scopeKey]: nav } }))
}

/** Runs once before the first render: keeps project context fresh when the focused workspace changes. */
export function setup(ctx: PanelContext): void {
  ctx.subscriptions.push(
    on('workspace.changed', () => {
      void loadContext().catch(() => undefined)
    })
  )
  void loadContext().catch(() => undefined)
}

export default function TodosPanel() {
  const ui = read(todosUi)
  const scopeKey = resolveScopeKey(ui.scope)
  const draft = read(draftTitle)

  const scopeSelect = (
    <Select
      label="Scope"
      labelHidden
      value={ui.scope}
      options={[
        { value: 'project', label: 'Project' },
        { value: 'global', label: 'Global' }
      ]}
      onChange={(scope) =>
        update(todosUi, (current) => ({ ...current, scope: scope as typeof ui.scope }))
      }
    />
  )

  if (scopeKey === null) {
    return (
      <Stack gap="md">
        <Row justify="between">
          <Heading>Todos</Heading>
          {scopeSelect}
        </Row>
        <EmptyState
          title="No project focused"
          description="Open a project workspace to see its todos, or switch the scope to Global."
        />
      </Stack>
    )
  }

  const scopeData = readTodosScope(read(todosState), scopeKey)
  const nav: TodoNav = ui.navByScopeKey[scopeKey] ?? { kind: 'smart-view', view: 'all' }
  const visible = filterTodos(scopeData.todos, nav)
  const openCount = scopeData.todos.filter((todo) => !todo.done).length
  const createListId = nav.kind === 'list' ? nav.listId : DEFAULT_TODO_LIST_ID
  const today = todayLocalDate()

  const submitQuickAdd = (): void => {
    const title = read(draftTitle).trim()
    if (!title) {
      return
    }
    saveTodo(scopeKey, createListId, null, { ...emptyTodoForm(), title })
    set(draftTitle, '')
  }

  return (
    <Stack gap="md">
      <Row justify="between">
        <Heading>Todos</Heading>
        <Badge tone={openCount > 0 ? 'accent' : 'neutral'}>{`${openCount} open`}</Badge>
      </Row>
      <Row justify="between">
        <Text muted size="sm">
          {ui.scope === 'global' ? 'Global' : `Project: ${projectNameFor(scopeKey)}`}
        </Text>
        {scopeSelect}
      </Row>

      <Row gap="xs" wrap>
        {SMART_VIEWS.map(({ view, label }) => (
          <Button
            key={view}
            size="sm"
            variant={nav.kind === 'smart-view' && nav.view === view ? 'solid' : 'ghost'}
            onPress={() => setNav(scopeKey, { kind: 'smart-view', view })}
          >
            {label}
          </Button>
        ))}
      </Row>

      <Stack gap="xs">
        <Heading level={3}>Lists</Heading>
        {scopeData.lists.map((list) => (
          <Button
            key={list.id}
            size="sm"
            variant={nav.kind === 'list' && nav.listId === list.id ? 'solid' : 'ghost'}
            onPress={() => setNav(scopeKey, { kind: 'list', listId: list.id })}
          >
            {list.title}
          </Button>
        ))}
        <Row gap="xs">
          <Input
            label="New list title"
            labelHidden
            placeholder="New list"
            value={read(newListTitle)}
            onChange={(value) => set(newListTitle, value)}
            onSubmit={() => {
              saveTodoList(scopeKey, read(newListTitle))
              set(newListTitle, '')
            }}
          />
          <Button
            size="sm"
            onPress={() => {
              saveTodoList(scopeKey, read(newListTitle))
              set(newListTitle, '')
            }}
          >
            Add list
          </Button>
        </Row>
        {nav.kind === 'list' && nav.listId !== DEFAULT_TODO_LIST_ID ? (
          <Button
            size="sm"
            variant="ghost"
            tone="danger"
            onPress={() => {
              removeTodoList(scopeKey, nav.listId)
              setNav(scopeKey, { kind: 'smart-view', view: 'all' })
            }}
          >
            Delete this list
          </Button>
        ) : null}
      </Stack>

      <Row gap="xs">
        <Input
          label="New todo"
          labelHidden
          placeholder="Add a todo and press Enter"
          value={draft}
          onChange={(value) => set(draftTitle, value)}
          onSubmit={submitQuickAdd}
        />
        <Button size="sm" onPress={submitQuickAdd}>
          Add
        </Button>
      </Row>

      <TodoEditor scopeKey={scopeKey} createListId={createListId} />

      {visible.length === 0 ? (
        <EmptyState
          title="Nothing here"
          description={
            nav.kind === 'smart-view' && nav.view === 'completed'
              ? 'Completed todos will show up here.'
              : 'Add a todo above to get started.'
          }
        />
      ) : (
        <Stack gap="sm">
          {visible.map((todo) => (
            <Stack key={todo.id} gap="xs">
              <Row gap="xs" align="center">
                <Checkbox
                  label={todo.title}
                  checked={todo.done}
                  onChange={(checked) => toggleTodoDone(scopeKey, todo.id, checked)}
                />
                {todo.important && !todo.done ? <Badge tone="accent">Important</Badge> : null}
                {todo.myDayDate === today && !todo.done ? <Badge>My Day</Badge> : null}
                {todo.dueDate ? (
                  <Badge tone={isOverdue(todo.dueDate, todo.done) ? 'warning' : 'neutral'}>
                    {todo.dueDate}
                  </Badge>
                ) : null}
              </Row>
              {todo.note ? (
                <Text muted size="sm">
                  {todo.note}
                </Text>
              ) : null}
              {todo.steps.length > 0 ? (
                <Text muted size="sm">
                  {`${todo.steps.filter((step) => step.done).length}/${todo.steps.length} steps`}
                </Text>
              ) : null}
              <Row gap="xs">
                <Button size="sm" variant="ghost" onPress={() => openTodoEditor(todo)}>
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  tone="danger"
                  onPress={() => removeTodo(scopeKey, todo.id)}
                >
                  Delete
                </Button>
              </Row>
            </Stack>
          ))}
        </Stack>
      )}
    </Stack>
  )
}
