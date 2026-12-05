import * as React from "react"
import { Eyebrow } from "@caeher/ui"
import type { PageStatus } from "../lib/registry"
import { CopyPageButton } from "./CopyPageButton"
import { StatusBadge } from "./StatusBadge"

type PageHeaderProps = {
  eyebrow: string
  title: string
  description?: string
  status?: PageStatus
  children?: React.ReactNode
}

export function PageHeader({ eyebrow, title, description, status, children }: PageHeaderProps) {
  return (
    <header className="grid gap-3 border-b border-border pt-10 pb-8">
      <Eyebrow>{eyebrow}</Eyebrow>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[clamp(28px,3.2vw,40px)]/[1.15] font-normal tracking-[-0.04em] text-foreground">{title}</h1>
          <StatusBadge status={status} />
        </div>
        <CopyPageButton />
      </div>
      {description && <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>}
      {children}
    </header>
  )
}
