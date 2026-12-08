# 009 — Tabla de contenidos derivada del documento

Prioridad: P2. Estado: pending. Dependencias entre issues: 001, 006.

## Contexto

Artículos largos necesitan navegación por secciones. El componente `docs-app/src/components/TableOfContents.tsx` pertenece al sitio de documentación; no representa los headings del documento del usuario ni constituye un plugin del editor.

## Alcance

`tocPlugin` en `/plugins/toc`: bloque TOC persistido como intención, vista derivada de headings actuales, selección de niveles H1–H4, navegación y CSS `/plugins/toc/style`. Reutiliza identidad/índice de secciones de 006.

## Fuera de alcance

Páginas de imprenta, TOC de varios documentos, numeración independiente, headings H5/H6 sin ampliar el core en otro trabajo, lista de figuras/tablas y sidebar de la app anfitriona.

## Diseño técnico

Nodo `scientificTableOfContents` guarda opciones `{minLevel,maxLevel,title}`; contenido generado no se inserta como lista editable ni se exporta. Una única fuente de headings y labels con 006. Headings etiquetados usan su ID persistido; headings sin etiqueta usan anchor derivado efímero por documento, con sufijo determinista para duplicados, sin introducir attrs/Markdown al solo activar TOC. No prometer enlaces externos estables a headings sin etiqueta. Extraer título textual de marks y nodos inline (math aporta fuente/alternativa), excluyendo contenido del propio TOC y evitando ejecuciones de renderers.

Recalcular al cambiar headings/posiciones, no por movimientos de cursor. Usar estructura de lista accesible con niveles saltados según reglas de 006 y enlace con nombre; seleccionar entrada desplaza/enfoca heading respetando readonly y reduced-motion. En editor no cambiar contenido al navegar. Preview deriva las mismas entradas. Varios TOC con opciones distintas pueden coexistir y no comparten IDs DOM. Títulos duplicados y vacíos tienen política explícita: duplicados visibles con anchors distintos; vacíos omitidos. `features.headings=false` deja TOC vacío con explicación, sin convertir párrafos en headings.

## Dependencias y versiones

Sin biblioteca runtime nueva. TipTap/React de 001 e índice de secciones de 006. No usar un crawler DOM de la docs-app ni un paquete que importe motores científicos para extraer títulos. Sidebar externo futuro puede consumir snapshot readonly del índice, sin alterar este contrato inicial.

## Sintaxis Markdown

````markdown
```toc
{"minLevel":1,"maxLevel":3,"title":"Contenido"}
```
````

JSON acotado a esas tres claves, niveles enteros 1–4 y min<=max, título de texto máximo documentado; fence vacío usa defaults (1,4,"Contenido"). Opciones inválidas/unknown keys conservan fuente y diagnóstico, no se silencian. Sin plugin, fence de código/fuente opaca según 001. Exportar solo bloque de intención, nunca los enlaces calculados.

## Criterios de aceptación verificables

- [ ] Editar/mover/eliminar headings actualiza TOC y navegación, sin modificar Markdown ni generar undo por el cálculo.
- [ ] Duplicados, labels explícitos, saltos de nivel, títulos con math/citas y headings vacíos siguen política documentada.
- [ ] Rango de niveles/título sobrevive round-trip; opciones inválidas preservan fuente.
- [ ] Preview, teclado, reduced-motion y dos instancias funcionan; headings deshabilitados no producen enlaces rotos.
- [ ] Importar raíz sin plugin no añade TOC ni sus listeners; no hay renderer pesado en su subruta.

## Pruebas requeridas (Vitest)

`tests/plugins-toc.test.tsx`: codec de JSON/defaults/errores, snapshot de entradas (no solo HTML), mutaciones reales de heading, labels estables y anchors efímeros duplicados. Math/citas en títulos con y sin respectivos plugins, varios TOC, readonly, teclado/foco, cleanup y ausencia de onChange al navegar/recalcular. Comprobar que links coinciden con anchors de 006.

## Documentación a actualizar

README: factory/CSS y alcance H1–H4. Docs-app: TOC del documento, opciones y estabilidad de labels; no confundir con TOC del sitio. Playground: artículo largo con dos TOC/rangos y preview. Streaming: conservar fence de intención y diagnosticar plugin ausente en handoff.
