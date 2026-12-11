# Fork Panels: Todos & Project Links

Right-sidebar panels for this fork's two custom features, implemented as a
regular Orca plugin so they need **no changes to Orca's own code** and never
conflict with upstream merges.

- **Todos** panel: project-scoped and global scopes, custom lists, smart
  views (My Day / Important / Planned / All / Completed), steps, due dates,
  and reminders.
- **Project Links** panel: per-project and global quick links grouped by
  category folders, with JSON export in the old `orca-project-links` v1
  envelope shape.

## How it works

- Panels are declarative (`ui: "components"`) panels in `src/`.
- All data lives in the plugin's private storage under
  `fork-todos.state.v1` and `fork-links.state.v1` (shared atoms with
  `persist: 'storage'`), keyed by project id (`''` = global).
- The worker (`worker/main.mjs`, trusted-worker) answers `context.get`
  because `workspace.list` / `project.list` are worker-only host methods,
  and runs the reminder scheduler: every 20s (and on storage writes) it
  fires due reminders via `notifications.show` and stamps
  `reminderDeliveredAt`. The manifest lists an `editor.save.before` hook
  that always passes — purely so Orca keeps the worker resident while the
  plugin is enabled, which is what lets reminders fire with no panel open.
- Settings: `remindersEnabled` (this plugin's own setting).

## Behaviour differences from the old built-in panels

- Data is **not** in your Orca profile: profile backup/restore and paired
  or mobile clients do not carry it, and each host (local/SSH) keeps its own
  copy. The old in-profile data (`todosByRepo`, `projectLinksByRepo`, ...)
  is not migrated; it is ignored once the built-in code is removed and stays
  harmlessly in old profile saves.
- Todo scope keys are project ids instead of repo ids, so todos follow the
  project across its worktrees.
- Deleting a todo list moves its todos to the default list instead of
  leaving them visible only in smart views.
- No drag-to-reorder for links (insertion order within a category is kept)
  and no link import (export only); reminders tick at 20-second granularity
  instead of an exact timer.
- Links open through the standard external-link consent flow.

## Develop / install

```sh
# from this repository root
orca plugin validate examples/plugins/fork-panels
orca plugin types examples/plugins/fork-panels
orca plugin dev watch examples/plugins/fork-panels   # load + watch logs (needs approval)
orca plugin check examples/plugins/fork-panels
orca plugin test examples/plugins/fork-panels
```

Install from this folder as a development plugin (`orca plugin dev load
examples/plugins/fork-panels`) or as a regular folder install
(`orca plugin install ./examples/plugins/fork-panels`).
