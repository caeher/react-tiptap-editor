## Objetivo
Mostrar Markdown conforme llega, con manejo de sintaxis incompleta similar a Streamdown, estilos consistentes con la librería y coste de render acotado.

## Dependencias
Depende de https://github.com/caeher/react-tiptap-editor/issues/1.

## Trabajo
- [ ] Implementar `StreamingContentPreview` en la entrada streaming utilizando Streamdown y el contrato acordado.
- [ ] Soportar negritas, cursivas, enlaces, listas, tablas y fences de código incompletos durante la recepción. Mantener separados el texto original y cualquier reparación visual temporal.
- [ ] Integrar plugins optativos: Shiki para código, KaTeX para matemáticas, Mermaid y CJK. Documentar estilos y dependencias por plugin.
- [ ] Mapear colores, tipografía y superficies a las variables `--te-*`; soportar temas light/dark/system y código con copiar/descargar, según capacidades verificadas del renderer.
- [ ] Añadir indicador de generación y animación desactivable; respetar `prefers-reduced-motion`. Aplicar `aria-busy` y evitar anuncios de lector de pantalla por cada token.
- [ ] Agrupar actualizaciones visuales por frame o intervalo configurable; renderizar el último estado recibido y hacer flush al finalizar. Limpiar tareas al desmontar.
- [ ] Mantener scroll estable; autoscroll opcional solamente mientras el usuario siga al final del contenido.
- [ ] Establecer políticas explícitas para HTML, protocolos de enlaces, imágenes y contenido de plugins. Deshabilitar HTML arbitrario y configurar el modo seguro de Mermaid; probar que los enlaces parciales no se vuelvan acciones peligrosas.

## Criterios de aceptación
- [ ] Un stream con delimitadores partidos entre chunks produce una vista estable y el Markdown final original permanece intacto.
- [ ] Indicador y animación reflejan generación activa; desaparecen al completar, cancelar o fallar. El contenido parcial sigue visible.
- [ ] Los plugins solo se cargan si se habilitan; errores de un bloque muestran una alternativa legible sin romper el resto del documento.
- [ ] Textos largos no provocan una actualización React por cada delta; selección y scroll no se reinician por cada chunk.
- [ ] Componente usable con teclado, tema claro/oscuro y movimiento reducido.

## Validación
Fixtures con fences, tablas, enlaces y marcas abiertos; dividir la misma entrada en límites de chunk distintos y comparar la salida final. Pruebas de URLs inseguras, plugin defectuoso, desmontaje y render SSR/hidratación en el entorno soportado. Registrar conteo de renders con una ráfaga de deltas.

## Fuera de alcance
Modificar el documento editable de TipTap o agregar soporte de matemáticas/Mermaid al esquema del editor; esos nodos requieren una decisión explícita de compatibilidad.
