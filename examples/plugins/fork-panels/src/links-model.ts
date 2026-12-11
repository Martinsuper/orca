import { update } from 'orca'
import { linksState, newId, type LinksScopeData, type LinksState, type ProjectLink } from './model'

export function readLinksScope(state: LinksState, scopeKey: string): LinksScopeData {
  return state.scopes[scopeKey] ?? { links: [], folders: [] }
}

function updateLinksScope(scopeKey: string, fn: (scope: LinksScopeData) => LinksScopeData): void {
  update(linksState, (state) => {
    const current = state.scopes[scopeKey] ?? { links: [], folders: [] }
    return { scopes: { ...state.scopes, [scopeKey]: fn(current) } }
  })
}

const LINK_NAME_MAX_LENGTH = 80
const LINK_CATEGORY_MAX_LENGTH = 40
const LINK_URL_MAX_LENGTH = 2048

export function normalizeLinkUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim()
  if (!trimmed) {
    throw new Error('Link URL is required.')
  }
  const withProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  let parsed: URL
  try {
    parsed = new URL(withProtocol)
  } catch {
    throw new Error('Link URL is invalid.')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https links are allowed.')
  }
  if (parsed.href.length > LINK_URL_MAX_LENGTH) {
    throw new Error('Link URL is too long.')
  }
  return parsed.href
}

export function compareLinks(left: ProjectLink, right: ProjectLink): number {
  const leftOrder = left.order ?? Number.POSITIVE_INFINITY
  const rightOrder = right.order ?? Number.POSITIVE_INFINITY
  if (leftOrder !== rightOrder) {
    return leftOrder - rightOrder
  }
  return left.name.localeCompare(right.name)
}

export type LinkForm = { name: string; url: string; category: string }

export function saveProjectLink(
  scopeKey: string,
  existingId: string | null,
  form: LinkForm
): ProjectLink {
  const name = form.name.trim()
  if (!name) {
    throw new Error('Link name is required.')
  }
  if (name.length > LINK_NAME_MAX_LENGTH) {
    throw new Error('Link name is too long.')
  }
  const category = form.category.trim()
  if (category.length > LINK_CATEGORY_MAX_LENGTH) {
    throw new Error('Link category is too long.')
  }
  const url = normalizeLinkUrl(form.url)
  const now = Date.now()
  let saved: ProjectLink | null = null
  updateLinksScope(scopeKey, (scope) => {
    const existing = existingId ? scope.links.find((link) => link.id === existingId) : undefined
    const sameCategory = scope.links.filter(
      (link) => link.category === category && link.id !== existing?.id
    )
    const order =
      existing?.order ??
      (sameCategory.length === 0
        ? 0
        : Math.max(...sameCategory.map((link) => link.order ?? -1)) + 1)
    saved = {
      id: existing?.id ?? newId(),
      scopeKey,
      name,
      url,
      category,
      order,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now
    }
    const links = existing
      ? scope.links.map((link) => (link.id === saved!.id ? saved! : link))
      : [...scope.links, saved!]
    const folders =
      category !== '' && !scope.folders.includes(category)
        ? [...scope.folders, category]
        : scope.folders
    return { links, folders }
  })
  return saved!
}

export function removeProjectLink(scopeKey: string, linkId: string): void {
  updateLinksScope(scopeKey, (scope) => ({
    ...scope,
    links: scope.links.filter((link) => link.id !== linkId)
  }))
}

export function addLinkFolder(scopeKey: string, path: string): void {
  const trimmed = path.trim()
  if (!trimmed || trimmed.length > LINK_CATEGORY_MAX_LENGTH) {
    return
  }
  updateLinksScope(scopeKey, (scope) =>
    scope.folders.includes(trimmed) ? scope : { ...scope, folders: [...scope.folders, trimmed] }
  )
}

/** Removes the declared empty-folder entry; links in that category stay and keep grouping by category. */
export function removeLinkFolder(scopeKey: string, path: string): void {
  updateLinksScope(scopeKey, (scope) => ({
    ...scope,
    folders: scope.folders.filter((folder) => folder !== path)
  }))
}
