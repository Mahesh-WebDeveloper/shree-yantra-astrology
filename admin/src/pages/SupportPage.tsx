import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import type { FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Download, MessageCircle, Paperclip, Search, Send, X } from 'lucide-react'
import { io } from 'socket.io-client'
import { apiClient, getStoredToken } from '@/api/client'
import { EmptyState, ErrorState, LoadingPanel } from '@/components/DataState'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { SupportCount } from '@/layouts/AdminLayout'

type Thread = {
  unread?: number
  user: string
  _id: string
  userName?: string
  userPhone?: string
  userEmail?: string
  lastMessagePreview?: string
  lastMessageAt: string
  lastSenderRole: 'user' | 'admin'
}

type Message = {
  id: string
  body: string
  senderRole: 'user' | 'admin'
  createdAt: string
  hasImage: boolean
  requestId?: string
  attachment?: { name: string; type: 'image' | 'pdf' }
}

type MessagePage = { messages: Message[]; next: string | null }
type Outgoing = Message & { requestId: string; file: File | null; state: 'sending' | 'failed' }
const inboxKey = ['support-inbox']
const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
const timestamp = (date: string) => new Date(date).toLocaleString('en-IN', {
  month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
})

async function readMessages(threadId: string, before?: string) {
  const { data } = await apiClient.get<MessagePage>(`/admin/support/threads/${threadId}`, { params: { before } })
  return data
}

