# 008 — Diagramas Mermaid con edición y vista previa

Prioridad: P2. Estado: pending. Dependencias entre issues: 001. Integración opcional con figuras/pies de 005 y referencias de 006.

## Contexto

Shiki ya representa fences `mermaid` como código, y streaming tiene un renderer Mermaid optativo separado. Para investigación se necesita editar diagramas de flujo/metodología y secuencia conservando su fuente Markdown.

## Alcance

`diagramsPlugin` en `/plugins/diagrams` con Mermaid, fence editable, pestañas Fuente/Preview, validación, tema, fallback y CSS `/plugins/diagrams/style`. Empezar con flowchart, sequence, state y ER; otros tipos se aceptan solo si pasan la política y las pruebas del paquete elegido.

## Fuera de alcance

Editor visual drag/drop, render remoto, ejecución de acciones/código del diagrama, gráficos estadísticos nuevos, todos los layouts/diagramas beta de Mermaid y compatibilidad automática con el plugin Streamdown.

## Diseño técnico

### Investigación y elección

| Biblioteca | Encaje | Coste/límite | Decisión |
| --- | --- | --- | --- |
| [Mermaid](https://mermaid.js.org/config/usage.html) | Sintaxis textual con API parse/render, SVG, flowchart/secuencia/ER/estado; coincide con fences y ecosistema streaming existente | Runtime considerable, configuración compartida y salida SVG que requiere control; v12 incorpora ELK | Elegida, peer optativo y carga diferida |
| [Viz.js / Graphviz](https://viz-js.com/api/) | API DOT y diversos motores de layout, apropiada para grafos especializados | Gramática DOT y procesamiento/layout adicionales; no proporciona la misma variedad de diagramas semánticos con la sintaxis solicitada | Posible plugin DOT futuro si aparece demanda, sin incluirlo ahora |
| [PlantUML](https://plantuml.com/starting) | Amplia notación UML; ejecución local documentada con Java y Graphviz en ciertos diagramas | Añade otro entorno o servicio para el flujo local habitual; no encaja con renderer React autocontenido | No elegido para esta entrega |

Elección por integración y variedad útil, no por afirmar que Mermaid sea el más pequeño. La [guía actual](https://mermaid.js.org/config/usage.html) especifica v12, Node >=22.12.0, ES2024 y Safari >=17.4 como objetivo. El repo declara Node >=22 y TS target ES2023: documentar requisitos **de la subruta** y verificar consumidores antes de elevar un mínimo global. Mermaid 12 incluye ELK por defecto; no prometer ahorro por externalizar un paquete de layout que ya viene integrado. Su tiny build omite capacidades y expone otro modo de carga, por lo que no sustituirlo silenciosamente. Medir bytes gzip/chunks y render de corpus, sin fijar cifras no verificadas.

Nodo `scientificDiagram` almacena `source` y `language:'mermaid'`; fuente canónica, SVG derivado. Codec de fence reclama `mermaid` antes que codeBlock/Shiki, con plugin activo incluso si `features.codeBlock=false`. Los demás fences siguen igual. Sin plugin, comportamiento previo de código o preserve de 001. Edición en textarea accesible dentro de NodeView con borrador local; confirmar crea una transacción, cancelar restaura. Se puede guardar fuente inválida con error visible; nunca sustituirla por el último SVG válido ni impedir recuperar la fuente. Debounce inicial propuesto 250 ms solo para render/validación, no para serialización confirmada.

Usar `mermaid.parse`/`mermaid.render` oficiales, no `run()` global sobre todo el DOM. Renderer diferido memoizado; IDs únicos por editor/nodo/revisión, descartar resultados viejos y no reinsertar SVG tras unmount. Cambios de tema redibujan sin editar fuente. Aislar configuración por trabajo en una cola compartida del adaptador, no dejar que dos editores con temas distintos se pisen mediante `initialize` global. La cola configura y completa un trabajo antes del siguiente; cache por fuente, tema y política.

Seguridad del contenido: forzar `securityLevel:'strict'`, `startOnLoad:false`, `htmlLabels:false`, límite `maxTextSize`/edges y lista inicial de tipos admitidos. El documento no puede cambiar configuración de seguridad: rechazar directivas `%%{init…}%%` y frontmatter/config de Mermaid en v1 con diagnóstico y fuente conservada; no basta con sobreescribir `initialize` si el source puede reconfigurarlo. Deshabilitar enlaces/acciones y no llamar `bindFunctions`. Tras render, sanitizar SVG con DOMPurify de forma acotada (SVG sin scripts, handlers, foreignObject ni recursos/URLs externos); reescribir prefijos de IDs/referencias internas evitando colisiones. Rechazar inputs que excedan límites antes de parser. No afirmar timeout duro sobre JS síncrono del hilo principal: si medición real demuestra bloqueo, worker/aislamiento será trabajo posterior antes de admitir esos casos. Fuente accesible mientras carga/falla; no cargar Mermaid en import/SSR.

Capacidad `figureBody` para pies/referencias sin imports de 005. El adaptador streaming existente mantiene su contrato: compartir fixtures de compatibilidad, sin pasar `EditorPlugin[]` a Streamdown. El consumidor puede usar majors distintos entre entradas aisladas; documentar/probar resolución real si se comparte paquete, sin forzar una actualización de streaming desde este issue.

## Dependencias y versiones

Verificadas 2026-12-07: [mermaid 12.4.1](https://registry.npmjs.org/mermaid/latest), MIT, Node >=22.12.0, peer opcional propuesto `^12.4.1`; [dompurify 3.5.1](https://registry.npmjs.org/dompurify/latest), `MPL-2.0 OR Apache-2.0`, dependencia aislada de la subruta (peer opcional o chunk del plugin, sin import desde raíz). Confirmar exports/tipos y sanitizer con la versión fijada. No importar `@streamdown/mermaid` como sustituto del NodeView TipTap.

## Sintaxis Markdown

````markdown
```mermaid
flowchart LR
  A[Recolección] --> B[Limpieza]
  B --> C[Análisis]
```
````

Fuente se conserva byte a byte dentro del fence; serializer escoge delimitador más largo que backticks internos. Tema y pestaña seleccionada no se serializan. Títulos/pies/labels científicos pertenecen al wrapper 005; usar `accTitle`/`accDescr` de Mermaid cuando estén disponibles y ofrecer fuente/etiqueta accesible como fallback.

## Criterios de aceptación verificables

- [ ] Parsear/editar/serializar/reabrir conserva el fence y su fuente; otros lenguajes siguen en Shiki.
- [ ] Fuente/Preview funciona con teclado, undo/cancelar y modo readonly; syntax errors no borran contenido ni el texto vecino.
- [ ] Flowchart, sequence, state y ER se renderizan realmente; soporte de otros tipos se declara con fixtures o se rechaza conservando fuente.
- [ ] Directivas/frontmatter/config inseguros y SVG peligroso no ejecutan acciones ni red; política strict no puede relajarse desde fuente.
- [ ] Dos editores con temas distintos no se contaminan; render tardío y unmount no dejan DOM/timers; root/SSR no cargan motor.
- [ ] Bundle/tarball y límites de entorno de v12 están medidos/documentados; integración con streaming sigue pasando.

## Pruebas requeridas (Vitest)

`tests/plugins-diagrams.test.tsx`: codecs, fences anidados, codeBlock desactivado, precedencia Shiki, undo/readonly, fake timers/debounce, imports rechazados y carreras. Mermaid real para parse y corpus; SVG real en jsdom con stubs mínimos de métricas DOM (registrar cuáles), sin considerar esos stubs prueba visual. Sanitizer real contra handlers, javascript URLs, foreignObject y recursos externos; directivas/frontmatter, tamaño excesivo e IDs duplicados. Revisión visual en BrowserOS/playground en claro/oscuro con dos instancias, más consumer bundle/CJS de 001.

## Documentación a actualizar

README: peers, requisitos Node/browser de esta subruta, CSS y ejemplo opt-in. Docs-app: comparación de motores, tipos admitidos, edición/errores y políticas. Playground: varios tipos, sintaxis inválida, dos temas y editor/preview. Guía streaming: distinguir los dos contratos/plugins y handoff conservador según capacidades.
