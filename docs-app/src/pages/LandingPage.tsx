import * as React from "react"
import { Link } from "react-router"
import { ArrowRightIcon } from "lucide-react"
import { Button, Reveal, Skeleton } from "@caeher/ui"
import pkg from "../../../package.json"
import { GitHubIcon } from "../components/BrandIcons"
import { CopyPageButton } from "../components/CopyPageButton"
import { InstallCommand } from "../components/landing/InstallCommand"
import { SITE_LINKS } from "../lib/site-links"
import { usePrefersReducedMotion } from "../lib/use-reduced-motion"

const Showcase = React.lazy(() => import("../components/landing/Showcase").then((m) => ({ default: m.Showcase })))

const ANNOUNCEMENT: { label: string; text: string; to: string } | null = {
  label: "New",
  text: `v${pkg.version}: streaming preview entry and markdown-first editor`,
  to: "/docs/changelog",
}

function AnnouncementBanner({ label, text, to }: NonNullable<typeof ANNOUNCEMENT>) {
  return (
    <Link
      to={to}
      className="group inline-flex max-w-full items-center gap-2 rounded-full border border-border-card bg-card py-1 pr-3 pl-1 text-xs text-muted-foreground no-underline transition-colors hover:border-border hover:text-foreground"
    >
      <span className="rounded-full bg-primary px-2 py-0.5 font-medium text-primary-foreground">{label}</span>
      <span className="truncate">{text}</span>
      <ArrowRightIcon aria-hidden className="size-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
    </Link>
  )
}

function Hero() {
  return (
    <section aria-labelledby="hero-title" className="mx-auto grid max-w-3xl justify-items-center gap-6 text-center">
      {ANNOUNCEMENT && <AnnouncementBanner {...ANNOUNCEMENT} />}
      <h1
        id="hero-title"
        className="text-4xl font-semibold tracking-[var(--tracking-display)] text-balance text-foreground sm:text-6xl"
      >
        Markdown-first editor for React.
      </h1>
      <p className="max-w-2xl text-base leading-relaxed text-pretty text-muted-foreground sm:text-lg">
        A Tailwind-styled TipTap editor with toolbar, slash commands, Shiki code blocks, read-only preview, and an
        optional streaming renderer for LLM output.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button asChild size="lg">
          <Link to="/docs/introduction">
            Get started
            <ArrowRightIcon aria-hidden />
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <a href={SITE_LINKS.repo} target="_blank" rel="noreferrer">
            <GitHubIcon className="size-4" />
            GitHub
          </a>
        </Button>
        <CopyPageButton />
      </div>
      <InstallCommand
        command={`npm i @caeher/react-tiptap-editor @tiptap/core @tiptap/react @tiptap/starter-kit @tiptap/pm`}
      />
    </section>
  )
}

function ShowcaseFallback() {
  return (
    <div role="status" className="grid gap-4" aria-busy="true" aria-label="Loading showcase">
      <Skeleton className="h-[420px] w-full rounded-xl" />
    </div>
  )
}

export function LandingPage() {
  const reduced = usePrefersReducedMotion()
  const hero = <Hero />
  return (
    <div className="grid gap-16 py-14 sm:py-20">
      {reduced ? hero : <Reveal>{hero}</Reveal>}
      <React.Suspense fallback={<ShowcaseFallback />}>
        <Showcase />
      </React.Suspense>
    </div>
  )
}