export default function SupportPage() {
  const client = useQueryClient()
  const location = useLocation()
  const [selected, setSelected] = useState<Thread | null>(null)
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('thread')
    if (!id || !/^[a-f0-9]{24}$/i.test(id)) return
    const abort = new AbortController()
    void apiClient.get<{ thread: Thread }>(`/admin/support/threads/${id}`, { signal: abort.signal })
      .then(({ data }) => { if (!abort.signal.aborted) setSelected(data.thread) })
      .catch(() => {})
    return () => abort.abort()
  }, [location.search, location.key])
  const live = useRef<ReturnType<typeof io> | null>(null)
  const [typingUsers, setTypingUsers] = useState<Set<string>>(new Set())
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')

  useEffect(() => {
    const timer = setTimeout(() => { setQuery(search.trim()); setPage(1) }, 280)
    return () => clearTimeout(timer)
  }, [search])

  useEffect(() => {
    const token = getStoredToken()
    if (!token) return
    const origin = new URL(apiClient.defaults.baseURL || '/api', window.location.origin).origin
    const socket = io(origin, { transports: ['websocket', 'polling'], tryAllTransports: true, auth: { token } })
    live.current = socket
    const timers = new Map<string, ReturnType<typeof setTimeout>>()
    socket.on('support:typing', (user: string) => {
      clearTimeout(timers.get(user))
      setTypingUsers(current => new Set(current).add(user))
      timers.set(user, setTimeout(() => {
        setTypingUsers(current => { const next = new Set(current); next.delete(user); return next })
        timers.delete(user)
      }, 2000))
    })
    socket.on('support:message', (threadId: string) => {
      void client.invalidateQueries({ queryKey: inboxKey })
      void client.invalidateQueries({ queryKey: ['support-thread', threadId] })
    })
    return () => { timers.forEach(clearTimeout); live.current = null; socket.disconnect() }
  }, [client])

  const inbox = useQuery({
    queryKey: [...inboxKey, page, query],
    queryFn: async () => (await apiClient.get<{ threads: Thread[]; hasMore: boolean }>('/admin/support/threads', { params: { page, q: query } })).data,
    refetchInterval: 10_000,
  })

  return (
    <div className="space-y-5">
      <header className="flex items-center gap-3">
        <div className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"><MessageCircle className="size-5" /></div>
        <h1 className="text-2xl font-semibold tracking-tight">Support Inbox</h1><SupportCount />
      </header>
      <div className="grid min-h-[min(72vh,620px)] gap-4 lg:grid-cols-[minmax(260px,320px)_minmax(0,1fr)]">
        <section aria-label="Conversations" className={cn('flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card', selected && 'hidden lg:flex')}>
          <header className="space-y-3 border-b border-border p-4">
            <h2 className="font-semibold">Conversations</h2>
            <label className="flex items-center gap-2 rounded-xl border border-border bg-background px-3">
              <Search className="size-4 shrink-0 text-muted-foreground" />
              <input className="min-w-0 flex-1 bg-transparent py-2.5 text-sm outline-none" aria-label="Search conversations"
                placeholder="Name, email or phone" maxLength={80} value={search} onChange={event => setSearch(event.target.value)} />
            </label>
          </header>
          <div className="max-h-[58vh] flex-1 overflow-y-auto">
          {inbox.isPending ? <LoadingPanel label="Loading conversations" /> :
            inbox.isError && !inbox.data ? <ErrorState message="Could not load conversations." onRetry={() => void inbox.refetch()} /> :
              !inbox.data?.threads.length ? <EmptyState title={query ? 'No matching conversations.' : 'No support messages yet.'} /> :
                <ul className="divide-y divide-border">
                  {inbox.data.threads.map(thread => (
                    <li key={thread._id}>
                      <button type="button" onClick={() => setSelected(thread)} aria-pressed={selected?._id === thread._id}
                        className={cn('flex w-full items-start gap-3 px-4 py-3.5 text-left hover:bg-muted/50', !!thread.unread && 'border-l-4 border-primary bg-primary/10', selected?._id === thread._id && 'bg-primary/10')}>
                        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-semibold text-primary">{(thread.userName || 'U').charAt(0).toUpperCase()}</span>
                        <span className="min-w-0 flex-1 space-y-1">
                        <span className="flex items-start justify-between gap-3">
                          <span className="min-w-0 truncate text-sm font-semibold">{thread.userName || thread.userPhone || thread.userEmail || 'App user'}</span>
                          {!!thread.unread && <span className="rounded-full bg-primary px-2 text-xs font-bold text-primary-foreground">{thread.unread}</span>}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {thread.lastSenderRole === 'admin' && 'Support: '}{thread.lastMessagePreview || 'Attachment'}
                        </span>
                        <time className="block text-xs text-muted-foreground" dateTime={thread.lastMessageAt}>{timestamp(thread.lastMessageAt)}</time>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>}
          </div>
          {(page > 1 || inbox.data?.hasMore) && <div className="flex justify-between border-t border-border p-3">
            <Button variant="secondary" disabled={page === 1} onClick={() => setPage(value => value - 1)}>Previous</Button>
            <Button variant="secondary" disabled={!inbox.data?.hasMore} onClick={() => setPage(value => value + 1)}>Next</Button>
          </div>}
        </section>
        {selected ? <Conversation key={selected._id} thread={selected} typing={typingUsers.has(selected.user)} onType={() => live.current?.volatile.emit('support:typing', selected.user)} onBack={() => setSelected(null)} /> :
          <div className="hidden place-items-center rounded-2xl border border-border bg-card p-6 lg:grid">
            <div className="grid justify-items-center gap-3 text-center">
              <MessageCircle className="size-8 text-primary" />
              <p className="text-sm text-muted-foreground">Select a conversation to read and reply.</p>
            </div>
          </div>}
      </div>
    </div>
  )
}

function Conversation({ thread, onBack, typing, onType }: { typing: boolean; onType: () => void; thread: Thread; onBack: () => void }) {
  const client = useQueryClient()
  const threadKey = ['support-thread', thread._id]
  const query = useQuery({ queryKey: threadKey, queryFn: () => readMessages(thread._id), refetchInterval: 10_000 })
  const through = query.data?.messages[0]?.id
  const acknowledged = useRef('')
  useEffect(() => {
    if (!through) return
    const acknowledge = () => {
      if (document.hidden || acknowledged.current === through) return
      void apiClient.post(`/admin/support/threads/${thread._id}/read`, { through }).then(() => {
        acknowledged.current = through
        void client.invalidateQueries({ queryKey: inboxKey })
        void client.invalidateQueries({ queryKey: ['support-unread'] })
      }).catch(() => {})
    }
    acknowledge()
    document.addEventListener('visibilitychange', acknowledge)
    return () => document.removeEventListener('visibilitychange', acknowledge)
  }, [through, thread._id, query.dataUpdatedAt, client])
  const [older, setOlder] = useState<Message[]>([])
  const [olderCursor, setOlderCursor] = useState<string | null | undefined>()
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [olderError, setOlderError] = useState(false)
  const [draft, setDraft] = useState('')
  const [attachment, setAttachment] = useState<File | null>(null)
  const [attachmentError, setAttachmentError] = useState(false)
  const [outgoing, setOutgoing] = useState<Outgoing[]>([])
  const sendingIds = useRef(new Set<string>())
  const fileInput = useRef<HTMLInputElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const pinnedToBottom = useRef(true)
  const cursor = olderCursor === undefined ? query.data?.next : olderCursor
  const confirmed = [...older, ...(query.data?.messages || [])]
  const sentIds = new Set(confirmed.filter(message => message.senderRole === 'admin').map(message => message.requestId))
  const rows = [...new Map<string, Message | Outgoing>(
    [...confirmed, ...outgoing.filter(message => !sentIds.has(message.requestId))].map(message => [message.id, message]),
  ).values()]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
  const newestId = rows.at(-1)?.id

  useEffect(() => {
    if (pinnedToBottom.current && viewport.current) viewport.current.scrollTop = viewport.current.scrollHeight
  }, [newestId])

  async function loadEarlier() {
    if (!cursor || loadingOlder) return
    setLoadingOlder(true)
    setOlderError(false)
    try {
      const result = await readMessages(thread._id, cursor)
      setOlder(previous => [...previous, ...result.messages])
      setOlderCursor(result.next)
    } catch {
      setOlderError(true)
    } finally {
      setLoadingOlder(false)
    }
  }

  async function deliver(item: Outgoing) {
    if (sendingIds.current.has(item.requestId)) return
    sendingIds.current.add(item.requestId)
    setOutgoing(current => [...current.filter(message => message.id !== item.id), { ...item, state: 'sending' }])
    try {
      let payload: FormData | { body: string; requestId: string } = { body: item.body, requestId: item.requestId }
      if (item.file) {
        payload = new FormData()
        payload.append('body', item.body)
        payload.append('requestId', item.requestId)
        payload.append('attachmentName', item.file.name)
        payload.append('attachment', item.file)
      }
      const { data } = await apiClient.post<{ message: Message }>(`/admin/support/threads/${thread._id}/messages`, payload,
        { timeout: item.file ? 60_000 : 15_000 })
      client.setQueryData<MessagePage>(threadKey, previous => ({
        messages: [data.message, ...(previous?.messages || [])],
        next: previous?.next ?? null,
      }))
      setOutgoing(current => current.filter(message => message.id !== item.id))
      void client.invalidateQueries({ queryKey: inboxKey })
      void client.invalidateQueries({ queryKey: threadKey })
    } catch {
      setOutgoing(current => current.map(message => message.id === item.id ? { ...message, state: 'failed' } : message))
    } finally {
      sendingIds.current.delete(item.requestId)
    }
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const body = draft.trim()
    if (!body && !attachment) return
    const requestId = crypto.randomUUID()
    pinnedToBottom.current = true
    void deliver({ id: requestId, requestId, body, createdAt: new Date().toISOString(), senderRole: 'admin',
      hasImage: !!attachment?.type.startsWith('image/'), file: attachment, state: 'sending' })
    setDraft('')
    setAttachment(null)
    setAttachmentError(false)
  }

  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card">
      <header className="flex items-center gap-3 border-b border-border px-4 py-3">
        <Button type="button" variant="ghost" className="lg:hidden" aria-label="Back to conversations" onClick={onBack}><ArrowLeft className="size-5" /></Button>
        <div className="min-w-0">
          <h2 className="break-words font-semibold">{thread.userName || 'App user'}</h2>
          <p className="break-all text-sm text-muted-foreground">{[thread.userPhone, thread.userEmail].filter(Boolean).join(' · ')}</p>
        </div>
      </header>
      <div ref={viewport} className="h-[min(56dvh,650px)] min-h-52 space-y-3 overflow-y-auto bg-muted/25 p-4" aria-label="Messages"
        onScroll={event => {
          const element = event.currentTarget
          pinnedToBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80
        }}>
        {query.isPending && <LoadingPanel label="Loading messages" />}
        {query.isError && <ErrorState message="Could not refresh messages." onRetry={() => void query.refetch()} />}
        {cursor && <Button variant="secondary" disabled={loadingOlder} onClick={() => void loadEarlier()}>
          {loadingOlder ? 'Loading…' : olderError ? 'Retry earlier messages' : 'Load earlier messages'}
        </Button>}
        {rows.map(message => <article key={message.id} className={cn(
          'w-fit max-w-[90%] space-y-1.5 rounded-2xl px-4 py-3',
          message.senderRole === 'admin' ? 'ml-auto bg-primary/10' : 'bg-muted',
        )}>
          <div className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
            <span className="font-semibold">{message.senderRole === 'admin' ? 'Support' : thread.userName || 'App user'}</span>
            <time dateTime={message.createdAt}>{timestamp(message.createdAt)}</time>
          </div>
          {message.body && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{message.body}</p>}
          {'state' in message ? (
            <>
              {!!message.file && <p className="break-all text-xs text-muted-foreground">{message.file.name}</p>}
              {message.state === 'failed' ? <Button type="button" variant="secondary" onClick={() => void deliver(message)}>Retry reply</Button> :
                <span className="text-xs text-muted-foreground" role="status">Sending…</span>}
            </>
          ) : (message.hasImage || message.attachment) && <SupportAttachment message={message} />}
        </article>)}
      </div>
      {typing && <p role="status" className="px-4 text-sm text-muted-foreground animate-pulse">User is typing…</p>}
      <form onSubmit={send} className="space-y-2 border-t border-border p-3">
        {attachment && <div className="flex max-w-full items-center gap-2 rounded-lg bg-muted p-2 text-sm">
          <Paperclip className="size-4 shrink-0" />
          <span className="flex-1 truncate">{attachment.name}</span>
          <Button type="button" variant="ghost" aria-label="Remove attachment" onClick={() => setAttachment(null)}><X className="size-4" /></Button>
        </div>}
        {attachmentError && <p role="alert" className="text-sm text-destructive">Choose a JPG, PNG, WebP or PDF up to 5 MB.</p>}
        <label className="sr-only" htmlFor="support-reply">Reply to conversation</label>
        <textarea id="support-reply" maxLength={4000} rows={2} value={draft}
          onChange={event => { setDraft(event.target.value); if (event.target.value.trim()) onType() }} placeholder="Write a reply"
          className="block w-full resize-y rounded-lg border border-border bg-background p-3 text-sm" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <input ref={fileInput} type="file" className="hidden" aria-label="Choose attachment" accept={allowedTypes.join(',')}
            onChange={event => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (!file) return
              const valid = file.size <= 5 * 1024 * 1024 && allowedTypes.includes(file.type)
              setAttachmentError(!valid)
              if (valid) setAttachment(file)
            }} />
          <Button type="button" variant="ghost" onClick={() => fileInput.current?.click()}><Paperclip className="size-4" /> Attach file</Button>
          <Button type="submit" disabled={!draft.trim() && !attachment}><Send className="size-4" /> Send reply</Button>
        </div>
      </form>
    </section>
  )
}

