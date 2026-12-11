// @vitest-environment happy-dom
import React, { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('./PlantUmlBlock', () => ({
  default: ({ content }: { content: string }) => <div data-testid="plantuml-diagram">{content}</div>
}))

import { MarkdownPreviewAnnotationContext } from './markdown-preview/review/markdown-preview-annotation-context'
import { useMarkdownPreviewComponents } from './markdown-preview/render-tree/use-markdown-preview-components'

const annotations = {
  wrapAnnotatedBlock: (_tagName: string, _node: unknown, rendered: React.ReactNode) => rendered
} as never

function PreviewCodeBlock(): React.JSX.Element {
  const { components } = useMarkdownPreviewComponents({
    foundation: {} as never,
    viewport: {} as never,
    filePath: '/repo/diagram.md'
  })
  if (!components.code || !components.pre) {
    return <div />
  }
  const code = (
    components.code as (props: { className: string; children: string }) => React.JSX.Element
  )({
    className: 'language-plantuml',
    children: '@startuml\nAlice -> Bob\n@enduml'
  })
  return (
    <>
      {(
        components.pre as (props: {
          node?: unknown
          children: React.JSX.Element
        }) => React.JSX.Element
      )({
        node: {
          type: 'element',
          tagName: 'pre',
          properties: {},
          children: [
            {
              type: 'element',
              tagName: 'code',
              properties: { className: ['language-plantuml'] },
              children: []
            }
          ]
        } as never,
        children: code
      })}
    </>
  )
}

describe('useMarkdownPreviewComponents PlantUML fences', () => {
  let container: HTMLDivElement
  let root: Root

  afterEach(() => {
    act(() => root?.unmount())
    container?.remove()
  })

  it('renders a PlantUML fence without wrapping the diagram in a pre element', () => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)

    act(() =>
      root.render(
        <MarkdownPreviewAnnotationContext.Provider value={annotations}>
          <PreviewCodeBlock />
        </MarkdownPreviewAnnotationContext.Provider>
      )
    )

    expect(container.querySelector('[data-testid="plantuml-diagram"]')?.textContent).toBe(
      '@startuml\nAlice -> Bob\n@enduml'
    )
    expect(container.querySelector('pre')).toBeNull()
  })
})
