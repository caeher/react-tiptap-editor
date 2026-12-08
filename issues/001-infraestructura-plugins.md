# 001 — Infraestructura pública de plugins y empaquetado

Prioridad: P0. Estado: pending. Dependencias entre issues: ninguna. Bloquea 002–010.

## Contexto

`createEditorExtensions` arma una lista fija, con `Markdown.configure({html:false, transformPastedText:true, tightLists:true})`. El tipo local `Extension[]` usa casts para nodos; debe adoptar `AnyExtension`/`Extensions` de TipTap. `EditorConfig.ts` define `SlashItem`, pero no plugins. Las dos funciones `mergeConfig` y los dos consumidores Markdown deben mantenerse coherentes. La API debe funcionar desde `Editor`, preview y el builder headless exportado.

## Alcance

Contrato público versionado, composición determinista de schema/UI/codecs, conservación de fuente, subrutas y CSS por plugin, pruebas de empaquetado y corrección del bloqueo CJS. Un plugin de prueba pequeño comprobará todos los puntos antes de desarrollar motores científicos.

## Fuera de alcance

Implementar plugins científicos, descargar plugins por nombre desde documentos, sandbox de código de terceros, activar/desactivar schema en caliente o sustituir la API Streamdown. Los plugins son código de confianza importado por la aplicación.

## Diseño técnico

API propuesta, **borrador de contrato y no código a agregar en esta tarea**:

```ts
interface EditorPlugin {
  readonly apiVersion: 1;
  readonly id: string; // namespace estable: math, chemistry, citations…
  readonly requires?: readonly string[];
  readonly extensions?: (ctx: PluginContext) => readonly AnyExtension[];
  readonly slashItems?: (ctx: PluginContext) => readonly SlashItem[];
  readonly toolbarItems?: (ctx: PluginContext) => readonly PluginToolbarItem[];
  readonly markdown?: (registry: MarkdownRegistry) => void;
  readonly styles?: readonly string[]; // subrutas informativas, sin auto-import
  readonly setup?: (editor: TiptapEditor) => void | (() => void);
}
// En las tres entradas: Editor, ContentEditorPreview y createEditorExtensions(options)
// plugins?: readonly EditorPlugin[]
// unknownPluginSyntax?: 'legacy' | 'preserve' | 'error'
```

`PluginContext` contiene config resuelta, modo `editor | preview`, API version y acceso de lectura a capacidades/registro de targets; no contiene un editor antes de construirlo. Los callbacks de comandos reciben el editor vivo. `PluginToolbarItem` tiene `id`, `label`, icono React opcional, `run(editor)`, `isActive(editor)` e `isEnabled(editor)`; predicates se recalculan por transacción/selección. `SlashItem` se reutiliza, con ID namespaced y contrato explícito: para plugins el host borra `/query` y ejecuta inserción en la misma transacción; un adaptador mantiene los comandos legacy que ya borran el rango. Cancelar un diálogo no elimina texto hasta confirmar. No aplicar `featureKey` científico a `EditorFeatures`: opt-in depende del plugin, no de flags nuevos.

`MarkdownRegistry` expone `registerInline({name, priority, tokenize, parse, serialize})` y `registerBlock(…)`. Los tokenizadores reciben fuente y contexto léxico (incluye spans/fences/escapes); devuelven token con rango/consumo, o null. `parse(token, context)` produce JSON TipTap y `serialize(node, context)` produce Markdown. Context permite parsear/renderizar hijos y escapar texto sin acceder al motor visual. El registro comprueba nombres de token/nodo y garantiza un único propietario del codec. Tipar estos contratos sin exportar internals de markdown-it; un adaptador interno instala los codecs mediante storage `markdown.parse.setup`/`serialize` de `tiptap-markdown`. Spike obligatorio con inline, fence y bloque anidado; no hacer reemplazos globales de strings ni convertir SVG a Markdown. Si el adaptador no puede conservar estas formas, resolver el motor dentro de este issue antes de continuar.

Orden: defaults existentes → plugins en orden topológico estable (empates: orden del array) → Markdown configurado una vez → slash compuesto. Se validan ciclos, `requires` faltantes, IDs, nombres de extensiones, codecs y comandos duplicados **antes** de montar: error descriptivo, sin sobrescritura silenciosa. No reemplazar nodos core sin un punto de extensión explícito: figuras, tablas y headings usarán atributos/wrappers de nombres distintos. Registrar por instancia, sin estado mutable global. `setup` es por instancia y devuelve cleanup idempotente; NodeViews cancelan timers/observers y descartan renders tardíos. Strict Mode no duplica registros.

