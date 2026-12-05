import { NavLink, useLocation } from "react-router"
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@caeher/ui"
import { cn } from "../lib/cn"
import { NAV_GROUPS } from "../lib/registry"
import { StatusBadge } from "./StatusBadge"

type DocsNavProps = {
  className?: string
  /** Se llama al elegir una página (p. ej. para cerrar el drawer móvil). */
  onNavigate?: () => void
}

/**
 * Navegación de la documentación agrupada por categoría, construida con el
 * `Sidebar` de `@caeher/ui` (en modo `collapsible="none"`, el layout la hace sticky).
 */
export function DocsNav({ className, onNavigate }: DocsNavProps) {
  const { pathname } = useLocation()

  return (
    <Sidebar collapsible="none" className={cn("h-auto w-full bg-transparent", className)}>
      <SidebarContent className="gap-1 overflow-visible">
        <nav aria-label="Documentación">
          {NAV_GROUPS.map((group) => (
            <SidebarGroup key={group.title} className="px-0 py-1.5">
              <SidebarGroupLabel className="font-mono text-[10px] uppercase tracking-[0.7px] text-text-dim">
                {group.title}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {group.items.map((item) => {
                    const active = pathname === item.path
                    return (
                      <SidebarMenuItem key={item.path}>
                        <SidebarMenuButton
                          asChild
                          isActive={active}
                          size="sm"
                          className="text-muted-foreground data-[active=true]:font-normal data-[active=true]:text-foreground"
                        >
                          <NavLink to={item.path} onClick={onNavigate} aria-current={active ? "page" : undefined}>
                            <span className="truncate">{item.title}</span>
                            {item.status && (
                              <span className="ml-auto">
                                <StatusBadge status={item.status} />
                              </span>
                            )}
                          </NavLink>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    )
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>
    </Sidebar>
  )
}
