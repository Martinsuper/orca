// Guards fork-only integrations against being dropped by upstream merges.
// Run after any rebase/merge (pnpm check:fork-integrations): fails with a list
// of missing guard points when a refactor or merge resolution deleted them.
// Todo/project-links are NOT guarded here: they live in the fork-panels plugin
// (examples/plugins/fork-panels), which upstream merges cannot touch.
const { existsSync, readFileSync } = require('node:fs')
const { join } = require('node:path')

const repoRoot = join(__dirname, '..', '..')

/** (existingFilePart, marker/raw, reason) — file must exist; when raw is false the file must contain the marker. */
const contracts = [
  {
    file: 'src/renderer/src/components/editor/PlantUmlBlock.tsx',
    marker: 'window.api.plantuml',
    raw: false,
    why: 'fork feature: local plantuml.jar rendering'
  },
  {
    file: 'src/renderer/src/components/editor/markdown-preview/render-tree/use-markdown-preview-components.tsx',
    marker: 'language-plantuml',
    raw: false,
    why: 'markdown preview renders ```plantuml fences'
  },
  {
    file: 'src/renderer/src/components/editor/rich-markdown/code-blocks/RichMarkdownCodeBlock.tsx',
    marker: 'PlantUmlBlock',
    raw: false,
    why: 'rich editor renders plantuml previews under the editable source'
  },
  {
    file: 'src/renderer/src/components/comment-markdown/comment-markdown-code-renderers.tsx',
    marker: 'isPlantumlFence',
    raw: false,
    why: 'sidebar comments render ```plantuml fences'
  },
  {
    file: 'src/renderer/src/assets/markdown-preview.css',
    marker: 'plantuml-block--rendered',
    raw: false,
    why: 'plantuml diagram container styles'
  },
  {
    file: 'src/preload/api/plantuml-bridge.ts',
    marker: 'plantuml:render',
    raw: false,
    why: 'preload bridge to the main-process renderer'
  },
  {
    file: 'src/preload/api-types.ts',
    marker: 'plantuml: {',
    raw: false,
    why: 'preload api contract'
  },
  {
    file: 'src/preload/index.ts',
    marker: 'plantumlApi',
    raw: false,
    why: 'preload wiring'
  },
  {
    file: 'src/main/ipc/plantuml.ts',
    marker: 'plantuml:render',
    raw: false,
    why: 'main-process java -jar renderer'
  },
  {
    file: 'src/main/ipc/register-core-handlers/register-core-handlers.ts',
    marker: 'registerPlantumlHandlers',
    raw: false,
    why: 'main-process handler registration'
  },
  {
    file: 'src/shared/global-settings-fork-fields.ts',
    marker: 'plantumlJarPath',
    raw: false,
    why: 'settings persistence for the jar path'
  },
  {
    file: 'src/shared/settings/global-settings-base.ts',
    marker: 'GlobalSettingsForkFields',
    raw: false,
    why: 'fork settings fields composed into GlobalSettingsBase'
  },
  {
    file: 'src/main/ipc/shell/shell-pick-jar-handler.ts',
    marker: 'pickJarFile',
    raw: false,
    why: 'settings jar picker handler'
  },
  {
    file: 'src/main/ipc/shell/shell.ts',
    marker: 'registerShellPickJarFileHandler',
    raw: false,
    why: 'jar picker handler registration'
  },
  {
    file: 'src/renderer/src/components/settings/PlantumlJarPathSetting.tsx',
    marker: 'pickJarFile',
    raw: false,
    why: 'jar path setting UI'
  },
  {
    file: 'src/renderer/src/components/settings/editor/GeneralEditorSettingsSection.tsx',
    marker: 'PlantumlJarPathSetting',
    raw: false,
    why: 'jar path setting mounted in the Markdown group'
  },
  {
    file: 'examples/plugins/fork-panels/orca-plugin.json',
    marker: '"id": "fork-panels"',
    raw: false,
    why: 'fork-only todo/project-links panels ship as a plugin'
  },
  {
    file: 'examples/plugins/fork-panels/worker/main.mjs',
    marker: 'context.get',
    raw: false,
    why: 'fork-panels worker contract (context + reminders)'
  }
]

const failures = []
for (const { file, marker, raw, why } of contracts) {
  const path = join(repoRoot, file)
  if (!existsSync(path)) {
    failures.push(`MISSING FILE ${file} (${why})`)
    continue
  }
  if (!raw && marker && !readFileSync(path, 'utf8').includes(marker)) {
    failures.push(`MISSING WIRING ${file} does not contain ${JSON.stringify(marker)} (${why})`)
  }
}

if (failures.length > 0) {
  console.error(`[check:fork-integrations] ${failures.length} fork integration(s) broken:`)
  for (const failure of failures) {
    console.error(`  - ${failure}`)
  }
  process.exit(1)
}
console.log('[check:fork-integrations] OK — all fork integrations intact')
