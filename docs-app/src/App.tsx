import * as React from "react"
import { BrowserRouter, Navigate, Route, Routes } from "react-router"
import { TooltipProvider } from "@caeher/ui"
import { Layout } from "./components/Layout"
import { PageMeta } from "./components/PageMeta"
import { BASENAME } from "./lib/site-links"
import { LandingPage } from "./pages/LandingPage"
import { NotFoundPage } from "./pages/NotFoundPage"

const DocPage = React.lazy(() => import("./pages/DocPage").then((m) => ({ default: m.DocPage })))

function Lazy({ children }: { children: React.ReactNode }) {
  return <React.Suspense fallback={<div className="min-h-[60vh]" aria-busy="true" />}>{children}</React.Suspense>
}

export function App() {
  return (
    <BrowserRouter basename={BASENAME || "/"}>
      <TooltipProvider>
        <PageMeta />
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<LandingPage />} />
            <Route path="docs" element={<Navigate to="/docs/introduction" replace />} />
            <Route path="docs/:slug" element={<Lazy><DocPage /></Lazy>} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </TooltipProvider>
    </BrowserRouter>
  )
}