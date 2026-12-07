import type { Metadata } from "next"

const siteUrl = process.env.NEXT_PUBLIC_APP_URL || "https://lotus-build.app"

export const metadata: Metadata = {
  title: "Sign Up",
  description: "Create your Lotus.build account. Sign up with Google, GitHub, or email and start working on your software projects.",
  openGraph: {
    title: "Sign Up | Lotus.build",
    description: "Create your Lotus.build account. Work on software projects with an autonomous AI agent.",
    url: `${siteUrl}/signup`,
  },
  robots: { index: false, follow: true },
  alternates: { canonical: `${siteUrl}/signup` },
}

export default function SignupLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
