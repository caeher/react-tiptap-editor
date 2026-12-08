# 005 — Figuras y tablas con pies, etiquetas y numeración

Prioridad: P1. Estado: pending. Dependencias entre issues: 001. Publica targets para 006; no depende de 006 para mostrar números.

## Contexto

Ya existen imágenes y TableKit, pero carecen de pies semánticos, etiquetas y numeración. Reemplazarlos por nodos incompatibles rompería documentos existentes y controles de tabla/imagen.

## Alcance

`figuresPlugin` en `/plugins/figures`, wrapper de figura y wrapper de tabla con pie editable, etiqueta estable opcional, numeración separada por tipo, accesibilidad y `/plugins/figures/style`. Imagen, SMILES o Mermaid pueden ser el cuerpo de una figura si su plugin también está activo.

## Fuera de alcance

Gestión de archivos/DAM, paneles a/b/c, flotantes/paginación editorial, tablas de cálculo, gráficos estadísticos nuevos y referencias cruzadas (006).

## Diseño técnico

Nodos `scientificFigure` y `scientificTable` contienen un cuerpo y un `scientificCaption`; el cuerpo de tabla contiene **el table existente**, no otro schema de celdas. Figura permite una imagen existente o un bloque visual que declare capability `figureBody` en 001. El pie admite texto, marks y inline math/citas cuando estén activos, no bloques arbitrarios ni otra figura. DOM con `figure/figcaption`; tabla con relación accesible al pie y encabezados TableKit conservados. `alt` de imagen describe contenido; el pie explica contexto y no lo reemplaza.

Numeración derivada por orden documental, dos secuencias `figure` y `table`; labels `fig:id` y `tbl:id` son opcionales para lectura, necesarias para referencias. Un servicio de numeración ligero común de 001 evita que 006 recalcule con reglas distintas; no persistir números en attrs ni Markdown. Caption UI muestra prefijo localizado configurable por aplicación. No renumerar en transacciones de documento ni emitir onChange por cálculos.

No convertir automáticamente imágenes/tablas existentes: comando explícito «Añadir pie» envuelve la selección, y «Quitar pie» desenvuelve preservando cuerpo. Mantener comandos TableKit, resizing, barras existentes, `theme` Shiki y política de imágenes/upload del consumidor. `features.table=false`/`features.image=false` deshabilita inserciones de esos cuerpos; `preserve` mantiene fuente importada incompatible. Wrappers no deben resucitar features deshabilitadas. Un body de plugin ausente queda opaco, sin descartar el pie.

El codec usa directivas balanceadas, no HTML raw (`html:false`). Longitud de delimitador colon mayor que cualquier directiva anidada, mínimo tres; el serializer la aumenta si hace falta. ID es ASCII alfanumérico más `_`/`-`, con prefijo de tipo. `caption:` es un párrafo final reservado dentro del wrapper, obligatorio aunque vacío y no se admite como otro bloque libre; su contenido usa parsing inline. Fences internos se consumen antes de buscar cierre/directivas/caption. Los IDs duplicados se señalan y no se renombrarán automáticamente al importar; al duplicar por comando/paste estructurado se asigna nuevo ID y se advierte que referencias externas no cambian.

## Dependencias y versiones

Sin nuevo motor. TipTap/TableKit/Image 3.35.1 según base local; compatibilidad con la familia adoptada por 001. Reutilizar upload/política de URLs actual, sin nuevas llamadas de red del plugin. Math/citas/chemistry/diagrams son dependencias funcionales opcionales del contenido, nunca imports estáticos.

## Sintaxis Markdown

````markdown
:::figure {#fig:micrografia}
![Células vistas a 40x](https://example.org/celulas.png)

caption: Micrografía de la muestra, escala de 10 µm.
:::

:::table {#tbl:resultados}
| Grupo | Media |
| --- | --- |
| A | 3.2 |

caption: Medias de tres réplicas.
:::
````

Sin `{#…}` el wrapper sigue siendo válido y se numera. Imágenes y tablas GFM sin wrapper conservan su sintaxis y no se numeran. Una figura con diagrama puede sustituir la imagen por un fence `mermaid` (008) o `smiles` (007). Los pies no guardan prefijos «Figura 1» generados.

## Criterios de aceptación verificables

- [ ] Figuras y tablas con pie sobreviven round-trip; Markdown previo sin wrappers conserva estructura/controles.
- [ ] Insertar/quitar wrapper preserva cuerpo, alt, attrs de tabla e historial; mover/borrar recalcula secuencias independientes.
- [ ] Pies tienen asociación accesible; `alt` no desaparece; etiquetas duplicadas producen diagnóstico.
- [ ] Preview muestra los mismos pies/números; plugins de cuerpo ausentes conservan fuente; features core deshabilitadas se respetan.
- [ ] La raíz no importa este plugin y no se añade otra implementación de TableKit/Image.

## Pruebas requeridas (Vitest)

`tests/plugins-figures.test.tsx`: wrappers, captions vacíos/con marks, escape de `caption:`, IDs y directivas anidadas/fences. Tabla real con edición de filas/columnas, encabezados y resizing attrs; imágenes con upload resuelto y URL relativa. Mover/duplicar/undo/redo, numeración, two-editor isolation y preview. Integración optativa math/citations y posteriormente SMILES/Mermaid; fuente opaca si están ausentes.

## Documentación a actualizar

README: factory, CSS, diferencia entre imagen/tabla ordinaria y científica. Docs-app: pies vs alt, gramática de directivas, numbering y combinación con cuerpos optativos. Playground: artículo con dos figuras y dos tablas y controles de reordenación/editor/preview. Matriz streaming: wrappers requieren plugin y contenidos requeridos.
