import { useState } from 'react';
import { Editor } from '../../src/components/editor/Editor';
import { StreamingContentPreview, useStreamingSession, useStreamingHandoff } from '../../src/streaming';
import '../../src/streaming/streaming.css';
import 'streamdown/styles.css';

export default function StreamingDemo() {
  const { state, start, cancel } = useStreamingSession();
  const [document, setDocument] = useState('Original document');
  const [accepted, setAccepted] = useState(0);
  const [source, setSource] = useState('# Generated\n\n**Bold** and *italic*.\n\n- One\n- Two\n\n[Safe](https://example.com)\n\n```js\nconst x = 1;\n```');
  const handoff = useStreamingHandoff({ session: state, onAccept: text => { setDocument(text); setAccepted(n => n + 1); } });
  const generate = () => {
    const handle = start();
    let offset = 0;
    const next = () => {
      if (!handle.isActive()) return;
      if (offset >= source.length) { handle.complete(); return; }
      handle.append(source.slice(offset, offset + 3)); offset += 3;
      setTimeout(next, 20);
    };
    next();
  };
  return <main style={{ padding: 24 }}>
    <h1>Streaming verification</h1>
    <textarea aria-label="Source Markdown" value={source} onChange={e => setSource(e.target.value)} />
    <button onClick={generate}>Generate</button><button onClick={() => cancel()}>Cancel</button>
    <button disabled={!handoff.pending} onClick={() => { handoff.accept(); handoff.accept(); }}>Accept</button>
    <button disabled={!handoff.pending} onClick={() => handoff.accept(true)}>Confirm conversion</button>
    <button onClick={handoff.discard}>Discard</button>
    <p>Status: {state.status}; accepted: {accepted}; warnings: {handoff.incompatibilities.length}</p>
    <StreamingContentPreview session={state} autoScroll className="max-h-64" />
    <Editor content={document} onChange={setDocument} />
    <pre aria-label="Editor Markdown">{document}</pre>
  </main>;
}
