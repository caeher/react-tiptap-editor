# 010 — Callouts, teoremas y demostraciones

Prioridad: P3. Estado: pending. Dependencias entre issues: 001. 006 es opcional para resolver referencias; 002/003/004 son opcionales para contenido interior.

## Contexto

Una investigación necesita distinguir advertencias metodológicas, definiciones, resultados y demostraciones. Blockquotes no expresan esos roles y no guardan título/identidad semántica. Este plugin aporta organización; por eso queda después de las capacidades de datos y referencias.

## Alcance

`calloutsPlugin` en `/plugins/callouts`, bloques `note`, `warning`, `definition`, `theorem`, `lemma`, `proof`, título opcional, contenido editable de bloques y CSS `/plugins/callouts/style`. Numeración de teoremas/lemas y targets opcionales `thm:` compatibles con 006.

## Fuera de alcance

Verificación de pruebas, ejecutar asistentes formales, macros LaTeX de entornos, tipos arbitrarios con HTML inyectado, numeración por capítulo o exportación editorial amsthm.

## Diseño técnico

Nodo `scientificCallout` con attrs `{kind,title?,label?}` y `block+`; contenido sigue schema/core/features/plugins activos. No reemplazar blockquote existente. `theorem`/`lemma` comparten secuencia por orden de aparición (1,2,3); `note`/`warning`/`definition`/`proof` no se numeran en v1. Título y prefijo localizados se dibujan separados del contenido; números nunca se persisten. Una demostración muestra «Demostración» y cierre visual opcional, no agrega un carácter QED al texto guardado. `label` solo permitido en theorem/lemma inicialmente y se publica vía targetProvider de 001; 006 puede resolver `[@thm:id]` sin que callouts lo importe.

Directivas balanceadas con nombre/kind, título JSON entre comillas y label opcional; un parser de bloques consume encabezado, hijos y cierre con longitud de colones igual a apertura. Para anidar, apertura externa más larga que interna. Límite inicial de profundidad 8 configurable, error conservado como fuente opaca si se supera o no cierra; nunca cerrar arbitrariamente sobre un fence de código. Serialización usa la mínima longitud segura y escapa comillas del título como JSON. Rechazar kinds/attrs desconocidos con diagnóstico y fuente intacta. El codec se comparte con la infraestructura de directivas de 005, sin copiar parsers incompatibles.

UI slash para los seis tipos, toolbar para convertir wrapper seleccionado, editar título/kind y desenvolver sin perder hijos. Mantener selección, un paso de undo y navegación con teclado. Preview sin controles. `note` no usa role alert que anuncie todo el bloque al montar; warning semántico con encabezado/icono y texto, sin depender solo de color. Respetar `unstyled`/temas y no mover contenido al cambiar aspecto.

## Dependencias y versiones

Sin biblioteca runtime nueva; TipTap/React/codecs y registro de targets de 001. Reusar utilidades de directivas de 005 si ya existen por orden de cola, pero no depender del plugin figures al ejecutarse. No añadir `remark-directive`/otro procesador Markdown como segunda cadena de parseo.

## Sintaxis Markdown

````markdown
:::callout warning "Límite del muestreo"
Los resultados no representan toda la población.
:::

::::theorem "Convergencia" {#thm:convergencia}
La sucesión converge bajo las hipótesis indicadas.

:::proof
Aplicamos el criterio de Cauchy.
:::
::::
````

`:::lemma`/`:::definition`/`:::proof` siguen la misma forma; `:::callout note` cubre notas informativas. Título y label son opcionales. Teoremas/lemas sin label se numeran, pero no tienen referencias persistentes hasta etiquetarlos; esto difiere deliberadamente de ecuaciones, que se numeran solo etiquetadas. Sin plugin usar `preserve` de 001 para evitar degradación de directivas a párrafos.

## Criterios de aceptación verificables

- [ ] Los seis tipos y títulos sobreviven round-trip con listas, ecuaciones y código interiores según plugins activos.
- [ ] Directivas anidadas, cierre incompleto, profundidad excesiva y kind desconocido no pierden contenido.
- [ ] Convertir/desenvolver wrapper y editar título funciona con teclado y undo/redo; blockquote previo no cambia.
- [ ] Numeración compartida theorem/lemma coincide en editor/preview, no se persiste y resuelve targets con 006 cuando está instalado.
- [ ] Claro/oscuro y `unstyled` conservan semántica accesible y no agregan anuncios alert al montar.

## Pruebas requeridas (Vitest)

`tests/plugins-callouts.test.tsx`: grammar/JSON escaping de títulos, longitudes de delimitador, fences internos y anidamiento; fuente opaca malformada. Transacciones de insertar/convertir/desenvolver, selección, contenido controlado y readonly. Math/citas/notas opcionales, renumerar/mover/undo y referencia a theorem faltante/restaurado. Verificar atributos DOM accesibles/cleanup y que no se emite onChange al recalcular números.

## Documentación a actualizar

README: factory/CSS y ejemplo. Docs-app: tipos, gramática/anidamiento, numeración y límites semánticos. Playground: nota, advertencia, teorema con demostración y math, comparación editor/preview. Matriz streaming: directivas preservadas y diagnóstico de capacidades requeridas.
