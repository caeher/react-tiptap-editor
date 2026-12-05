import { Reveal } from "@caeher/ui"
import { EditorPreviewPair } from "../demos/EditorPreviewPair"

export function Showcase() {
  return (
    <section aria-labelledby="showcase-title" className="grid gap-6">
      <div className="text-center">
        <h2 id="showcase-title" className="text-2xl font-semibold tracking-tight text-foreground">
          Live editor + preview
        </h2>
        <p className="mx-auto mt-2 max-w-2xl text-sm text-muted-foreground">
          The same markdown flows through the editable surface and the read-only preview — exactly how you would wire it
          in your app.
        </p>
      </div>
      <Reveal>
        <div className="rounded-xl border border-border-card bg-card p-4">
          <EditorPreviewPair minHeight="min-h-[360px]" />
        </div>
      </Reveal>
    </section>
  )
}