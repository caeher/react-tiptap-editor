import { useEffect, useMemo, useRef, useState } from 'react';
import type { Editor as TiptapEditor } from '@tiptap/core';
import { code } from '@streamdown/code';
import { math } from '@streamdown/math';
import { mermaid } from '@streamdown/mermaid';
import { cjk } from '@streamdown/cjk';
import { Editor } from '../../src/components/editor/Editor';
import { createStreamingInsertion, inspectStreamingMarkdown, StreamingContentPreview, useStreamingSession, useStreamingHandoff } from '../../src/streaming';
import { simulateStream, STREAMING_FIXTURES } from './streamingSource';
import '../../src/components/editor/editor.css';
import '../../src/streaming/streaming.css';
import 'streamdown/styles.css';
import 'katex/dist/katex.min.css';
import './streaming-demo.css';

const ORIGINAL = '# Existing document\n\nSelect some text or place the cursor here before generating.\n\nThis final paragraph should survive insertion.';
const plugins = { code, math, mermaid, cjk };

function Scenario({ mode, theme }: { mode: 'preview' | 'handoff' | 'insertion'; theme: 'light' | 'dark' }) {
  const { state, controller, start, cancel, reset } = useStreamingSession();
  const [document, setDocument] = useState(ORIGINAL);
  const [editor, setEditor] = useState<TiptapEditor | null>(null);
  const [fixture, setFixture] = useState<keyof typeof STREAMING_FIXTURES>('markdown');
  const [speed, setSpeed] = useState(20);
  const [enablePlugins, setEnablePlugins] = useState(false);
  const [notice, setNotice] = useState('');
  const speedRef = useRef(speed);
  const insertion = useRef<ReturnType<typeof createStreamingInsertion> | null>(null);
  const handoff = useStreamingHandoff({ session: state, onAccept: setDocument });
  const source = STREAMING_FIXTURES[fixture];
  const editorConfig = useMemo(() => ({ theme }), [theme]);

  useEffect(() => { speedRef.current = speed; }, [speed]);
  useEffect(() => {
    if (!editor || mode !== 'insertion') return;
    const integration = createStreamingInsertion({ editor, session: controller });
    insertion.current = integration;
    return () => { integration.dispose(); insertion.current = null; };
  }, [editor, controller, mode]);

  const generate = (fail = false) => {
    const handle = start();
    setNotice('');
    if (mode === 'insertion' && !insertion.current?.capture(handle.sessionId)) {
      handle.cancel(); setNotice('The editor must be ready and editable.'); return;
    }
    simulateStream(handle, source, { delay: () => speedRef.current, failAt: fail ? 48 : undefined });
  };
  const accept = (confirmLoss = false, useCurrentSelection = false) => {
    const accepted = mode === 'insertion'
      ? insertion.current?.accept({ confirmLoss, useCurrentSelection })
      : handoff.accept(confirmLoss);
    setNotice(accepted ? 'Accepted once.' : 'Not applied. Review compatibility warnings or select a new destination after a conflict.');
  };
  const title = { preview: 'Independent preview', handoff: 'Generate → edit', insertion: 'Generate at cursor / selection' }[mode];
  const warnings = inspectStreamingMarkdown(state.markdown);
  return <section aria-label={title} className="my-8 space-y-3 rounded-xl border p-4">
    <h3 className="text-xl font-bold">{title}</h3>
    <p>{mode === 'insertion' ? 'Select text in the editor, then generate. You can keep editing; conflicts require a new destination. Undo reverses the accepted insertion.' : 'The original document stays unchanged until you accept a result.'}</p>
    <div className="streaming-demo-controls flex flex-wrap items-center gap-3">
      <label>Fixture <select value={fixture} onChange={event => setFixture(event.target.value as keyof typeof STREAMING_FIXTURES)}>
        <option value="markdown">Markdown</option><option value="incomplete">Incomplete</option><option value="plugins">Optional plugins</option>
      </select></label>
      <label>Delay: {speed} ms <input aria-label={`${title} delay`} type="range" min="0" max="100" value={speed} onChange={event => setSpeed(Number(event.target.value))} /></label>
      <label><input type="checkbox" checked={enablePlugins} onChange={event => setEnablePlugins(event.target.checked)} /> Enable optional plugins</label>
      <button onClick={() => generate()}>Start / restart</button>
      <button disabled={state.status !== 'streaming'} onClick={() => cancel()}>Cancel</button>
      <button onClick={() => { reset(); insertion.current?.discard(); setNotice('Reset.'); }}>Reset</button>
      <button onClick={() => generate(true)}>Simulate error</button>
    </div>
    <p role="status">Status: {state.status}; chunks: {state.deltaCount}. {state.error?.message} {notice}</p>
    <StreamingContentPreview session={state} autoScroll theme={theme} plugins={enablePlugins ? plugins : undefined} className="max-h-80 overflow-y-auto" aria-label={`${title} result`} />
    {mode !== 'preview' && <>
      <p>Compatibility warnings: {warnings.length}. Review the canonical source before confirming a conversion.</p>
      <div className="streaming-demo-controls flex flex-wrap gap-3">
        <button disabled={mode === 'insertion' ? state.status !== 'completed' : !handoff.pending} onClick={() => accept()}>Accept</button>
        <button onClick={() => accept(true)}>Confirm conversion</button>
        {mode === 'insertion' && <button onClick={() => accept(true, true)}>Accept at newly selected destination</button>}
        <button onClick={() => { insertion.current?.discard(); handoff.discard(); setNotice('Discarded.'); }}>Discard</button>
      </div>
      <Editor content={document} onChange={setDocument} onEditorReady={setEditor} config={editorConfig} />
    </>}
    <details><summary>Canonical source</summary><pre className="whitespace-pre-wrap">{state.markdown}</pre></details>
  </section>;
}

export default function StreamingDemo({ theme = 'light' }: { theme?: 'light' | 'dark' }) {
  return <div className="text-slate-900 dark:text-slate-100">
    <h2 className="text-3xl font-bold">Streaming playground</h2>
    <p>Deterministic local source. No API key or transport service is required.</p>
    <Scenario mode="preview" theme={theme} />
    <Scenario mode="handoff" theme={theme} />
    <Scenario mode="insertion" theme={theme} />
  </div>;
}
