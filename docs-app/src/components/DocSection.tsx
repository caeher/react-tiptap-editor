import * as React from "react"
import { sectionId } from "../lib/sections"

type DocSectionProps = {
  title: string
  id?: string
  children: React.ReactNode
}

export function DocSection({ title, id, children }: DocSectionProps) {
  const anchor = id ?? sectionId(title)
  return (
    <section aria-labelledby={anchor} className="grid gap-4 border-b border-border py-8">
      <h2
        id={anchor}
        data-toc
        className="scroll-mt-20 font-mono text-xs/[18px] tracking-[0.7px] text-text-soft uppercase"
      >
        {title}
      </h2>
      {children}
    </section>
  )
}