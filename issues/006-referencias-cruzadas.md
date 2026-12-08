# 006 — Referencias cruzadas y etiquetas estables

Prioridad: P1. Estado: pending. Dependencias entre issues: 001, 002, 005. Consumida por 009; integración opcional con 010.

## Contexto

Referir «Figura 3» como texto literal se rompe al reordenar un artículo. Se necesitan referencias a identidades estables y una resolución coherente entre editor, preview y tabla de contenidos.

## Alcance

`crossReferencesPlugin` en `/plugins/cross-references`: referencias a secciones, ecuaciones, figuras, tablas y providers futuros; selector de destino, validación de etiquetas, navegación y `/plugins/cross-references/style`. Implementa el índice de referencias sobre los targets de 001 y la numeración compartida con 005.

## Fuera de alcance

Referencias entre documentos, números de página, numeración por capítulo configurable, modificar claves bibliográficas, labels HTML libres o asignar etiquetas obligatorias a cada bloque.

## Diseño técnico

Nodo inline `scientificCrossReference` guarda solo target ID y formato `auto|number|title`, no posición ni número. Resolver vía targetProviders por transacción. Construir índice inicial completo y actualizar con mapping/cambios; derivar números de un único servicio por editor. Target faltante conserva `[@tipo:id]` y diagnóstico; ID duplicado es ambiguo, no enlazar al primero silenciosamente. Borrar un target no borra las llamadas. Referencias no participan como citas CSL; reservar prefijos según 003.

Labels: `{#sec:id}` al final de un heading (niveles H1–H4 actuales), `{#eq:id}` en apertura `$$` (002), `{#fig:id}`/`{#tbl:id}` en directivas (005), `{#thm:id}` en 010. Los attrs de heading se agregan mediante extensión de atributos existente, sin segundo nodo `heading`. Heading core sigue operativo sin label. Secciones numeradas jerárquicamente por headings no vacíos: si se salta H1 → H3, incrementar el siguiente hijo visible sin imprimir niveles cero; documentar fixture exacto `1`, `1.1`, `1.2` para H1,H3,H3. No modificar texto del heading. Números de figuras/tablas salen de 005; ecuaciones etiquetadas se numeran por aparición; sin etiqueta no se numeran. Teoremas usarán su secuencia de 010.

IDs persistidos son estables al editar títulos/mover nodos. Generación solo al etiquetar explícitamente un target; sufijo determinista contra colisiones. IDs DOM incluyen namespace del editor, mapeados desde label, sin selector CSS con entrada no escapada. Selector busca tipo/título/label, teclado y foco de vuelta; enlace puede navegar en preview sin mutar. La vista utiliza «Figura 2», «Tabla 1», «Ecuación (3)» o título según formato/locale; un atributo opcional de formato necesita codec explícito (v1 solo `auto` en Markdown, otros formatos solo si se incorpora y documenta sintaxis antes de exponerlos).

Sin 006 los plugins de contenido conservan labels, pero no resuelven llamadas. Heading labels y llamadas se preservan en modo `preserve` de 001. No requiere que todos los providers estén instalados: una referencia a `thm:` es pendiente hasta instalar 010, con fuente intacta.

## Dependencias y versiones

Sin biblioteca runtime nueva; TipTap/ProseMirror mapping, registro/diagnósticos de 001, nodos de 002/005. No importar factories de esos plugins para resolverlos; consumir sus capabilities. Las dependencias de issues son para verificar integración con targets reales.

## Sintaxis Markdown

```markdown
## Métodos {#sec:metodos}

Véase [@sec:metodos], la [@fig:micrografia], la [@tbl:resultados]
y la [@eq:energia]. Las fuentes se citan aparte [@doe2024].
```

Solo una referencia cruzada por corchete en v1; no mezclar cluster bibliográfico y targets científicos. Labels admiten `[A-Za-z0-9_-]+` después del prefijo. Código/escapes se mantienen literales. Números de la vista nunca se serializan.

## Criterios de aceptación verificables

- [ ] Cambiar orden de targets o título actualiza texto/enlaces, conservando IDs y Markdown de llamadas.
- [ ] Faltantes/duplicados son visibles y no enlazan a un destino incorrecto; undo restaura resolución.
- [ ] Índice, números y enlaces coinciden entre editor y preview; dos instancias no comparten IDs DOM/estado.
- [ ] Citas `[@doe2024]` siguen usando 003; no existe dependencia circular ni import de motores científicos.
- [ ] Etiquetar/insertar una referencia es editable con teclado y crea un solo paso de undo.

## Pruebas requeridas (Vitest)

`tests/plugins-cross-references.test.tsx`: codec, prefijos/IDs inválidos, escapes, headings H1–H4 con saltos, targets ausentes/ambiguos, paste con colisiones y labels con títulos Unicode. Transacciones de mover/borrar/undo; secuencias reales de 002/005, opcional 010. Navegación en readonly, foco, dos editores y contenido controlado. Comprobar que renumerar no emite cambios persistidos ni entra en bucles de transacciones.

## Documentación a actualizar

README: instalación/selector y formatos soportados. Docs-app: tabla de targets, política de colisiones, labels vs números y convivencia con citas. Playground: reorganizar un artículo y comprobar referencias en preview. Streaming: reporte de targets/labels que el destino no puede conservar.
