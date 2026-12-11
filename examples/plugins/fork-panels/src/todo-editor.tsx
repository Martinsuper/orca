import {
  atom,
  Button,
  Card,
  Checkbox,
  Input,
  read,
  Row,
  set,
  Stack,
  Text,
  Textarea,
  update
} from 'orca'
import { emptyTodoForm, formFromTodo, newId, saveTodo, type Todo, type TodoForm } from './model'

const stepDraft = atom('')
const editingId = atom<string | null>(null)
const formError = atom<string | null>(null)
const form = atom<TodoForm>(emptyTodoForm())

export function openTodoEditor(todo: Todo | null): void {
  set(form, todo ? formFromTodo(todo) : emptyTodoForm())
  set(formError, null)
  set(stepDraft, '')
  set(editingId, todo ? todo.id : 'new')
}

function closeEditor(): void {
  set(editingId, null)
  set(formError, null)
}

function patchForm(patch: Partial<TodoForm>): void {
  update(form, (current) => ({ ...current, ...patch }))
}

/** Inline create/edit form for a todo; renders the "new todo" affordance when closed. */
export function TodoEditor({ scopeKey, createListId }: { scopeKey: string; createListId: string }) {
  const editing = read(editingId)
  const currentForm = read(form)
  const error = read(formError)

  if (editing === null) {
    return (
      <Button size="sm" variant="outline" onPress={() => openTodoEditor(null)}>
        New todo with details
      </Button>
    )
  }

  const submitEditor = (): void => {
    try {
      saveTodo(scopeKey, createListId, editing === 'new' ? null : editing, read(form))
      closeEditor()
    } catch (cause) {
      set(formError, cause instanceof Error ? cause.message : String(cause))
    }
  }

  const addStep = (): void => {
    const title = read(stepDraft).trim()
    if (title) {
      patchForm({
        steps: [...read(form).steps, { id: newId(), title, done: false, updatedAt: Date.now() }]
      })
      set(stepDraft, '')
    }
  }

  return (
    <Card title={editing === 'new' ? 'New todo' : 'Edit todo'}>
      <Stack gap="sm">
        <Input
          label="Title"
          value={currentForm.title}
          onChange={(value) => patchForm({ title: value })}
        />
        <Textarea
          label="Note"
          rows={3}
          value={currentForm.note}
          onChange={(value) => patchForm({ note: value })}
        />
        <Input
          label="Due date"
          placeholder="YYYY-MM-DD"
          value={currentForm.dueDate}
          onChange={(value) => patchForm({ dueDate: value })}
        />
        <Input
          label="Reminder"
          placeholder="YYYY-MM-DDTHH:mm"
          value={currentForm.reminderText}
          onChange={(value) => patchForm({ reminderText: value })}
        />
        <Row gap="md">
          <Checkbox
            label="Important"
            checked={currentForm.important}
            onChange={(checked) => patchForm({ important: checked })}
          />
          <Checkbox
            label="My Day"
            checked={currentForm.myDay}
            onChange={(checked) => patchForm({ myDay: checked })}
          />
        </Row>
        <Stack gap="xs">
          <Text weight="medium">Steps</Text>
          {currentForm.steps.map((step) => (
            <Row key={step.id} gap="xs" align="center">
              <Checkbox
                label={step.title}
                checked={step.done}
                onChange={(checked) =>
                  patchForm({
                    steps: currentForm.steps.map((entry) =>
                      entry.id === step.id
                        ? { ...entry, done: checked, updatedAt: Date.now() }
                        : entry
                    )
                  })
                }
              />
              <Button
                size="sm"
                variant="ghost"
                tone="danger"
                onPress={() =>
                  patchForm({ steps: currentForm.steps.filter((entry) => entry.id !== step.id) })
                }
              >
                Remove
              </Button>
            </Row>
          ))}
          <Row gap="xs">
            <Input
              label="New step"
              labelHidden
              placeholder="New step"
              value={read(stepDraft)}
              onChange={(value) => set(stepDraft, value)}
              onSubmit={addStep}
            />
            <Button size="sm" onPress={addStep}>
              Add step
            </Button>
          </Row>
        </Stack>
        {error ? (
          <Text tone="danger" size="sm">
            {error}
          </Text>
        ) : null}
        <Row gap="xs">
          <Button size="sm" onPress={submitEditor}>
            Save
          </Button>
          <Button size="sm" variant="ghost" onPress={closeEditor}>
            Cancel
          </Button>
        </Row>
      </Stack>
    </Card>
  )
}
