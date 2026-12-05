## Objetivo
Insertar contenido generado en una selección o posición de un documento existente sin reemplazar todo el documento por cada token y con una operación de deshacer coherente.

## Dependencias
Depende de https://github.com/caeher/react-tiptap-editor/issues/1 y https://github.com/caeher/react-tiptap-editor/issues/3; reutiliza la vista de https://github.com/caeher/react-tiptap-editor/issues/2.

## Trabajo
- [ ] Exponer una integración optativa para insertar/reemplazar una selección. Capturar rango, documento e identificador de sesión al iniciar; definir comportamiento cuando la selección está vacía.
- [ ] Mostrar el resultado parcial mediante decorations, plugin state o preview separado mientras se genera; evitar introducir reparaciones temporales de Markdown en el documento persistente.
- [ ] Agrupar actualizaciones de preview y procesar únicamente la sesión activa. No llamar `setContent` con el documento completo por cada token.
- [ ] Mapear el rango destino a través de transacciones de ProseMirror. Si una edición intersecta el destino o lo elimina, detener la aplicación automática y ofrecer aceptación manual sin sobrescribir cambios.
- [ ] Al aceptar/completar, convertir el resultado compatible e insertarlo con una transacción delimitada respecto al historial previo y posterior. Un undo revierte la inserción completa y redo la restaura.
- [ ] Cancelar/error limpia decorations y tareas sin modificar el documento original. Rechazar operaciones sobre editor destruido, read-only o sesión obsoleta.
- [ ] Mantener foco y selección predecibles: no robar foco durante generación; definir cursor posterior a inserción. Emitir `onChange` por el cambio real del documento, no por el preview temporal.
- [ ] Reutilizar la detección de contenido incompatible antes de convertir y aplicar.

## Criterios de aceptación
- [ ] Se puede generar en un cursor y reemplazar una selección conservando el contenido circundante.
- [ ] La generación no contamina el historial con un paso por token. Undo/redo afecta únicamente al resultado aceptado.
- [ ] Ediciones concurrentes locales fuera del rango conservan su contenido; conflictos dentro del rango nunca se sobrescriben silenciosamente.
- [ ] Cancelación, error y desmontaje no insertan parciales ni disparan callbacks tardíos.

## Validación
Pruebas de integración con documento de varios bloques, selección cruzando nodos, transacciones fuera/dentro del rango, undo/redo con ediciones anteriores y posteriores, cambio a read-only y destrucción durante stream. Verificar que no haya reemplazos globales por delta.

## Fuera de alcance
Colaboración remota/Yjs y edición simultánea del mismo rango generado. No implementar un parser Markdown incremental propio: el parcial se representa temporalmente y se confirma al aceptar.
