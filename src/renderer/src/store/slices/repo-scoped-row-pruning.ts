import type { AppState } from '../types'
import { omitSparsePresetsForRepos } from './worktrees/create/sparse-presets'

/**
 * Drops every repo-scoped row a removed repo owned, so it does not outlive the repo for the whole
 * session. Sparse presets are upstream's map.
 */
export function omitRepoScopedRowsForRepos(
  state: AppState,
  removedRepoIds: Iterable<string>
): Partial<AppState> {
  return {
    ...omitSparsePresetsForRepos(state, removedRepoIds)
  }
}
