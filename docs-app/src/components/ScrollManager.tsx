import * as React from "react"
import { useLocation } from "react-router"

/**
 * Al cambiar de ruta vuelve al inicio; si la URL trae `#ancla`, desplaza hasta
 * ese elemento (reintentando unos frames por si la página aún se está montando).
 */
export function ScrollManager() {
  const { pathname, hash } = useLocation()

  React.useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, left: 0 })
      return
    }
    const id = decodeURIComponent(hash.slice(1))
    let frame = 0
    let tries = 0
    const tryScroll = () => {
      const el = document.getElementById(id)
      if (el) {
        el.scrollIntoView({ block: "start" })
      } else if (tries++ < 10) {
        frame = requestAnimationFrame(tryScroll)
      }
    }
    tryScroll()
    return () => cancelAnimationFrame(frame)
  }, [pathname, hash])

  return null
}
