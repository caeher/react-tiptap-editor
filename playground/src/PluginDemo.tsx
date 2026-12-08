import { useMemo, useState, type ComponentType } from 'react'
import { Node } from '@tiptap/core'
import type { EditorPlugin, PluginMarkdownCodec } from '@caeher/react-tiptap-editor'
import { createRendererLoader } from '@caeher/react-tiptap-editor'
import { ContentEditorPreview, Editor } from '@caeher/react-tiptap-editor'

const DemoInline = Node.create({
  name: 'playgroundDemoInline',
  inline: true,
  group: 'inline',
  atom: true,
  addAttributes() { return { value: { default: '' } } },
  parseHTML() {
    return [{ tag: 'span[data-playground-demo]', getAttrs: (element) => ({ value: (element as HTMLElement).getAttribute('data-value') ?? '' }) }]
  },
  renderHTML({ node }) {
    return ['span', { 'data-playground-demo': '', 'data-value': String(node.attrs.value), 'aria-label': 'Demo plugin token' }, `Plugin: ${String(node.attrs.value)}`]
  },
})

const inlineCodec: PluginMarkdownCodec = {
  name: 'playgroundDemoInline',
  tokenize(source, context) {
    const match = /^\[\[([^\]]+)\]\]/.exec(source.slice(context.offset))
    if (!match) return null
    return { source: match[0], start: context.offset, end: context.offset + match[0].length, value: match[1] }
  },
  parse(token) { return { type: 'playgroundDemoInline', attrs: { value: token.value } } },
  serialize(node) { return `[[${String(node.attrs?.value ?? '')}]]` },
}

const demoPlugin: EditorPlugin = {
  apiVersion: 1,
  id: 'demo',
  extensions: () => [DemoInline],
  markdown(registry) { registry.registerInline(inlineCodec) },
  slashItems: () => [{
    id: 'insert',
    title: 'Insert demo token',
    keywords: ['plugin', 'demo'],
    run: ({ transaction, range }) => { transaction.insertText('[[from-slash]]', range.from) },
  }],
  toolbarItems: () => [{
    id: 'insert',
    label: 'Insert demo token',
    run: (editor) => { editor.commands.insertContent({ type: 'playgroundDemoInline', attrs: { value: 'from-toolbar' } }) },
  }],
}

const initialMarkdown = '# Plugin fixture\n\nInline token: [[hello]].\n\nWhen the plugin is off, this math syntax remains available as source in preserve mode: $x^2$.\n'

export default function PluginDemo({ theme }: { theme: 'light' | 'dark' }) {
  const [content, setContent] = useState(initialMarkdown)
  const [enabled, setEnabled] = useState(true)
  const [instanceKey, setInstanceKey] = useState(0)
  const [rendererStatus, setRendererStatus] = useState<'source' | 'loading' | 'ready' | 'error'>('source')
  const [simulateError, setSimulateError] = useState(false)
  const [Renderer, setRenderer] = useState<ComponentType<{ source: string }> | null>(null)
  const rendererLoader = useMemo(() => createRendererLoader(async () => {
    if (simulateError) throw new Error('Demo renderer import failed. Try again with the error toggle off.')
    return import('./PluginDemoRenderer')
  }), [simulateError])
  const plugins = useMemo(() => enabled ? [demoPlugin] : [], [enabled])

  const togglePlugin = () => {
    setEnabled((current) => !current)
    setInstanceKey((current) => current + 1)
    setRendererStatus('source')
    setRenderer(null)
  }

  const loadRenderer = async () => {
    setRendererStatus('loading')
    try {
      const module = await rendererLoader()
      setRenderer(() => module.default)
      setRendererStatus('ready')
    } catch {
      setRenderer(null)
      setRendererStatus('error')
    }
  }

  return (
    <section className="plugin-demo" aria-labelledby="plugin-demo-title">
      <div className="plugin-demo__heading">
        <div>
          <p className="plugin-demo__eyebrow">Opt-in infrastructure</p>
          <h2 id="plugin-demo-title">Plugin fixture</h2>
          <p>Toggle the plugin to compare the same saved Markdown with and without its schema and codec.</p>
        </div>
        <button type="button" onClick={togglePlugin} aria-pressed={enabled}>
          {enabled ? 'Disable plugin and remount' : 'Enable plugin and remount'}
        </button>
      </div>

      <div className="plugin-demo__grid">
        <div className="plugin-demo__surface">
          <h3>Editor · {enabled ? 'plugin enabled' : 'plugin omitted'}</h3>
          <Editor
            key={instanceKey}
            content={content}
            onChange={setContent}
            plugins={plugins}
            unknownPluginSyntax="preserve"
            config={{ theme, features: { codeBlock: false } }}
            placeholder="Write Markdown with the demo plugin…"
          />
        </div>
        <div className="plugin-demo__surface">
          <h3>Preview · same plugin set</h3>
          <ContentEditorPreview
            content={content}
            plugins={plugins}
            unknownPluginSyntax="preserve"
            config={{ theme, features: { codeBlock: false } }}
          />
          <p className="plugin-demo__hint">When omitted, the plugin token is ordinary text and known missing syntax remains accessible source.</p>
        </div>
      </div>

      <div className="plugin-demo__renderer">
        <div>
          <h3>Lazy renderer state</h3>
          <p>The Markdown source stays visible through loading and import errors. The renderer is loaded with a dynamic ESM import.</p>
        </div>
        <div className="plugin-demo__renderer-controls">
          <label><input type="checkbox" checked={simulateError} onChange={(event) => { setSimulateError(event.target.checked); setRendererStatus('source'); setRenderer(null) }} /> Simulate import error</label>
          <button type="button" onClick={loadRenderer} disabled={rendererStatus === 'loading'}>
            {rendererStatus === 'loading' ? 'Loading…' : 'Load renderer'}
          </button>
          <span role="status" aria-live="polite">Status: {rendererStatus}</span>
        </div>
        <pre className="plugin-demo__source">{'[[hello]] · $x^2$'}</pre>
        {rendererStatus === 'error' && <p className="plugin-demo__error" role="alert">Renderer failed. Source remains visible.</p>}
        {rendererStatus === 'ready' && Renderer && <Renderer source="[[hello]] · $x^2$" />}
      </div>
    </section>
  )
}
