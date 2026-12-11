// The panel <-> worker contract, declared once: src/*.tsx and worker/main.mjs both read it.
export {}

declare module 'orca' {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- declaration merging needs an interface
  interface PluginRequests {
    /**
     * The projects Orca knows on this host plus the project of the focused
     * workspace. `workspace.list` / `project.list` are worker-only host
     * methods, so panels ask the worker instead of calling them directly.
     */
    'context.get': {
      input: { refresh: boolean }
      output: {
        projects: { id: string; name: string; kind: 'git' | 'folder'; hostId: string | null }[]
        focusedProjectId: string
      }
    }
  }
}
