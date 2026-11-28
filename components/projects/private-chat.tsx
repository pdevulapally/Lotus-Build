'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ProjectsWorkspace } from './projects-workspace'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { currentBackend } from '@/lib/backend/browser'
import sidebar from './sidebar-navigation.module.css'

type Chat = { id: string; title: string }
type Message = { seq: number; role: 'user' | 'assistant'; text: string }
const statusText: Record<string, string> = {
  waiting: 'Waiting for a worker', working: 'Working', stopping: 'Stopping',
  stopped: 'Stopped', interrupted: 'The run was interrupted. Send a message to continue.',
  context_limit: 'This conversation is too long for the selected model. Start a new chat.',
}
function explain(error: unknown) {
  return error instanceof Error ? error.message : 'Your workspace could not be reached.'
}

export function PrivateChat({ uid }: { uid: string }) {
  const [chats, setChats] = useState<Chat[]>([])
  const [after, setAfter] = useState<string | null>(null)
  const [chat, setChat] = useState<string | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [projects, setProjects] = useState<Array<{ id: string; name: string }>>([])
  const [projectId, setProjectId] = useState<string | null>(null)
  const [projectName, setProjectName] = useState('')
  const [showProjects, setShowProjects] = useState(false)
  const [active, setActive] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const locked = useRef(false)
  const storageKey = 'lotus.chat.intent.' + uid

  useEffect(() => {
    const controller = new AbortController()
    currentBackend().workspaceChats(undefined, controller.signal).then(page => {
      if (!controller.signal.aborted) { setChats(page.chats); setAfter(page.after) }
    }).catch(err => { if (!controller.signal.aborted) setError(explain(err)) })
    return () => controller.abort()
  }, [refresh])

  useEffect(() => {
    if (!chat) return
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    let cursor = 0
    const loaded: Message[] = []
    async function read() {
      try {
        const backend = currentBackend()
        let page
        do {
          page = await backend.workspaceHistory(chat!, cursor, controller.signal)
          if (controller.signal.aborted) return
          loaded.push(...page.messages)
          cursor = loaded.at(-1)?.seq ?? cursor
        } while (page.after !== null)
        setMessages([...loaded]); setProjectId(page.project_id); setActive(page.active_run); setStatus(page.last_status ?? '')
        if (page.active_run) timer = setTimeout(read, 4000)
      } catch (err) { if (!controller.signal.aborted) setError(explain(err)) }
    }
    void read()
    return () => { controller.abort(); clearTimeout(timer) }
  }, [chat, refresh])

  function select(id: string | null) {
    if (id === chat && id !== null) return
    setShowProjects(false); setProjectId(null); setProjectName('')
    setChat(id); setMessages([]); setActive(null); setStatus(''); setError(''); setDraft('')
  }
  async function chooseProject() {
    if (locked.current) return
    locked.current = true; setBusy(true); setError('')
    try {
      const backend = currentBackend()
      const rows: typeof projects = []
      let cursor: string | undefined
      do {
        const page = await backend.workspaceProjects(cursor)
        rows.push(...page.projects); cursor = page.after ?? undefined
      } while (cursor)
      setProjects(rows); setShowProjects(true)
    } catch (err) { setError(explain(err)) }
    finally { locked.current = false; setBusy(false) }
  }
  async function attach(existing?: string) {
    if (!chat || locked.current) return
    locked.current = true; setBusy(true); setError('')
    try {
      const backend = currentBackend()
      const intent = JSON.stringify([chat, existing ?? null, existing ? null : projectName.trim()])
      const storage = storageKey + '.attach'
      const previous = sessionStorage.getItem(storage)
      const attempt = previous ? JSON.parse(previous) as { intent: string; key: string } : null
      const key = attempt?.intent === intent ? attempt.key : crypto.randomUUID()
      sessionStorage.setItem(storage, JSON.stringify({ intent, key }))
      const project = existing ?? (await backend.createWorkspaceProject(projectName.trim(), key)).id
      await backend.attachWorkspaceProject(chat, project, key)
      sessionStorage.removeItem(storage); setProjectId(project); setShowProjects(false)
    } catch (err) { setError(explain(err)) }
    finally { locked.current = false; setBusy(false) }
  }
  async function send() {
    if (locked.current || !draft.trim() || active) return
    locked.current = true; setBusy(true); setError('')
    try {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([chat,draft])))
      const fingerprint = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2,'0')).join('')
      const previous = sessionStorage.getItem(storageKey)?.split(':')
      const key = previous?.[0] === fingerprint ? previous[1] : crypto.randomUUID()
      sessionStorage.setItem(storageKey, fingerprint + ':' + key)
      const backend = currentBackend()
      const id = chat ?? (await backend.createWorkspaceChat(key)).chat_id
      const result = await backend.sendWorkspaceMessage(id, draft, key)
      sessionStorage.removeItem(storageKey)
      setChat(id); setActive(result.run_id); setStatus('waiting'); setDraft(''); setRefresh(n => n + 1)
    } catch (err) { setError(explain(err)) }
    finally { locked.current = false; setBusy(false) }
  }
  async function stop() {
    if (!active || locked.current) return
    locked.current = true; setBusy(true)
    try {
      // A run can only be stopped once; its ID identifies that intent across reloads.
      const result = await currentBackend().stopWorkspaceRun(active, active)
      setStatus(result.status); setRefresh(n => n + 1)
    } catch (err) { setError(explain(err)) }
    finally { locked.current = false; setBusy(false) }
  }
  return <main className="flex h-dvh flex-col bg-background text-foreground md:flex-row">
    <aside className={sidebar.surface + ' flex max-h-48 flex-col gap-2 overflow-y-auto p-3 md:max-h-none md:w-64'}>
      <Button variant="outline" disabled={busy} onClick={() => select(null)}>New chat</Button>
      <nav aria-label="Chat history" className="flex flex-col gap-1">{chats.map(item =>
        <button key={item.id} type="button" aria-current={chat === item.id ? 'page' : undefined} disabled={busy}
          onClick={() => select(item.id)} className="truncate rounded-lg px-3 py-2 text-left text-sm hover:bg-background aria-[current=page]:bg-background">
          {item.title || 'New chat'}</button>)}</nav>
      {after && <Button variant="ghost" disabled={busy} onClick={async () => {
        setBusy(true)
        try { const page = await currentBackend().workspaceChats(after); setChats(rows => [...rows,...page.chats]); setAfter(page.after) }
        catch (err) { setError(explain(err)) } finally { setBusy(false) }
      }}>Older chats</Button>}
      <Link className="mt-auto px-3 py-2 text-sm underline" href="/?workspace=projects">Open existing projects</Link>
    </aside>
    <section className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-4 px-5 py-6">
      <h1 className="text-xl font-semibold">{chats.find(item => item.id === chat)?.title || 'New chat'}</h1>
      {chat && <div>{projectId ? <p className="text-sm">Project attached</p> :
        <Button variant="ghost" disabled={busy || !!active} onClick={chooseProject}>Attach a project</Button>}
        {showProjects && !projectId && <div className="space-y-2">
          {projects.map(p => <Button key={p.id} disabled={busy} variant="outline" onClick={() => attach(p.id)}>{p.name}</Button>)}
          <form onSubmit={event => { event.preventDefault(); void attach() }} className="flex gap-2">
            <input aria-label="New project name" placeholder="New project name" maxLength={120} value={projectName} onChange={event => setProjectName(event.target.value)} />
            <Button disabled={busy || !projectName.trim()}>Create and attach</Button>
          </form></div>}</div>}
      <div className="flex-1 space-y-6 overflow-y-auto" role="log">{messages.map(message =>
        <article key={message.seq}><h2 className="text-sm font-semibold">{message.role === 'user' ? 'You' : 'Lotus'}</h2>
          <p className="whitespace-pre-wrap break-words">{message.text}</p></article>)}</div>
      <p role="status" className="text-sm text-muted-foreground">{statusText[status]}</p>
      {error && <div role="alert">{error} <button className="underline" onClick={() => {setError('');setRefresh(n => n + 1)}}>Refresh</button></div>}
      <form className="flex items-end gap-2" onSubmit={event => {event.preventDefault(); void send()}}>
        <Textarea aria-label="Message" placeholder="Ask Lotus" maxLength={32000} value={draft} disabled={busy} onChange={e => setDraft(e.target.value)} />
        {active ? <Button type="button" disabled={busy} onClick={stop}>Stop</Button> : <Button disabled={busy || !draft.trim()}>Send</Button>}
      </form>
    </section>
  </main>
}

export default function WorkspaceHome({ uid }: { uid: string }) {
  const params = useSearchParams()
  return params.get('workspace') === 'projects' ? <ProjectsWorkspace /> : <PrivateChat key={uid} uid={uid} />
}