La toolbar agrega contribuciones después de controles core y antes de `toolbarExtra`; este último conserva su comportamiento. Preview conserva nodos y codecs, omite contribuciones UI y `setup` de edición. `editable=false` impide comandos mutadores, también desde toolbar/slash. Respeta `unstyled`, `--te-*`, tema claro/oscuro/system y atributos semánticos. Renderers reciben tema resuelto; el núcleo solo resuelve `system` para plugins nuevos, sin alterar el mapeo Shiki existente.

Las instancias de plugin/array se memoizan en ejemplos. Se permite actualizar opciones visuales por NodeView/context; cambiar IDs, opciones de schema o codecs requiere remount explícito con Markdown guardado y diagnóstico de capacidades. No recrear editor por una nueva identidad de array equivalente ni perder selección/historial en rerenders ordinarios. Un cambio estructural en vivo se rechaza con mensaje de remount; no se aplica parcialmente.

Preservación opt-in: `unknownPluginSyntax='legacy'` por defecto mantiene el comportamiento actual. `preserve` habilita un perfil léxico ligero del dialecto de estos issues y nodos opacos inline/bloque que guardan la fuente exacta de construcciones de plugins ausentes, incluso si `features.codeBlock=false`. `error` rechaza esa importación con rangos y plugins requeridos antes de reemplazar contenido. No requiere motores científicos para reconocer delimitadores. Sintaxis incompleta/malformada queda como fuente, sin inventar cierre; nunca procesar dentro de código. `inspectPluginMarkdown(source, plugins)` devuelve diagnósticos, sin mutar. Para todos los modos, errores visuales conservan nodos/fuente. Solo la construcción científica opaca exige igualdad byte a byte; el Markdown core puede conservar su normalización histórica.

Para targets científicos ofrecer un registro liviano por editor: `{id, kind, position, title?, number?}` y contribuciones `targetProviders` tipadas (parte adicional de `EditorPlugin`). Math/figuras/callouts publican targets solo si están etiquetados; 006 incorpora resolución/numeración de referencias. El registro acepta providers sin importar plugins ni crear dependencia circular.

### Empaquetado y CommonJS

