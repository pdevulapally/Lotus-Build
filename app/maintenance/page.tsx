import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Back soon",
  robots: { index: false, follow: false },
}

export default function MaintenancePage() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center bg-background px-6 text-center">
      <h1 className="text-2xl font-semibold text-foreground">We’ll be right back</h1>
      <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
        LotusBuild is down for a short maintenance window. Your projects are safe. Please check back soon.
      </p>
    </main>
  )
}
