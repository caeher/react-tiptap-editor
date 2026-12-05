## Objetivo
Definir la API y el empaquetado de streaming de `@caeher/react-tiptap-editor`, conservando el comportamiento de `Editor` y `ContentEditorPreview` para consumidores existentes.

## Contexto técnico
Ambos componentes reciben Markdown por `content` y llaman a `editor.commands.setContent` cuando cambia. Esto permite actualizaciones externas, pero reemplaza el documento completo y no proporciona tratamiento específico de Markdown incompleto, cancelación ni sesiones. `src/components/editor/extensions/index.ts` usa `tiptap-markdown` con HTML deshabilitado. `tsup.config.ts` publica ESM/CJS y declaraciones; el README establece dependencias de ejecución externas.

## Trabajo
- [ ] Definir `StreamingContentPreview` y un controlador/hook de sesión independiente del proveedor de IA. Estados: idle, streaming, completed, cancelled y error; distinguir recepción de datos de animación visual.
- [ ] Definir entradas: Markdown acumulado controlado para preview y adaptador opcional de `AsyncIterable<string>` para deltas de texto. Impedir que ambas fuentes controlen simultáneamente una sesión.
- [ ] Especificar inicio, append, complete, cancel y reset; callbacks de finalización/error, identificador de sesión y semántica de cambios de fuente, reintentos y desmontaje.
- [ ] Conservar el Markdown recibido como fuente canónica; los cierres visuales de sintaxis incompleta nunca deben persistirse en esa fuente.
- [ ] Definir cancelación: detener trabajo pendiente y conservar el texto parcial visible; su entrega al editor requiere acción explícita. Una sesión anterior no puede modificar la nueva.
- [ ] Verificar versiones, licencia y compatibilidad de Streamdown con React 18/19, ESM/CJS, SSR y estilos. Documentar versiones soportadas y cualquier limitación comprobada.
- [ ] Añadir entrada aislada `@caeher/react-tiptap-editor/streaming` y ruta de estilos correspondiente. Streamdown y plugins como peers opcionales externos; no importarlos desde la entrada principal.
- [ ] Definir plugins optativos de código, matemáticas, Mermaid y CJK, y su matriz de compatibilidad con el esquema de TipTap. Mostrar contenido no editable sin descartarlo silenciosamente durante la conversión.

## Criterios de aceptación
- [ ] API documentada con ejemplos de contenido acumulado, deltas y cancelación; sin dependencia obligatoria de AI SDK ni llamadas de red dentro del renderer.
- [ ] Un consumidor existente compila y usa el editor sin instalar Streamdown. La entrada streaming resuelve sus tipos y sus dependencias declaradas.
- [ ] El contrato define cómo se conservan datos parciales y cómo se reporta contenido no compatible con TipTap.

## Validación
Prueba de consumo del paquete compilado mediante sus exports, revisión de declaraciones y comprobación de ESM/CJS. Ejecutar `pnpm build` y registrar el resultado.

## Dependencias y alcance
Primera issue de una secuencia de cinco. Habilita las issues 2, 3 y 4. No incluye un backend de generación, credenciales de IA ni publicación de una versión.

Referencia: https://streamdown.ai/
