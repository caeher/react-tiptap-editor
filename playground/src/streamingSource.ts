import type { StreamingSessionHandle } from '../../src/streaming/types';

export const STREAMING_FIXTURES = {
  markdown: '# Generated document\n\n**Bold** and *italic*, with [a link](https://example.com).\n\n- First item\n- Second item\n\n| Name | Value |\n| --- | --- |\n| Alpha | 42 |\n\n```typescript\nconst answer = 42;\n```\n',
  incomplete: '# Incomplete Markdown\n\n**Unfinished emphasis\n\n[Unfinished link](https://example.\n\n```typescript\nconst partial =',
  plugins: '# Optional plugins\n\n$$E = mc^2$$\n\n```mermaid\ngraph TD\n  A[Start] --> B[Finish]\n```\n\n中文**强调**测试\n\n```js\nconsole.log("highlight");\n```',
};

/** Deterministic chunks, abort-aware timer, and reproducible error offset. */
export function simulateStream(handle: StreamingSessionHandle, source: string, options: { delay: () => number; chunkSize?: number; failAt?: number }) {
  let offset = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cleanup = () => {
    clearTimeout(timer);
    handle.signal.removeEventListener('abort', cleanup);
  };
  const next = () => {
    if (!handle.isActive()) return cleanup();
    if (options.failAt !== undefined && offset >= options.failAt) { handle.fail(new Error('Simulated source failure')); return; }
    if (offset >= source.length) { handle.complete(); return; }
    const end = Math.min(source.length, offset + (options.chunkSize ?? 8));
    handle.append(source.slice(offset, end));
    offset = end;
    if (handle.isActive()) timer = setTimeout(next, options.delay());
  };
  handle.signal.addEventListener('abort', cleanup, { once: true });
  next();
  return cleanup;
}
