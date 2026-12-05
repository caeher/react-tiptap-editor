import { Badge } from "@caeher/ui"
import type { PageStatus } from "../lib/registry"

const LABELS: Record<PageStatus, string> = { new: "Nuevo", beta: "Beta" }

export function StatusBadge({ status }: { status?: PageStatus }) {
  if (!status) return null
  return <Badge variant={status === "new" ? "gold" : "outline"}>{LABELS[status]}</Badge>
}
