import type { Metadata } from "next"

const siteUrl = process.env.NEXT_PUBLIC_APP_URL || "https://lotus-build.app"

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to Lotus.build with Google, GitHub, or email. Work on software projects with an autonomous AI agent.",
  openGraph: {
    title: "Sign In | Lotus.build",
    description: "Sign in to Lotus.build. Work on software projects with an autonomous AI agent.",
    url: `${siteUrl}/login`,
  },
  robots: { index: false, follow: true },
  alternates: { canonical: `${siteUrl}/login` },
}

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
