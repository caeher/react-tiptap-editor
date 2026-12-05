import type * as React from "react"

type IconProps = React.ComponentProps<"svg">

/** lucide-react ya no incluye logos de marcas: dibujamos los dos que necesitamos. */
export function GitHubIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}>
      <path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.37-3.87-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.38-5.26 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  )
}

export function NpmIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}>
      <path d="M1.76 7.2h20.48v8.53H12v1.42H7.47v-1.42H1.76V7.2Zm1.14 7.4h2.85v-5.7h1.14v5.7h1.14V8.06H2.9v6.54Zm5.71-6.54v7.97h2.85V14.6h2.29V8.06H8.61Zm2.85 1.14h1.14v4.26h-1.14V9.2Zm3.43-1.14v6.54h2.85v-5.7h1.14v5.7h1.14v-5.7h1.14v5.7h1.14V8.06h-7.41Z" />
    </svg>
  )
}
