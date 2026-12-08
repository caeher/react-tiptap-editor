# 002 — Ecuaciones LaTeX inline y en bloque con KaTeX

Prioridad: P1. Estado: pending. Dependencias entre issues: 001. Habilita fórmulas de 007 y targets de ecuaciones en 006.

## Contexto

El editor actual no tiene nodos matemáticos. El streaming ya acepta un plugin math, pero su renderer no proporciona edición TipTap ni garantiza conservación de `_`/`*` en LaTeX. La fuente TeX debe sobrevivir sin convertirse en marks Markdown.

## Alcance

Factory `mathPlugin(options)` desde `/plugins/math`, ecuaciones inline/bloque, edición de fuente, inserción slash/toolbar y preview común. CSS en `/plugins/math/style` más CSS/fonts KaTeX explícitos. Etiquetas opcionales para 006.

## Fuera de alcance

Cálculo simbólico, ejecución TeX, paquetes LaTeX arbitrarios, importar documentos `.tex`, MathJax simultáneo o numeración automática propia del renderer. mhchem se habilita en 007.

## Diseño técnico

### Elección del motor

| Opción | Ventajas relevantes | Coste/límite | Decisión |
| --- | --- | --- | --- |
| KaTeX | API de render síncrona, HTML+MathML, uso en servidor, extensión mhchem; ya figura en devDependencies del repo | Subconjunto de TeX; sin toda la exploración asistiva de MathJax; CSS/fonts explícitos | Motor inicial, aislado y cargado solo por el plugin |
| MathJax 4 | TeX/MathML/AsciiMath, SVG/CHTML, texto hablado y explorador de expresiones | Integración de componentes, fonts y procesamiento asíncrono más compleja en NodeViews editables | Reconsiderar si las pruebas de accesibilidad o el corpus TeX exceden KaTeX |

La preferencia por KaTeX es una decisión de integración, no un benchmark de tamaño/velocidad realizado aquí. [KaTeX API](https://katex.org/docs/api) y [funciones soportadas](https://katex.org/docs/supported.html) describen el render y sus límites; [MathJax](https://docs.mathjax.org/en/latest/basic/mathjax.html) documenta los formatos y su asistencia interactiva. Antes de cerrar, medir un corpus de 100 ecuaciones con tiempo de render y bytes gzip de un consumidor aislado, registrando entorno y resultado, sin inventar umbrales previos.

Nodos `scientificMathInline` (átomo inline) y `scientificMathBlock` (bloque) guardan `latex` original y `label?`, nunca HTML del renderer. NodeView con fuente editable en diálogo accesible, guardar/cancelar, Escape, foco de vuelta y Enter definido; editar confirma una transacción. Evitar que Typography transforme comillas/comandos dentro de nodos o borrador. Configurar `trust:false`, `output:'htmlAndMathml'`, límites de expansión (`maxExpand`) y tamaño (`maxSize`) razonables documentados. Las macros vienen de opciones de la aplicación, copiadas por render/instancia para evitar contaminación entre documentos; no ejecutar definiciones persistentes globales.

El codec inline se ejecuta antes de énfasis; no actúa en code spans/fences ni sobre dólares escapados. Un `$` de apertura exige contenido inmediato sin espacio; cierre sin espacio previo y no seguido por dígito, sin salto de línea; `$$` pertenece al bloque. Esto mantiene `precio $5 y $10` como texto. Entrada ambigua se puede insertar explícitamente con el comando o escapar; documentarlo. Para dólares literales dentro de TeX conservar `\$`. Delimitadores incompletos se conservan como fuente.

Bloques `$$` en líneas propias, contenido multilínea sin interpretar Markdown. El serializer elige inline o bloque según tipo; conserva la fuente interior y normaliza solo los delimitadores/salto final. El registro de 001 permite campos `label` y target de tipo `equation`; la numeración de 006 se dibuja fuera de KaTeX para no duplicar `\tag`. Rechazar combinación de etiqueta numerada y `\tag` con diagnóstico, conservando TeX.

Renderer diferido, fuente visible durante carga/error y en SSR; no auto-render global sobre DOM ni mutaciones fuera de su NodeView. MathML accesible y botón con nombre; evitar doble lectura del HTML visual y MathML. Error TeX visible con fuente recuperable y diagnóstico sin modificar documento. Dos editores con temas/macros distintos deben aislarse.

## Dependencias y versiones

Consulta 2026-12-07: [katex 0.19.1](https://registry.npmjs.org/katex/latest), MIT, peer opcional propuesto `^0.19.1`; ya es devDependency local. Alternativa investigada: [mathjax 4.1.3](https://registry.npmjs.org/mathjax/latest), Apache-2.0. No instalar MathJax para este plugin. React/TipTap/Vitest de la base de 001. Incluir CSS/fonts en la guía y comprobar resolución en tarball/SSR.

## Sintaxis Markdown

```markdown
La energía es $E=mc^2$ y la incertidumbre $\sigma_x$.

$$
\int_0^1 x^2\,dx = \frac{1}{3}
$$

$$ {#eq:energia}
E=mc^2
$$
```

La etiqueta en la línea de apertura es una extensión local optativa, no TeX. Referir con `[@eq:energia]` requiere 006. Sin 006 la etiqueta se conserva y no se muestra una referencia resuelta. Sin math y con `preserve`, queda fuente opaca según 001.

## Criterios de aceptación verificables

- [ ] Entrada inicial, pegado y `setContent` producen nodos inline/bloque; al reabrir no aparecen marks de énfasis dentro del TeX.
- [ ] Insertar/editar/cancelar con teclado funciona; guardar equivale a un undo; preview no permite edición.
- [ ] Matrices, fracciones, índices, comandos no soportados, bloques vacíos e incompletos conservan fuente; errores no afectan párrafos vecinos.
- [ ] Sin plugin no se carga KaTeX; con plugin SSR no toca DOM y carga fallida deja fuente accesible.
- [ ] Claro/oscuro/system, `unstyled`, copy de fuente, MathML y CSS/fonts funcionan en consumidor empaquetado.

## Pruebas requeridas (Vitest)

`tests/plugins-math.test.tsx`: round-trip de corpus TeX real, `\$`, monedas, código, `_`, `*`, backslashes, Unicode, multiline, etiquetas y parsing incremental. UI/undo/read-only, Strict Mode, macros aisladas, `trust:false` frente a `\href`/`\includegraphics`, expansión excesiva y error renderer. Un grupo usa KaTeX real para comprobar HTML+MathML; mocks solo para latencia/fallo de import. Complementar con revisión visual/accesible en playground y prueba de bundle de 001.

## Documentación a actualizar

README: instalación KaTeX/CSS, opt-in y límites TeX. Docs-app: ejemplos inline/bloque, sintaxis/escapes, tabla KaTeX/MathJax y accesibilidad. Playground: ecuaciones válidas/inválidas y editor/preview en ambos temas. Guía/matriz streaming: habilitación por capacidades reales; no tratar un plugin Streamdown como `EditorPlugin`.
