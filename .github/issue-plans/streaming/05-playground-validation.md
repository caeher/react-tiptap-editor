## Objetivo
Entregar ejemplos reproducibles, documentación y evidencia de compatibilidad para publicar posteriormente la funcionalidad streaming.

## Dependencias
Depende de https://github.com/caeher/react-tiptap-editor/issues/2, https://github.com/caeher/react-tiptap-editor/issues/3 y https://github.com/caeher/react-tiptap-editor/issues/4. Cierra la secuencia iniciada en https://github.com/caeher/react-tiptap-editor/issues/1.

## Trabajo
- [ ] Ampliar `playground/src/App.tsx` con una fuente simulada determinista sin API key: iniciar, cancelar, reiniciar, cambiar velocidad y provocar error.
- [ ] Mostrar tres escenarios: preview independiente, generar → editar y generación en cursor/selección. Incluir fixtures con Markdown incompleto, código, listas, tablas, enlaces y plugins opcionales.
- [ ] Documentar instalación de la entrada streaming y sus estilos, peers por plugin, API pública, callbacks, cancelación y ejemplos con Markdown acumulado y deltas. Añadir ejemplo de adaptación de AI SDK como integración opcional.
- [ ] Publicar la matriz de compatibilidad preview/TipTap y explicar la conservación de fuente, el tratamiento de contenido incompatible y el historial de inserción.
- [ ] Añadir las herramientas mínimas de pruebas que falten y automatizar escenarios críticos de las issues anteriores; evitar pruebas que solo reproduzcan detalles internos.
- [ ] Medir un documento de al menos 50 KB enviado en deltas pequeños: registrar entorno, cantidad de renders/transacciones y duración; comparar con actualizar `setContent` por cada delta. Confirmar agrupación y ausencia de tareas pendientes tras cancelación/desmontaje.
- [ ] Verificar paquete con `pnpm build`, `pnpm lint` y `pnpm build:playground`; añadir smoke de consumo del tarball con imports públicos, estilos, tipos y ausencia de Streamdown para consumidores tradicionales.
- [ ] Validar React 18/19 y SSR/hidratación dentro de la matriz acordada. Revisar accesibilidad, scroll y temas en navegador.
- [ ] Actualizar README y CHANGELOG con ejemplos ejecutables y limitaciones verificadas. Preparar notas de versión sin publicar automáticamente.

## Criterios de aceptación
- [ ] Los tres escenarios se reproducen desde el playground sin servicios externos y recuperan correctamente errores/cancelación.
- [ ] Las pruebas cubren límites de chunks, sesiones obsoletas, entrega única, incompatibilidades y undo/redo.
- [ ] El consumidor que solo usa `Editor`/`ContentEditorPreview` sigue funcionando sin instalar los nuevos peers.
- [ ] Checks y mediciones quedan registrados; cualquier fallo previo ajeno al alcance se identifica con evidencia y seguimiento.
- [ ] Documentación distingue streaming de visualización, transporte de datos e inserción final en el documento.

## Orden de implementación
1. https://github.com/caeher/react-tiptap-editor/issues/1: contrato y empaquetado.
2. https://github.com/caeher/react-tiptap-editor/issues/2: preview progresivo.
3. https://github.com/caeher/react-tiptap-editor/issues/3: sesiones y entrega al editor.
4. https://github.com/caeher/react-tiptap-editor/issues/4: inserción en documentos e historial.
5. Esta issue: ejemplos, validación y preparación de entrega.
