# 004 — Notas al pie con IDs y contenido editable

Prioridad: P1. Estado: pending. Dependencias entre issues: 001.

## Contexto

Las notas permiten separar aclaraciones del argumento principal. El editor actual no modela llamadas/definiciones; su representación como texto puede degradarse al editar. Su numeración no debe confundirse con citas ni referencias cruzadas.

## Alcance

`footnotesPlugin` en `/plugins/footnotes`, llamadas inline, definiciones con contenido de bloques, navegación ida/vuelta, inserción/edición accesible y CSS `/plugins/footnotes/style`.

## Fuera de alcance

Notas al margen, paginación de imprenta, estilos CSL en notas, notas anidadas y numeración manual.

## Diseño técnico

Nodo inline `scientificFootnoteReference` almacena ID; contenedor `scientificFootnoteDefinition` almacena ID y bloques TipTap editables. Un índice por documento vincula referencias/definiciones; número derivado por primera aparición de llamada. Una definición se comparte entre varias llamadas, con backlink por aparición. Definiciones se serializan al final en orden de primera referencia, seguidas de huérfanas en orden estable; los IDs no se renumeran.

Parser de bloques con indentación de continuación de cuatro espacios, líneas vacías internas, párrafos y listas; no regex sobre documento completo. Prohibir llamadas a notas dentro de definiciones (diagnóstico y fuente preservada). Definiciones duplicadas no se fusionan ni sobrescriben: preservar bloque conflictivo opaco y señalar ID. Una llamada sin definición se muestra pendiente; una definición sin llamada queda editable y se exporta. Borrar una llamada no borra automáticamente la definición, para evitar pérdida de contenido. Comando explícito de limpieza de huérfanas fuera de v1.

Panel de edición con foco y Escape, enlaces `doc-noteref`/`doc-backlink` y región `doc-endnotes` cuando corresponda; IDs DOM prefijados por editor para evitar colisiones de dos previews. Ninguna navegación cambia Markdown. Inserción de llamada+definición en una transacción de undo. IDs nuevos deterministas por documento con sufijo de colisión, sin alterar IDs importados. Contenido de notas respeta schema/capacidades del editor y los codecs de 001.

## Dependencias y versiones

Sin nueva biblioteca runtime; TipTap/React y adaptador Markdown de 001, con versiones base locales descritas allí. Implementar codec propio detrás del registro para mantener errores/huérfanas, sin depender de HTML generado por un renderer de notas. No añadir un parser Markdown paralelo.

## Sintaxis Markdown

```markdown
La muestra se conservó en frío[^muestra]. Se midió dos veces[^muestra].

[^muestra]: Primera aclaración.

    Otro párrafo con **énfasis**.

    - Una condición
    - Otra condición
```

ID: ASCII alfanumérico más `_`/`-`, no vacío; importaciones fuera de esa gramática generan diagnóstico y conservación opaca. Código y `\[^id]` son literales. No interpretar `[@clave]` como nota. Las notas científicas desconocidas se conservan con `preserve` de 001.

## Criterios de aceptación verificables

- [ ] Markdown → nodos → Markdown → nodos conserva IDs y estructura de definiciones de varios párrafos/listas.
- [ ] Reordenar llamadas recalcula números sin reescribir IDs ni generar onChange/undo por el cálculo.
- [ ] Repetidas, faltantes, duplicadas y huérfanas tienen comportamiento visible y no pierden contenido.
- [ ] Edición con teclado, vuelta a cada llamada y preview de solo lectura funcionan sin IDs DOM duplicados.
- [ ] Omisión del plugin no incluye UI/código de notas en bundles consumidores; modo preserve mantiene la fuente.

## Pruebas requeridas (Vitest)

`tests/plugins-footnotes.test.tsx`: parser/serializer con indentación, líneas vacías, escapes, tablas/código dentro de notas cuando están habilitados, Unicode y final de archivo. Duplicados, referencias repetidas, IDs inválidos y anidamiento rechazado sin pérdida. Transacciones reales de insertar/mover/borrar, undo/redo, actualización controlada, enlaces/backlinks accesibles y dos editores. Combinar citas y math dentro de una nota con plugins instalados, y comprobar fallback si faltan.

## Documentación a actualizar

README: factory/CSS y ejemplo. Docs-app: gramática de continuación, huérfanas/conflictos, navegación y límites de anidamiento. Playground: notas multilínea con múltiples llamadas en editor/preview. Matriz streaming: soporte según plugin y diagnóstico de pérdida al entregar a un schema sin notas.
