import type { Node as ProseMirrorNode } from '@tiptap/pm/model';

export interface SectionHeading {
  readonly title: string;
  readonly level: number;
  readonly position: number;
  readonly targetId?: string;
}

function stringAttr(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function inlineSource(node: ProseMirrorNode): string {
  if (node.isText) return node.text ?? '';
  const attrs = node.attrs as Record<string, unknown>;
  if (node.type.name === 'scientificMathInline') {
    return stringAttr(attrs.latex) || stringAttr(attrs.alt) || stringAttr(attrs.source);
  }
  if (node.type.name === 'scientificCitation') {
    const items = Array.isArray(attrs.items) ? attrs.items as Array<Record<string, unknown>> : [];
    const labels = items.map((item) => typeof item.key === 'string' ? `@${item.key}` : '').filter(Boolean);
    return labels.length ? `[${labels.join('; ')}]` : stringAttr(attrs.source);
  }
  if (node.type.name === 'scientificCrossReference') return `[@${stringAttr(attrs.targetId)}]`;
  if (node.isLeaf) {
    return stringAttr(attrs.alt) || stringAttr(attrs.text) || stringAttr(attrs.source) || stringAttr(attrs.targetId) || '';
  }
  return node.content.content.map(inlineSource).join('');
}

/** The section sequence shared by cross-reference targets and document TOCs. */
export function collectSectionHeadings(doc: ProseMirrorNode): SectionHeading[] {
  const headings: SectionHeading[] = [];
  doc.descendants((node, position) => {
    if (node.type.name !== 'heading') return;
    const title = inlineSource(node).replace(/\s+/gu, ' ').trim();
    if (!title) return;
    const level = Number(node.attrs.level) || 1;
    if (level < 1 || level > 4) return;
    const label = stringAttr(node.attrs.scientificLabel);
    headings.push({
      title,
      level,
      position,
      ...(label && /^[A-Za-z0-9_-]+$/.test(label) ? { targetId: `sec:${label}` } : {}),
    });
  });
  return headings;
}
