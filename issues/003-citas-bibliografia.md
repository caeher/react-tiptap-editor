# 003 — Citas y bibliografía BibTeX/CSL

Prioridad: P1. Estado: pending. Dependencias entre issues: 001. No requiere notas al pie ni referencias cruzadas.

## Contexto

Las fuentes, sus claves y un formato bibliográfico consistente son esenciales para investigación. El editor actual guarda Markdown sin un modelo de citas. Un string bibliográfico ya formateado pierde claves y no permite cambiar de estilo.

## Alcance

`citationsPlugin` desde `/plugins/citations`: importar BibTeX/CSL-JSON proporcionado por la aplicación, insertar clusters de citas, editar localizadores, resolver claves y producir bibliografía. Estilos iniciales autor-fecha y numérico, con plantilla CSL/locale aportados por la aplicación. CSS `/plugins/citations/style`.

## Fuera de alcance

Zotero/Mendeley, búsqueda DOI/ISBN, fetching de archivos/estilos desde Markdown, sincronización remota, edición bibliográfica completa, estilos de citas en notas (requieren semántica adicional), todo el dialecto Pandoc y un catálogo CSL completo incluido en el bundle.

## Diseño técnico

Nodo inline `scientificCitation` conserva lista ordenada `{key, locator?, label?, prefix?, suffix?, suppressAuthor?}`; rendering derivado. Identidad del cluster independiente de sus claves. Diálogo accesible para buscar entre registros locales y editar uno o varios ítems. Distinguir claves bibliográficas de prefijos reservados `fig:`, `tbl:`, `eq:`, `sec:`, `thm:` (006); claves BibTeX con esos prefijos se rechazan al importar con diagnóstico y propuesta de renombrado, nunca se reinterpretan silenciosamente.

Modelo `references` externo inmutable con revisión e IDs estables; convertir BibTeX a CSL-JSON al cargar, conservando el BibTeX original para exportar sin pérdidas de campos. Un bloque `bibliography` opcional embebido permite documentos autocontenidos; máximo uno de cada tipo fuente, sin fusión implícita entre fuente externa y embebida: la factory exige política `source:'external'|'embedded'`. Duplicados de clave son error visible. La aplicación obtiene cambios de datos externos por su propio estado; `onChange` del editor sigue siendo solo Markdown. Un bloque `:::references` define ubicación de la bibliografía generada, sin persistir HTML ni lista formateada.

Elegir módulos [Citation.js](https://citation.js.org/api/0.8/) (`core`, `plugin-bibtex`, `plugin-csl`) en entrada aislada; evitar umbrella `citation-js` y plugins de red. La composición de clusters **debe ser documental y con estado CSL**, no `format('citation')` independiente por nodo: usar el motor citeproc expuesto por la integración o una fachada `CitationProcessor` propia que procese orden de clusters y bibliografía juntos. Spike con desambiguación autor/año y renumeración numérica obligatorio. Si el módulo no expone lo necesario, el adaptador usa citeproc directamente, con dependencia/licencia declarada; no simular CSL mediante templates manuales.

Reprocesar tras cambios de clusters, fuente, estilo o locale; cache por revisión documental. Carga diferida del procesador, fuente visible hasta completar, ignorar resultados de revisión anterior. Datos CSL rich text se filtran a un subconjunto de marks seguro o texto; no inyectar HTML arbitrario del registro. URLs con política explícita de protocolos; no cargar recursos de una referencia. Nota: `plugin-csl` es MIT, pero su procesador transitivo puede tener otra licencia; registrar atribuciones concretas antes de distribuirlo.

## Dependencias y versiones

Verificadas el 2026-12-07: [@citation-js/core 0.9.0](https://registry.npmjs.org/@citation-js/core/latest), [plugin-bibtex 0.9.0](https://registry.npmjs.org/@citation-js/plugin-bibtex/latest), [plugin-csl 0.9.0](https://registry.npmjs.org/@citation-js/plugin-csl/latest), MIT; peers opcionales `^0.9.0`. [citeproc 2.5.0](https://registry.npmjs.org/citeproc/latest) declara `CPAL-1.0 OR AGPL-1.0`; comprobar versión realmente resuelta y obligaciones/atribución de la opción escogida en el spike, sin asumir MIT transitivo. No añadir dependencia directa citeproc si el adaptador modular ya proporciona acceso suficiente. Estilos/locale CSL se suministran explícitamente con su procedencia/licencia.

## Sintaxis Markdown

````markdown
Un resultado reproducido [@doe2024, p. 12; @roe2023].
Sin autor en la cita [-@doe2024].

```bibliography bibtex
@article{doe2024, title={Método}, author={Doe, Jane}, year={2024}}
@article{roe2023, title={Datos}, author={Roe, Alex}, year={2023}}
```

:::references
:::
````

Alternativa embebida: fence `bibliography csl-json` cuyo cuerpo es un array CSL-JSON. Gramática inicial: clusters entre corchetes, `;` separa ítems, `-@` suprime autor y localizador `p.`/`pp.` seguido de texto; prefix/suffix se serializan con escapes y reglas publicadas antes de ampliar la UI. No admitir citas narrativas `@clave` solas en v1. Citas en código o `\[@…]` quedan literales. El Markdown no contiene el texto bibliográfico derivado. Sin bloque embebido, documentar que se debe transportar el sidecar externo para resolver citas.

## Criterios de aceptación verificables

- [ ] Importación BibTeX/CSL-JSON preserva claves, Unicode y fuente; error de formato/duplicados es visible y no borra datos.
- [ ] Clusters múltiples, localizadores y supresión de autor sobreviven guardar/reabrir; claves desconocidas quedan visibles como pendientes.
- [ ] Fixtures autor-fecha verifican desambiguación y sufijos; numéricos verifican renumeración al mover/eliminar citas y bibliografía sin entradas huérfanas.
- [ ] Cambiar estilo/locale actualiza editor/preview sin cambiar Markdown de citas ni añadir pasos de undo.
- [ ] No hay red implícita, ni HTML ejecutable, ni Citation.js en root bundle; licencia/atribución del procesador documentada.

## Pruebas requeridas (Vitest)

`tests/plugins-citations.test.tsx`: codecs round-trip, escaping de separadores, claves reservadas, BibTeX con llaves/macros/acentos, CSL-JSON inválido y registros duplicados. Procesador real con corpus y salidas esperadas autor-fecha/numérico, localizadores y orden documental. Dos editores con fuentes/estilos distintos, imports rechazados, revisión obsoleta, edición/cancelación/undo, solo lectura y SSR. No usar snapshots de HTML gigantes como única prueba bibliográfica.

## Documentación a actualizar

README: peers optativos, fuentes externas/embebidas y CSS. Docs-app: búsqueda/inserción, estilo/locale, portabilidad del sidecar, licencia transitiva y limitaciones de gramática. Playground: dos estilos, referencias faltantes y bibliografía en editor/preview. Streaming: diagnóstico de citas si el destino no tiene plugin/fuente.