function SupportAttachment({ message }: { message: Message }) {
  const [url, setUrl] = useState('')
  const [unavailable, setUnavailable] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const name = message.attachment?.name || 'Support attachment'
  useEffect(() => {
    setUnavailable(false)
    setUrl('')
    const controller = new AbortController()
    let objectUrl = ''
    void apiClient.get<Blob>(`/admin/support/messages/${message.id}/attachment`, { responseType: 'blob', signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return
        objectUrl = URL.createObjectURL(data)
        setUrl(objectUrl)
      }).catch(() => { if (!controller.signal.aborted) setUnavailable(true) })
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [message.id, attempt])
  if (unavailable) return <p className="text-xs text-muted-foreground">Attachment unavailable. <button className="underline" onClick={() => setAttempt(n => n + 1)}>Retry</button></p>
  if (!url) return <p className="text-xs text-muted-foreground">Loading attachment…</p>
  if (message.hasImage || message.attachment?.type === 'image') return <>
    <button type="button" aria-label={`Enlarge ${name}`} onClick={() => dialog.current?.showModal()}
      className="block cursor-zoom-in overflow-hidden rounded-lg focus-visible:ring-2">
      <img src={url} alt={name} onError={() => setUnavailable(true)} className="max-h-56 max-w-full object-contain" />
    </button>
    <dialog ref={dialog} aria-label={name}
      className="m-auto w-fit max-w-[96vw] overflow-hidden rounded-xl bg-card p-0 text-foreground shadow-xl backdrop:bg-black/80"
      onClick={event => { if (event.target === dialog.current) dialog.current?.close() }}>
      <div className="flex items-center justify-between gap-3 px-4 py-2">
        <span className="min-w-0 truncate text-sm">{name}</span>
        <Button type="button" variant="ghost" aria-label="Close image" onClick={() => dialog.current?.close()}><X /></Button>
      </div>
      <img src={url} alt={name} className="block max-h-[78dvh] max-w-[95vw] object-contain" />
    </dialog>
  </>
  return <a className="inline-flex items-center gap-2 break-all text-sm text-primary underline" href={url} download={message.attachment?.name || 'attachment.pdf'}>
    <Download className="size-4 shrink-0" /> {message.attachment?.name || 'Download PDF'}
  </a>
}
