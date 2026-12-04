import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { MessageCircle, Send } from 'lucide-react'
import { apiClient } from '@/api/client'
import { EmptyState, ErrorState, LoadingPanel } from '@/components/DataState'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type Thread = {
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
}

type MessagePage = { messages: Message[]; next: string | null }
const inboxKey = ['support-inbox']
const timestamp = (date: string) => new Date(date).toLocaleString('en-IN', {
  month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
})

async function readMessages(threadId: string, before?: string) {
  const { data } = await apiClient.get<MessagePage>(`/admin/support/threads/${threadId}`, { params: { before } })
  return data
}

export default function SupportPage() {
  const [selected, setSelected] = useState<Thread | null>(null)
  const [page, setPage] = useState(1)
  const inbox = useQuery({
    queryKey: [...inboxKey, page],
    queryFn: async () => (await apiClient.get<{ threads: Thread[]; hasMore: boolean }>('/admin/support/threads', { params: { page } })).data,
    refetchInterval: 12_000,
  })

  return (
    <div className="space-y-5">
      <header className="flex items-center gap-3">
        <div className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"><MessageCircle className="size-5" /></div>
        <h1 className="text-2xl font-semibold tracking-tight">Support Inbox</h1>
      </header>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(260px,1fr)_minmax(0,2fr)]">
        <section aria-label="Conversations" className="overflow-hidden rounded-xl border border-border bg-card">
          {inbox.isPending ? <LoadingPanel label="Loading conversations" /> :
            inbox.isError && !inbox.data ? <ErrorState message="Could not load conversations." onRetry={() => void inbox.refetch()} /> :
              !inbox.data?.threads.length ? <EmptyState title="No support messages yet." /> :
                <ul className="divide-y divide-border">
                  {inbox.data.threads.map(thread => (
                    <li key={thread._id}>
                      <button type="button" onClick={() => setSelected(thread)} aria-pressed={selected?._id === thread._id}
                        className={cn('block w-full space-y-1 px-4 py-3 text-left hover:bg-muted/50', selected?._id === thread._id && 'bg-primary/10')}>
                        <span className="flex items-start justify-between gap-3">
                          <span className="min-w-0 break-words font-semibold">{thread.userName || thread.userPhone || thread.userEmail || 'App user'}</span>
                          <time className="shrink-0 text-xs text-muted-foreground" dateTime={thread.lastMessageAt}>{timestamp(thread.lastMessageAt)}</time>
                        </span>
                        <span className="block truncate text-sm text-muted-foreground">
                          {thread.lastSenderRole === 'admin' && 'Support: '}{thread.lastMessagePreview || 'Attachment'}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>}
          {(page > 1 || inbox.data?.hasMore) && <div className="flex justify-between border-t border-border p-3">
            <Button variant="secondary" disabled={page === 1} onClick={() => setPage(value => value - 1)}>Previous</Button>
            <Button variant="secondary" disabled={!inbox.data?.hasMore} onClick={() => setPage(value => value + 1)}>Next</Button>
          </div>}
        </section>
        {selected ? <Conversation key={selected._id} thread={selected} /> : <EmptyState title="Select a conversation to read and reply." />}
      </div>
    </div>
  )
}

function Conversation({ thread }: { thread: Thread }) {
  const client = useQueryClient()
  const threadKey = ['support-thread', thread._id]
  const query = useQuery({ queryKey: threadKey, queryFn: () => readMessages(thread._id), refetchInterval: 12_000 })
  const [older, setOlder] = useState<Message[]>([])
  const [olderCursor, setOlderCursor] = useState<string | null | undefined>()
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [olderError, setOlderError] = useState(false)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState(false)
  const pending = useRef<{ body: string; requestId: string } | null>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const pinnedToBottom = useRef(true)
  const cursor = olderCursor === undefined ? query.data?.next : olderCursor
  const rows = [...new Map([...older, ...(query.data?.messages || [])].map(message => [message.id, message])).values()]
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

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const body = draft.trim()
    if (!body || sending) return
    if (pending.current?.body !== body) pending.current = { body, requestId: crypto.randomUUID() }
    setSending(true)
    setSendError(false)
    try {
      const { data } = await apiClient.post<{ message: Message }>(`/admin/support/threads/${thread._id}/messages`, pending.current)
      pinnedToBottom.current = true
      client.setQueryData<MessagePage>(threadKey, previous => ({
        messages: [data.message, ...(previous?.messages || [])],
        next: previous?.next ?? null,
      }))
      setDraft('')
      pending.current = null
      void client.invalidateQueries({ queryKey: inboxKey })
      void client.invalidateQueries({ queryKey: threadKey })
    } catch {
      setSendError(true)
    } finally {
      setSending(false)
    }
  }

  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card">
      <header className="border-b border-border px-4 py-3">
        <h2 className="break-words font-semibold">{thread.userName || 'App user'}</h2>
        <p className="break-all text-sm text-muted-foreground">{[thread.userPhone, thread.userEmail].filter(Boolean).join(' · ')}</p>
      </header>
      <div ref={viewport} className="h-[min(58vh,610px)] min-h-56 space-y-3 overflow-y-auto p-4" aria-label="Messages"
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
          {message.hasImage && <SupportImage id={message.id} />}
        </article>)}
      </div>
      <form onSubmit={send} className="space-y-2 border-t border-border p-3">
        <label className="sr-only" htmlFor="support-reply">Reply to conversation</label>
        <textarea id="support-reply" maxLength={4000} rows={3} value={draft} disabled={sending}
          onChange={event => { setDraft(event.target.value); setSendError(false) }} placeholder="Write a reply"
          className="block w-full resize-y rounded-lg border border-border bg-background p-3 text-sm" />
        <div className="flex flex-wrap items-center justify-end gap-3">
          {sendError && <p role="alert" className="text-sm text-destructive">Could not send the reply. Try again.</p>}
          <Button type="submit" disabled={!draft.trim() || sending}><Send className="size-4" /> {sending ? 'Sending…' : 'Send reply'}</Button>
        </div>
      </form>
    </section>
  )
}

function SupportImage({ id }: { id: string }) {
  const [url, setUrl] = useState('')
  const [unavailable, setUnavailable] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    let objectUrl = ''
    void apiClient.get<Blob>(`/admin/support/messages/${id}/image`, { responseType: 'blob', signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return
        objectUrl = URL.createObjectURL(data)
        setUrl(objectUrl)
      }).catch(() => { if (!controller.signal.aborted) setUnavailable(true) })
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [id])
  if (unavailable) return <p className="text-xs text-muted-foreground">Older image unavailable.</p>
  return url ? <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="Support attachment" className="max-h-64 rounded-lg object-contain" /></a> : null
}
