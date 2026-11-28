"use client"
import { useAuth } from '@/contexts/auth-context'
import { ProjectsWorkspace } from '@/components/projects/projects-workspace'
import { lazy, Suspense } from 'react'
import { LandingPage } from '@/components/landing/landing-page'
const WorkspaceHome = lazy(() => import('@/components/projects/private-chat'))
export default function Home() {
  const { user, loading } = useAuth()
  if (loading) return <main data-product-theme="dark" className="dark grid min-h-svh place-items-center bg-background text-sm text-muted-foreground"><p role="status">Loading your workspace…</p></main>
  if (user && process.env.NEXT_PUBLIC_PRIVATE_CHAT === 'true') return <Suspense fallback={null}><WorkspaceHome uid={user.uid} /></Suspense>
  return user ? <ProjectsWorkspace /> : <LandingPage />
}
