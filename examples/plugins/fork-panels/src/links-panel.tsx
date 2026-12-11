import {
  atom,
  Button,
  Card,
  EmptyState,
  Heading,
  Input,
  Link,
  on,
  read,
  Row,
  Select,
  set,
  Stack,
  Text,
  update,
  host,
  type PanelContext
} from 'orca'
import type {} from './protocol'
import {
  linksState,
  linksUi,
  loadContext,
  projectNameFor,
  resolveScopeKey,
  type ProjectLink
} from './model'
import {
  addLinkFolder,
  compareLinks,
  readLinksScope,
  removeLinkFolder,
  removeProjectLink,
  saveProjectLink,
  type LinkForm
} from './links-model'

const editingId = atom<string | null>(null)
const formError = atom<string | null>(null)
const folderDraft = atom('')
const form = atom<LinkForm>({ name: '', url: '', category: '' })

function openEditor(link: ProjectLink | null): void {
  set(
    form,
    link
      ? { name: link.name, url: link.url, category: link.category }
      : { name: '', url: '', category: '' }
  )
  set(formError, null)
  set(editingId, link ? link.id : 'new')
}

function closeEditor(): void {
  set(editingId, null)
  set(formError, null)
}

function patchForm(patch: Partial<LinkForm>): void {
  update(form, (current) => ({ ...current, ...patch }))
}

async function exportLinks(links: ProjectLink[], folders: string[]): Promise<void> {
  const envelope = {
    kind: 'orca-project-links',
    schemaVersion: 1,
    exportedAt: Date.now(),
    links: links.map((link) => ({
      name: link.name,
      url: link.url,
      category: link.category,
      order: link.order
    })),
    folders
  }
  await host.call('files.saveAs', {
    suggestedName: 'project-links.json',
    mimeType: 'application/json',
    data: JSON.stringify(envelope, null, 2)
  })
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

export default function LinksPanel() {
  const ui = read(linksUi)
  const scopeKey = resolveScopeKey(ui.scope)
  const editing = read(editingId)
  const currentForm = read(form)
  const error = read(formError)

  const scopeSelect = (
    <Select
      label="Scope"
      labelHidden
      value={ui.scope}
      options={[
        { value: 'project', label: 'Project' },
        { value: 'global', label: 'Global' }
      ]}
      onChange={(scope) => set(linksUi, { scope: scope as typeof ui.scope })}
    />
  )

  if (scopeKey === null) {
    return (
      <Stack gap="md">
        <Row justify="between">
          <Heading>Project Links</Heading>
          {scopeSelect}
        </Row>
        <EmptyState
          title="No project focused"
          description="Open a project workspace to see its links, or switch the scope to Global."
        />
      </Stack>
    )
  }

  const scopeData = readLinksScope(read(linksState), scopeKey)
  const categories = [
    ...new Set([...scopeData.folders, ...scopeData.links.map((link) => link.category)])
  ].sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)))

  const submitEditor = (): void => {
    try {
      saveProjectLink(scopeKey, editing === 'new' ? null : editing, read(form))
      closeEditor()
    } catch (cause) {
      set(formError, cause instanceof Error ? cause.message : String(cause))
    }
  }

  return (
    <Stack gap="md">
      <Row justify="between">
        <Heading>Project Links</Heading>
        <Button
          size="sm"
          variant="ghost"
          onPress={() =>
            void exportLinks(scopeData.links, scopeData.folders).catch(() => undefined)
          }
        >
          Export
        </Button>
      </Row>
      <Row justify="between">
        <Text muted size="sm">
          {ui.scope === 'global' ? 'Global' : `Project: ${projectNameFor(scopeKey)}`}
        </Text>
        {scopeSelect}
      </Row>
      <Text muted size="sm">
        Stored in this plugin, not in your Orca profile backup. Create or edit below; click a name
        to open it.
      </Text>

      {editing !== null ? (
        <Card title={editing === 'new' ? 'New link' : 'Edit link'}>
          <Stack gap="sm">
            <Input
              label="Name"
              value={currentForm.name}
              onChange={(value) => patchForm({ name: value })}
            />
            <Input
              label="URL"
              placeholder="example.com"
              value={currentForm.url}
              onChange={(value) => patchForm({ url: value })}
            />
            <Input
              label="Category (folder)"
              placeholder="Docs"
              value={currentForm.category}
              onChange={(value) => patchForm({ category: value })}
            />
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
      ) : (
        <Button size="sm" variant="outline" onPress={() => openEditor(null)}>
          New link
        </Button>
      )}

      <Row gap="xs">
        <Input
          label="New folder"
          labelHidden
          placeholder="New folder"
          value={read(folderDraft)}
          onChange={(value) => set(folderDraft, value)}
          onSubmit={() => {
            addLinkFolder(scopeKey, read(folderDraft))
            set(folderDraft, '')
          }}
        />
        <Button
          size="sm"
          onPress={() => {
            addLinkFolder(scopeKey, read(folderDraft))
            set(folderDraft, '')
          }}
        >
          Add folder
        </Button>
      </Row>

      {scopeData.links.length === 0 && scopeData.folders.length === 0 ? (
        <EmptyState title="No links yet" description="Add your first quick link above." />
      ) : (
        categories.map((category) => {
          const inCategory = scopeData.links
            .filter((link) => link.category === category)
            .sort(compareLinks)
          const declared = scopeData.folders.includes(category)
          return (
            <Stack key={category || '(uncategorized)'} gap="xs">
              <Row justify="between">
                <Heading level={3}>{category === '' ? 'Uncategorized' : category}</Heading>
                {declared ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    tone="danger"
                    onPress={() => removeLinkFolder(scopeKey, category)}
                  >
                    Delete folder
                  </Button>
                ) : null}
              </Row>
              {inCategory.map((link) => (
                <Row key={link.id} gap="xs" align="center">
                  <Link href={link.url}>{link.name}</Link>
                  <Button size="sm" variant="ghost" onPress={() => openEditor(link)}>
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    tone="danger"
                    onPress={() => removeProjectLink(scopeKey, link.id)}
                  >
                    Delete
                  </Button>
                </Row>
              ))}
            </Stack>
          )
        })
      )}
    </Stack>
  )
}
