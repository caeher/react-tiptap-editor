# Plan de plugins científicos

Estado de implementación: 001–007 implementados; 008–010 pendientes. Fecha de investigación: **2026-12-07**.
Este índice conserva el diseño y el orden de trabajo; los estados por issue se reflejan en [queue.json](queue.json).

## Base revisada

- [README](../README.md), `src/`, `src/components/editor/EditorConfig.ts` y `src/components/editor/extensions/index.ts` (`createEditorExtensions`). No existe `src/config` en este checkout.
- `Editor` y `ContentEditorPreview` comparten extensiones; ambos leen `editor.storage.markdown.getMarkdown()`. El contenido controlado entra con `setContent`; `src/streaming/insertion.ts` también depende del parser de `tiptap-markdown` y convierte mediante HTML.
- La configuración tiene `features`, `customSlashItems`, tema y modo `unstyled`. La toolbar tiene `toolbarExtra`, pero no un registro de contribuciones. Los comandos slash actuales borran su propio disparador.
- `package.json` publica raíz ESM/CJS y streaming ESM separado; `tsup.config.ts` externaliza TipTap y Markdown. `sideEffects: ["*.css"]` ya protege CSS. Shiki ya es una dependencia del núcleo; no se intentará quitar en esta entrega.
- Las dependencias Streamdown se instalan transitivamente hoy aunque su entrada esté aislada. La promesa nueva es que **ningún motor científico adicional** se importe desde la raíz; tampoco se romperá la instalación actual de streaming.
- `validation/package-smoke.json` registra `require()` fallido con `Cannot read properties of undefined (reading 'Extension')` para React 18/19. Es evidencia previa, no una reproducción realizada en esta tarea. El smoke actual solo avisa: 001 debe convertirlo en una aserción.
- Vitest usa jsdom e incluye solo `tests/**/*.test.tsx`; los nuevos tests seguirán ese patrón o ampliarán explícitamente el include. No hay `node_modules` en este checkout.

## Orden de ejecución

El orden de este índice y de [queue.json](queue.json) coincide. Primero fundamentos y capacidades útiles a casi toda investigación, después especialidades y ayudas de navegación. Todos son opt-in y pueden usarse individualmente salvo dependencias explícitas.

| ID | Prioridad | Issue | Requiere |
| --- | --- | --- | --- |
| 001 | P0 | [Infraestructura pública de plugins y empaquetado](001-infraestructura-plugins.md) | — |
| 002 | P1 | [Ecuaciones LaTeX con KaTeX](002-matematicas-latex.md) | 001 |
| 003 | P1 | [Citas y bibliografía BibTeX/CSL](003-citas-bibliografia.md) | 001 |
| 004 | P1 | [Notas al pie](004-notas-al-pie.md) | 001 |
| 005 | P1 | [Figuras y tablas con pies y numeración](005-figuras-tablas.md) | 001 |
| 006 | P1 | [Referencias cruzadas y etiquetas estables](006-referencias-cruzadas.md) | 001, 002, 005 |
| 007 | P2 | [Química SMILES y fórmulas mhchem](007-quimica-smiles.md) | 001; 002 solo para fórmulas |
| 008 | P2 | [Diagramas Mermaid con edición y preview](008-diagramas-mermaid.md) | 001 |
| 009 | P2 | [Tabla de contenidos](009-tabla-contenidos.md) | 001, 006 |
| 010 | P3 | [Callouts, teoremas y demostraciones](010-callouts-teoremas.md) | 001; 006 para referencias |

## Decisiones transversales

Markdown es el formato persistido; SVG, números, bibliografía compuesta y TOC son vistas derivadas. Los plugins registran nodos y codecs síncronos al crear el schema; solo los motores visuales se cargan de forma diferida. Editor y preview usan el mismo conjunto. No se cambian plugins en una instancia viva: se guarda Markdown y se remonta explícitamente.

El dialecto científico se documentará como extensión de Markdown, con ejemplos de degradación en lectores externos. Dólares y citas siguen convenciones habituales; directivas `:::…`, atributos `{#…}` y bloques `bibliography`/`toc` son convenciones de esta librería, no CommonMark. Los fences internos deben ser más cortos que los externos al mostrar ejemplos. Code spans, fences ordinarios y escapes nunca se reinterpretan como ciencia.

Sin plugins, el comportamiento actual sigue igual. Para abrir documentos científicos con plugins faltantes se propondrá `unknownPluginSyntax: 'preserve'` (001), que conserva construcciones conocidas como fuente opaca; el modo legado no promete un round-trip científico. Un error de renderer nunca debe sustituir la fuente persistida. Cada issue exige pruebas de parseo → edición → serialización → reapertura, accesibilidad, preview de solo lectura y aislamiento.

No se incluyen ejecución de código, notebooks, cálculo simbólico, gráficas estadísticas interactivas, revisión colaborativa, exportación editorial PDF/DOCX/JATS ni gestores bibliográficos remotos. Aportan otra plataforma o requieren servicios; las necesidades inmediatas están cubiertas por texto, imágenes, tablas y los diez issues seleccionados.

## Fuentes y versiones

Las versiones se consultaron en `latest` del registro npm el 2026-12-07 mediante BrowserOS neo; no están instaladas ni validadas en conjunto. Las fuentes y diferencias entre documentación y registro están en cada issue. Revalidar versiones, licencias transitivas y soporte antes de implementar; no usar `latest` como rango de producción. Las versiones existentes de TipTap 3.35.1, `tiptap-markdown` 0.9.0 y Vitest ^5.1.2 provienen del manifiesto/lockfile local, no se presentan como últimas.

## Validación del plan

Validar JSON, unicidad de IDs, existencia de archivos, correspondencia de títulos, orden topológico de dependencias obligatorias y `git diff --check`. Al implementar, cada issue requiere Vitest y las comprobaciones aplicables de tipos, build, consumidores de tarball y demos. Esta entrega documental no ejecuta las pruebas de producto ni instala paquetes.