- Entradas explícitas `@caeher/react-tiptap-editor/plugins/math`, `/chemistry`, `/diagrams`, `/citations`, `/footnotes`, `/figures`, `/cross-references`, `/toc`, `/callouts`; cada una con `/style`, declaraciones y `exports`/`typesVersions`. No barrel runtime que importe todos los plugins desde `src/index.ts`.
- La raíz exporta solo contrato/helper ligero. `tsup` mantiene TipTap/React externos para evitar duplicación de ProseMirror; cada plugin compila por separado. `sideEffects` conserva CSS también en subdirectorios (`**/*.css`). `scripts/copy-styles.mjs`, aliases de Vite/TypeScript y publicación incluyen assets/fonts requeridos.
- Motores nuevos como peers opcionales (`peerDependenciesMeta.optional=true`) con rangos acotados al major validado y devDependencies de pruebas. Un import diferido **no** vuelve opcional una dependencia npm ni evita que el bundler la resuelva. La app instala el peer al elegir el plugin; la entrada principal debe construir y funcionar sin esos peers. Motor ausente en un plugin elegido produce mensaje de instalación y fuente visible, sin caída de todo el editor.
- El schema y codecs son síncronos. Solo el renderer usa `import()` memoizado o loader inyectado (`loadRenderer`); SSR no toca DOM ni ejecuta motores. Cada NodeView muestra fuente accesible durante carga/error y conserva la última revisión al resolver promesas.
- Reproducir `require()` del tarball primero: `validation/package-smoke.json` demuestra fallo de interop `tiptap-markdown`/TipTap, pero no establece la causa exacta. Primera solución a probar: consumir el source/entry ESM de `tiptap-markdown` al generar CJS (bundle selectivo `noExternal` de ese paquete; **no** empaquetar TipTap), evitando su artefacto UMD defectuoso. Verificar `exports`, licencias y dependencia única antes de adoptar. No quitar condición `require` como arreglo.
- El mantenedor de [tiptap-markdown](https://github.com/aguingand/tiptap-markdown) recomienda la extensión oficial. Si el arreglo selectivo falla o el spike de codecs bloquea el diseño, migrar el adaptador interno a [@tiptap/markdown](https://tiptap.dev/docs/editor/markdown/getting-started/installation): `contentType:'markdown'`, parser/serializer y pegado explícitos. Es alternativa condicionada, no afirmar que arregla CJS sin pruebas. La versión actual requiere core/pm exactos 3.35.2: actualizar familia TipTap coherentemente y verificar compatibilidad Shiki. Mantener fachada `storage.markdown.getMarkdown()` y el contrato del parser usado por inserción o adaptar ese consumidor con regresiones; no mezclar ambos motores en una instancia.

Compatibilidad: sin `plugins`/con `[]` se mantienen schema, defaults, callbacks, `toolbarExtra`, `customSlashItems`, CSS y exports existentes. La migración de parser solo puede salir si el corpus existente conserva estructura/atributos y Markdown normalizado; documentar diferencias inevitables y su versión, no introducirlas silenciosamente.

## Dependencias y versiones

Base local: TipTap 3.35.1, `tiptap-markdown` 0.9.0, Vitest ^5.1.2; no instalar motores nuevos en este issue salvo fixtures de pruebas. Alternativa verificada: [@tiptap/markdown 3.35.2](https://registry.npmjs.org/@tiptap/markdown/latest), MIT, con marked ^17.0.1 y peers exactos core/pm 3.35.2 (consulta 2026-12-07). No confundir esa versión con la instalada en el repo.

## Sintaxis Markdown

La infraestructura no añade contenido visible por defecto. Reserva codecs para `$…$`, `$$…$$`, fences `smiles`, `mermaid`, `bibliography`, `toc`, citas `[@clave]`, notas `[^id]`, directivas `:::figure/table/callout/theorem/proof` y etiquetas `{#tipo:id}`. Cada issue define su gramática y normalización. Fences desconocidos siguen siendo código cuando sea posible; en `preserve`, las formas científicas no soportadas conservan su fuente opaca.

## Criterios de aceptación verificables

- [ ] Un plugin fixture registra extensión, codec inline/bloque, slash y botón, funciona en builder/editor/preview y desaparece al omitirlo en una nueva instancia.
- [ ] Sin plugins, snapshots de schema y corpus Markdown coinciden con la base; rerender no destruye instancia ni historial.
- [ ] IDs, ciclos, providers/codec duplicados y dependencias faltantes producen errores deterministas antes de montar.
- [ ] `preserve` reexporta fuente desconocida exacta y `error` bloquea reemplazos; funcionan con código deshabilitado.
- [ ] Root import/build/SSR y tipos funcionan sin peers científicos; bundles/metafile raíz no contienen ni importan KaTeX, SmilesDrawer, Mermaid o Citation.js nuevos.
- [ ] Tarball ESM y `require()` CJS raíz pasan con React 18/19; el smoke falla si reaparece `Extension undefined`. Cada subruta declara su formato real; un renderer ESM-only se carga con import dinámico también desde CJS.
- [ ] `pnpm build`, `pnpm typecheck`, Vitest, tests Node de streaming, consumidores de tarball y builds de docs/playground pasan sin cambiar el contrato de streaming.

## Pruebas requeridas (Vitest)

`tests/plugins-infrastructure.test.tsx`: composición, conflictos, lifecycle/Strict Mode, preview/read-only, UI accesible, slash cancelado y una sola transacción/undo. Corpus de listas/tablas/imágenes/Shiki con `theme`, pegado, `setContent`, contenido controlado y hooks de inserción. Dos editores simultáneos con plugins distintos, fallback/SSR sin DOM, error de import y promesa obsoleta. Tests de codecs con escapes, inline code, fences anidados y plugins ausentes. Añadir pruebas de bundle/consumidor Node reales: mocks Vitest no prueban exports, CJS ni tree-shaking.

## Documentación a actualizar

README: props, factories memoizadas, instalación por peer, CSS/subrutas, headless, límites de remount y CommonJS. `docs-app/src/content/docs.tsx`: sección Plugins, contrato y matriz de capacidades; aliases/rutas si procede. Playground: fixture mínimo con y sin plugin, editor/preview y carga/error. `docs/streaming.md` y matriz de compatibilidad: inspección basada en capacidades sin importar motores desde streaming.
