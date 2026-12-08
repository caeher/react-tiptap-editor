# 007 — Química: estructuras SMILES 2D y fórmulas mhchem

Prioridad: P2. Estado: pending. Dependencias entre issues: 001; 002 requerido solo para la opción de fórmulas. 005/006 opcionales para pies y referencias.

## Contexto

La química necesita dos representaciones distintas: estructura molecular 2D y notación textual con índices/cargas. SMILES describe conectividad, no una fórmula tipográfica; mhchem no sustituye un dibujo estructural.

## Alcance

`chemistryPlugin({structures:true, formulas:false})` por defecto desde `/plugins/chemistry`; SMILES de moléculas y reacciones, temas claro/oscuro, edición de fuente y preview. `formulas:true` requiere math activo y habilita mhchem. CSS `/plugins/chemistry/style`. Ningún usuario de estructuras debe cargar KaTeX por esta opción predeterminada.

## Fuera de alcance

Editor de enlaces/átomos con ratón, conformaciones 3D, cálculo químico/balanceo, validación de viabilidad de reacciones, formatos MOL/SDF/InChI, nomenclatura IUPAC y overlays cuantitativos/atom highlights editables en v1.

## Diseño técnico

Elegir [SmilesDrawer](https://reymond-group.github.io/smilesDrawer/): biblioteca JS para SMILES, SVG/canvas y temas, sin servidor químico. La [guía oficial](https://reymond-group.github.io/smilesDrawer/getting-started/) documenta `SmiDrawer.draw()` para moléculas/reacciones, `parse` → `SvgDrawer`/`Drawer`, y `parseReaction` → `ReactionDrawer`. **Sí soporta reacciones** en la API documentada; no limitar el diseño a una molécula por asumir que no las soporta. El encabezado del sitio anuncia v2.2.1 mientras npm `latest` devuelve 2.4.2: validar estas firmas en el paquete fijado durante implementación y dejar fixture de cada API, sin asumir equivalencia del sitio y tarball.

Nodo bloque `scientificChemicalStructure` guarda fuente SMILES exacta, `kind:'molecule'|'reaction'`, label/alt opcionales y opciones visuales validadas; SVG/canvas nunca persistidos. Usar SVG por defecto para zoom/impresión, dentro de contenedor propio con nombre accesible y fuente copiable. Ofrecer adapter `renderer:'svg'|'canvas'` si el paquete fijado soporta ambos para el kind solicitado: molécula en ambos, reacción SVG como mínimo; no prometer canvas de reacciones sin fixture. Canvas requiere alternativa textual equivalente. No usar `apply()` global que busca atributos en todo el documento; dibujar solo en ref de NodeView. Una molécula admite formas aromática/Kekulé, cargas/isótopos, estereoquímica y componentes desconectados **según cobertura real del parser**, conservando la fuente aun si falla.

Clasificar un fence `smiles` como reacción solo si tiene separadores `>` en la forma soportada; parsear con API correspondiente. Reacciones `reactants>reagents>products`, incluido `reactants>>products`; componentes separados por `.`. Se dibuja la representación, no se infiere mecanismo ni balance. Un SMILES inválido queda editable con error local, sin truncar anillos/cargas ni normalizar la fuente a otra molécula.

Resolver claro/oscuro/system según 001 y mapear a temas del renderer, redibujando sin transacción. SVG responsive por viewBox y dimensiones controladas; validar límites de entrada antes de parser/render (propuesta inicial 20 000 caracteres, con opción de aplicación), nunca cargar URL en contenido. Descartar renders obsoletos, limpiar SVG/listeners al destruir y no tocar DOM en import/SSR. Capacidad `figureBody` permite wrapper 005 sin dependencia de import. Labels con pie pertenecen al wrapper, no duplicarlos dentro de la estructura.

Fórmulas: `formulas:true` declara dependencia runtime `math` y carga diferida `katex/contrib/mhchem` antes del primer render químico, usando la **misma instancia** de KaTeX que 002. mhchem se registra mediante una contribución de render de math (extender el contrato de renderer de 001 si hace falta), no con otro codec `$` ni otro nodo math. No renderizar prematuramente `\ce` como comando desconocido mientras carga. [KaTeX mhchem](https://katex.org/docs/libs) es extensión oficial: `$\ce{H2O}$`, `$\ce{SO4^2-}$`, `$\ce{2 H2 + O2 -> 2 H2O}$`; conserva subscripts/cargas como TeX, no como HTML `<sub>`. Chemistry solo estructuras debe funcionar sin math; formulas:true sin math falla al componer con mensaje claro.

## Dependencias y versiones

Verificadas 2026-12-07: [smiles-drawer 2.4.2](https://registry.npmjs.org/smiles-drawer/latest), MIT; peer opcional `^2.4.2`, renderer diferido. [katex 0.19.1](https://registry.npmjs.org/katex/latest), MIT, solo para fórmulas con 002; mhchem viene en ese paquete, sin peer separado llamado mhchem. Verificar tipos/exports ESM-CJS del tarball con adaptador local tipado si no ofrece declaraciones adecuadas. No depender de un global CDN.

## Sintaxis Markdown

````markdown
```smiles
CC(=O)Oc1ccccc1C(=O)O
```

```smiles
CCO.O=O>>CC=O.O
```

Agua $\ce{H2O}$; sulfato $\ce{SO4^2-}$.

$$
\ce{2 H2 + O2 -> 2 H2O}
$$
````

SMILES es un bloque, no interpretación automática de texto de párrafo. Tema de aplicación no se serializa. Usar figura de 005 para alt/pie/label científicos; bloque independiente utiliza nombre accesible por defecto más fuente. Sin plugin, el fence queda código o fuente opaca según 001; con fórmulas deshabilitadas se conserva TeX y diagnóstico de mhchem no disponible.

## Criterios de aceptación verificables

- [ ] SMILES simple/aromático/Kekulé, anillos, sales desconectadas, isótopos/cargas y estereoquímica tienen fixtures con límites documentados.
- [ ] Reacciones con y sin agentes se renderizan mediante API real, incluida falla de sintaxis sin pérdida de fuente.
- [ ] SVG claro/oscuro cambia sin modificar Markdown; molécula canvas tiene fallback accesible y matriz de soporte por kind documentada.
- [ ] Editar/cancelar/reabrir preserva SMILES exacto; renderer o peer ausente deja error recuperable.
- [ ] Fórmulas mhchem reales muestran índices/cargas; no hay doble KaTeX, doble codec ni carga de KaTeX para solo estructuras.
- [ ] SSR y root import sin peers científicos pasan; no se ejecutan búsquedas DOM globales.

## Pruebas requeridas (Vitest)

`tests/plugins-chemistry.test.tsx`: codecs de fences con backslashes/caracteres SMILES, clasificación reacción, round-trip y edición/undo; parser y SVG real sobre fixtures. Canvas requiere mock del contexto solo para lifecycle, más comprobación visual real en playground. `\ce` con KaTeX+mhchem reales, orden de carga, math faltante, dos instancias, cambio de tema y promesa obsoleta. Tests de límites, entrada inválida, readonly, SSR y wrapper de figura opcional. No considerar un mock de `ReactionDrawer` evidencia de soporte de reacciones.

## Documentación a actualizar

README: instalación del peer, CSS, opciones estructuras/fórmulas. Docs-app: matriz molécula/reacción × SVG/canvas, gramática, diferencias SMILES/mhchem, cobertura/limitaciones y versiones sitio/npm. Playground: moléculas y reacciones reales, temas, error y fórmulas en editor/preview; mostrar fuente editable. Matriz streaming: SMILES no implica soporte de renderer Streamdown; inspeccionar por capacidades del destino.
