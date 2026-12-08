import { useState } from 'react';
import type { EditorPlugin } from './types';

function signature(plugins: readonly EditorPlugin[]) {
  return plugins.map((plugin) => `${plugin.id}@${plugin.apiVersion}`).join('|');
}

/** Plugin schema/codecs are fixed for an editor instance; equivalent arrays stay stable. */
export function useStablePluginList(plugins: readonly EditorPlugin[] = []): readonly EditorPlugin[] {
  const [initial] = useState(() => ({ signature: signature(plugins), plugins: [...plugins] }));
  const nextSignature = signature(plugins);
  if (nextSignature !== initial.signature) {
    throw new Error('Changing editor plugins changes the schema. Save Markdown and remount the editor with a new key.');
  }
  const previous = initial.plugins;
  if (previous.length !== plugins.length || previous.some((plugin, index) => plugin !== plugins[index])) {
    throw new Error('Changing plugin instances requires a remount. Memoize plugin instances, save Markdown, and change the editor key.');
  }
  return initial.plugins;
}

export function useStablePluginSyntax(mode: 'legacy' | 'preserve' | 'error' = 'legacy') {
  const [initial] = useState(mode);
  if (initial !== mode) {
    throw new Error('Changing unknownPluginSyntax requires a remount. Save Markdown and change the editor key.');
  }
  return initial;
}

export function useStableFeatureSchema(configured: object) {
  const values = configured as Record<string, boolean>;
  const next = Object.keys(configured).sort().map((key) => `${key}:${values[key]}`).join('|');
  const [initial] = useState(next);
  if (initial !== next) {
    throw new Error('Changing EditorConfig.features changes the schema. Save Markdown and remount the editor with a new key.');
  }
  return initial;
}

