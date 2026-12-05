## Objetivo
Permitir generar contenido, revisarlo en streaming y continuar editándolo en TipTap al terminar, sin duplicaciones ni pérdida silenciosa de datos.

## Dependencias
Depende de https://github.com/caeher/react-tiptap-editor/issues/1 y https://github.com/caeher/react-tiptap-editor/issues/2.

## Trabajo
- [ ] Implementar el controlador/hook del contrato para acumular deltas y consumir opcionalmente `AsyncIterable<string>` con cancelación. Soportar abort signal cuando la fuente lo permita y descartar resultados tardíos en todos los casos.
- [ ] Gestionar complete, cancel, error, reset y reintento con identificadores de sesión. Documentar quién cancela la petición de red: el consumidor controla el transporte.
- [ ] Añadir un flujo/componente de composición que muestre preview durante la generación y entregue el Markdown canónico al `Editor` una sola vez al completar o aceptar el resultado.
- [ ] Hacer la entrega idempotente: callbacks y efectos repetidos en React Strict Mode no deben insertar o notificar dos veces.
- [ ] Definir el tratamiento de cancelación/error: conservar parcial, permitir descartar o aceptar explícitamente, y no sobrescribir el documento existente automáticamente.
- [ ] Detectar construcciones renderizables sin representación en el esquema TipTap. Preservar la fuente y reportar incompatibilidades; requerir elección explícita antes de una conversión que pierda información.
- [ ] Evitar bucles entre sincronización externa y `onChange`. Tras la entrega, devolver al consumidor el control normal de edición y foco.

## Criterios de aceptación
- [ ] Completar una sesión abre contenido editable exactamente una vez; el usuario puede continuar escribiendo y recibe `onChange` normalmente.
- [ ] Cancelar o fallar deja recuperable el parcial y conserva el documento original hasta aceptación explícita.
- [ ] Una sesión cancelada no puede actualizar una sesión nueva ni un componente desmontado.
- [ ] Contenido no soportado, como bloques matemáticos o diagramas según configuración, no se elimina silenciosamente.

## Validación
Pruebas de controlador con deltas vacíos, finalización repetida, error de fuente, cancelación durante lectura y reintento. Prueba de integración preview → editor, Strict Mode, sincronización controlada y compatibilidad Markdown → TipTap → Markdown, comparando estructura para sintaxis soportada y conservación de fuente para la restante.

## Fuera de alcance
Consumir respuestas HTTP/SSE sin adaptar su protocolo ni integrar un proveedor de IA concreto.
