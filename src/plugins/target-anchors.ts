import type { PluginContext, ReadonlyPluginTargetRegistry } from './types';

let editorDomSequence = 0;
const namespaces = new WeakMap<ReadonlyPluginTargetRegistry, string>();

/** A namespace shared by section-aware plugins within one editor composition. */
export function getPluginDomNamespace(context: PluginContext): string {
  let namespace = namespaces.get(context.targets);
  if (!namespace) {
    const uuid = globalThis.crypto?.randomUUID?.();
    namespace = uuid?.replaceAll('-', '') ?? `editor-${++editorDomSequence}`;
    namespaces.set(context.targets, namespace);
  }
  return namespace;
}

/** Matches the section anchors created by the cross-reference plugin. */
export function crossReferenceTargetDomId(namespace: string, targetId: string): string {
  const encoded = Array.from(targetId, (character) => (character.codePointAt(0) ?? 0).toString(16)).join('-');
  return `te-cross-reference-${namespace}-${encoded}`;
}
