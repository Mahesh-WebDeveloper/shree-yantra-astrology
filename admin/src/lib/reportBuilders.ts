import type {
  ActivityOverview,
  ActivityUser,
  AnalyticsStats,
  ObservabilityOverview,
  PaymentTransactionRow,
  SubscriptionOverview,
  SubscriptionRow,
} from '@/api/endpoints'
import type { NotificationItem, Stats, User } from '@/api/types'
import {
  generatePdfReport,
  pdfFormat,
  type PdfCellValue,
  type PdfColumn,
  type PdfSection,
} from '@/lib/pdf'

function contactOf(user?: { email?: string | null; phone?: string | null } | null): string {
  return user?.email || user?.phone || ''
}

function nameOf(user?: { name?: string | null } | null): string {
  return user?.name?.trim() || 'Unnamed'
}

function userCell(user?: { name?: string | null; email?: string | null; phone?: string | null } | null): PdfCellValue {
  return { t: 'user', name: nameOf(user), contact: contactOf(user) }
}

function ago(value?: string | null): string {
  if (!value) return '-'
  const t = new Date(value).getTime()
  if (Number.isNaN(t)) return '-'
  const diff = Date.now() - t
  if (diff < 0) return 'just now'
  const mins = Math.floor(diff / 60_000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 30) return `${days}d ago`
  return pdfFormat.date(value)
}

function trunc(value: string | null | undefined, max = 46): string {
  const s = (value || '').trim()
  if (!s) return '-'
  return s.length > max ? `${s.slice(0, max - 1)}...` : s
}

function chips(extra: string[]): string[] {
  return [...extra.filter(Boolean)]
}

const SEGMENT_LABELS: Record<string, string> = {
  trial_active: 'Trial active',
  trial_started: 'Trial started',
  converted: 'Converted',
  active_premium: 'Premium active',
  cancelled: 'Cancelled',
}

/* ------------------------------------------------------------------ */
/* Users screen                                                        */
/* ------------------------------------------------------------------ */

export function exportUsersReport(payload: {
  stats: Stats
  users: User[]
  totalMatched: number
  truncated: boolean
  filtersLabel?: string
}): void {
  const columns: PdfColumn[] = [
    { header: 'User', width: 62 },
    { header: 'Plan', width: 17, align: 'center' },
    { header: 'Role', width: 16, align: 'center' },
    { header: 'Status', width: 20, align: 'center' },
    { header: 'Joined', width: 23 },
    { header: 'Last login', width: 22 },
  ]

  const sections: PdfSection[] = [
    {
      kind: 'kpis',
      title: 'User base at a glance',
      items: [
        { label: 'Total users', value: pdfFormat.num(payload.stats.totalUsers), accent: 'indigo', sub: `${pdfFormat.num(payload.stats.premiumUsers)} premium · ${pdfFormat.num(payload.stats.freeUsers)} free` },
        { label: 'New this week', value: pdfFormat.num(payload.stats.newUsersLast7Days), accent: 'green', sub: 'Signups in last 7 days' },
        { label: 'Premium members', value: pdfFormat.num(payload.stats.premiumUsers), accent: 'gold', sub: 'Active paying subscribers' },
        { label: 'Free users', value: pdfFormat.num(payload.stats.freeUsers), accent: 'sky', sub: 'On the free plan' },
      ],
    },
    {
      kind: 'table',
      title: 'User directory',
      note: payload.truncated ? 'List truncated to the first 2,000 rows.' : undefined,
      columns,
      rows: payload.users.map((u): PdfCellValue[] => [
        userCell(u),
        { t: 'pill', label: String(u.plan), tone: u.plan === 'premium' ? 'gold' : 'neutral' },
        { t: 'pill', label: String(u.role), tone: u.role === 'admin' ? 'info' : 'neutral' },
        { t: 'pill', label: u.blocked ? 'Blocked' : 'Active', tone: u.blocked ? 'danger' : 'success' },
        pdfFormat.date(u.createdAt),
        u.lastLoginAt ? ago(u.lastLoginAt) : 'Never',
      ]),
    },
    {
      kind: 'callout',
      text: `Showing ${pdfFormat.num(payload.users.length)} of ${pdfFormat.num(Math.max(payload.totalMatched, payload.users.length))} matching accounts.${payload.filtersLabel ? ` Filters applied: ${payload.filtersLabel}.` : ''} Blocked accounts cannot sign in.`,
    },
  ]

  generatePdfReport({
    fileName: 'ShreeYantra_Users_Report',
    reportTitle: 'Users Report',
    reportSubtitle: 'Complete account directory with plan, role and activity overview.',
    metaChips: chips([
      `Records: ${pdfFormat.num(payload.users.length)}${payload.totalMatched > payload.users.length ? ` of ${pdfFormat.num(payload.totalMatched)}` : ''}`,
      payload.filtersLabel ? `Filters: ${payload.filtersLabel}` : '',
    ]),
    sections,
  })
}

/* ------------------------------------------------------------------ */
/* Subscriptions screen                                                */
/* ------------------------------------------------------------------ */

export function exportSubscribersReport(payload: {
  overview: SubscriptionOverview
  subs: SubscriptionRow[]
  totalMatched: number
  truncated: boolean
  filtersLabel?: string
}): void {
  const o = payload.overview
  const maxLtv = Math.max(1, ...o.topPayers.map((p) => p.totalInr))

  const sections: PdfSection[] = [
    {
      kind: 'kpis',
      title: 'Subscription & revenue snapshot',
      items: [
        { label: 'Total revenue', value: pdfFormat.inr(o.revenue.totalInr), accent: 'green', sub: `${pdfFormat.num(o.revenue.transactionCount)} payments collected` },
        { label: 'Conversion rate', value: `${o.subscriptions.conversionRatePercent}%`, accent: 'violet', sub: `${pdfFormat.num(o.subscriptions.convertedAfterTrial)} converted after trial` },
        { label: 'Active premium', value: pdfFormat.num(o.subscriptions.activePremium), accent: 'gold', sub: `${pdfFormat.num(o.subscriptions.cancelled)} cancelled / expired` },
        { label: 'Trials running', value: pdfFormat.num(o.subscriptions.trialActive), accent: 'indigo', sub: `Rs. ${o.pricing.trialInr} x ${o.pricing.trialDays}-day trial` },
      ],
    },
    {
      kind: 'table',
      title: 'Subscriber list',
      note: payload.truncated ? 'List truncated to the first 2,000 rows.' : undefined,
      columns: [
        { header: 'Subscriber', width: 56 },
        { header: 'Segment', width: 26, align: 'center' },
        { header: 'Status', width: 21, align: 'center' },
        { header: 'Paid', width: 21, align: 'right', variant: 'money' },
        { header: 'Cycles', width: 13, align: 'center' },
        { header: 'Next charge', width: 24 },
      ],
      rows: payload.subs.map((row): PdfCellValue[] => [
        userCell(row.user),
        { t: 'pill', label: SEGMENT_LABELS[row.segment] || row.segment, tone: row.segment === 'active_premium' ? 'gold' : row.segment === 'cancelled' ? 'danger' : row.segment === 'converted' ? 'success' : 'info' },
        { t: 'pill', label: row.subscription.status, tone: pdfFormat.tone(row.subscription.status) },
        pdfFormat.inr(row.totalPaidInr),
        row.subscription.paidCount,
        row.subscription.nextChargeAt ? pdfFormat.dateTime(row.subscription.nextChargeAt) : '-',
      ]),
    },
    {
      kind: 'table',
      title: 'Top payers by lifetime value',
      columns: [
        { header: 'Payer', width: 60 },
        { header: 'Payments', width: 18, align: 'center' },
        { header: 'Lifetime value', width: 24, align: 'right', variant: 'money' },
        { header: 'Share', width: 30 },
      ],
      rows: o.topPayers.map((p): PdfCellValue[] => [
        userCell(p.user),
        p.payments,
        pdfFormat.inr(p.totalInr),
        { t: 'bar', frac: p.totalInr / maxLtv },
      ]),
    },
    {
      kind: 'keyValue',
      title: 'Payment mix & milestones',
      items: [
        ['Recurring revenue', `${pdfFormat.inr(o.revenue.recurringInr)} (${o.revenue.recurringPayments} charges)`],
        ['Trial payments', `${pdfFormat.inr(o.revenue.trialInr)} (${o.revenue.trialPayments} trials)`],
        ...o.paymentMethods.map((m) => [`Method: ${m.method}`, `${m.count} payments - ${pdfFormat.inr(m.totalInr)}`] as [string, string]),
        ['First subscriber', o.milestones.firstSubscriber ? `${nameOf(o.milestones.firstSubscriber.user)} on ${pdfFormat.date(o.milestones.firstSubscriber.at)}` : '-'],
        ['Latest subscriber', o.milestones.latestSubscriber ? `${nameOf(o.milestones.latestSubscriber.user)} on ${pdfFormat.dateTime(o.milestones.latestSubscriber.at)}` : '-'],
      ],
    },
  ]

  generatePdfReport({
    fileName: 'ShreeYantra_Subscriptions_Report',
    reportTitle: 'Subscriptions Report',
    reportSubtitle: 'Razorpay subscribers, lifetime value, payment mix and conversion funnel.',
    metaChips: chips([
      `Subscribers: ${pdfFormat.num(payload.subs.length)}${payload.totalMatched > payload.subs.length ? ` of ${pdfFormat.num(payload.totalMatched)}` : ''}`,
      payload.filtersLabel ? `Filters: ${payload.filtersLabel}` : '',
    ]),
    sections,
  })
}

/* ------------------------------------------------------------------ */
/* Payments ledger (transactions tab)                                  */
/* ------------------------------------------------------------------ */

export function exportTransactionsReport(payload: {
  txs: PaymentTransactionRow[]
  totalMatched: number
  truncated: boolean
  filtersLabel?: string
}): void {
  const totalAmount = payload.txs.reduce((sum, tx) => sum + (tx.amountInr || 0), 0)
  const trialCount = payload.txs.filter((tx) => tx.isTrial).length
  const failedCount = payload.txs.filter((tx) => !['captured', 'authenticated'].includes(tx.status)).length

  const sections: PdfSection[] = [
    {
      kind: 'kpis',
      title: 'Ledger summary',
      items: [
        { label: 'Transactions', value: pdfFormat.num(payload.txs.length), accent: 'indigo', sub: 'Included in this export' },
        { label: 'Amount collected', value: pdfFormat.inr(totalAmount), accent: 'green', sub: 'Sum of all listed payments' },
        { label: 'Trial payments', value: pdfFormat.num(trialCount), accent: 'gold', sub: 'Rs. 1 trial checkouts' },
        { label: 'Not captured', value: pdfFormat.num(failedCount), accent: failedCount ? 'red' : 'sky', sub: failedCount ? 'Needs review below' : 'All payments healthy' },
      ],
    },
    {
      kind: 'table',
      title: 'Payment ledger',
      note: payload.truncated ? 'Ledger truncated to the first 2,000 rows.' : undefined,
      columns: [
        { header: 'Payer', width: 50 },
        { header: 'Captured at', width: 25, size: 6.6 },
        { header: 'Amount', width: 19, align: 'right', variant: 'money' },
        { header: 'Method', width: 17 },
        { header: 'Type', width: 17, align: 'center' },
        { header: 'Payment ID', width: 32, size: 5.9 },
        { header: 'Status', width: 18, align: 'center' },
      ],
      rows: payload.txs.map((tx): PdfCellValue[] => [
        userCell(tx.user),
        pdfFormat.dateTime(tx.capturedAt),
        pdfFormat.inr(tx.amountInr),
        tx.methodLabel || tx.method || '-',
        { t: 'pill', label: tx.isTrial ? 'Trial' : 'Renewal', tone: tx.isTrial ? 'warning' : 'success' },
        tx.providerPaymentId || '-',
        { t: 'pill', label: tx.status, tone: pdfFormat.tone(tx.status) },
      ]),
    },
    {
      kind: 'callout',
      text: `${pdfFormat.num(payload.txs.length)} transactions exported${payload.totalMatched > payload.txs.length ? ` out of ${pdfFormat.num(payload.totalMatched)} matched` : ''}.${payload.filtersLabel ? ` Filters applied: ${payload.filtersLabel}.` : ''}`,
    },
  ]

  generatePdfReport({
    fileName: 'ShreeYantra_Payments_Ledger',
    reportTitle: 'Payments Ledger',
    reportSubtitle: 'Every Razorpay transaction with method, type and provider reference IDs.',
    metaChips: chips([
      `Rows: ${pdfFormat.num(payload.txs.length)}${payload.totalMatched > payload.txs.length ? ` of ${pdfFormat.num(payload.totalMatched)}` : ''}`,
      payload.filtersLabel ? `Filters: ${payload.filtersLabel}` : '',
    ]),
    sections,
  })
}

/* ------------------------------------------------------------------ */
/* Dashboard screen                                                    */
/* ------------------------------------------------------------------ */

export function exportDashboardReport(payload: {
  stats: Stats
  subs?: SubscriptionOverview
  obs?: ObservabilityOverview
}): void {
  const { stats, subs, obs } = payload
  const maxSignup = Math.max(1, ...stats.signups.map((s) => s.count))
  const maxProvider = Math.max(1, ...stats.providers.map((p) => p.count))

  const sections: PdfSection[] = [
    {
      kind: 'kpis',
      title: 'Business KPIs',
      items: [
        { label: 'Total users', value: pdfFormat.num(stats.totalUsers), accent: 'indigo', sub: `${pdfFormat.num(stats.newUsersLast7Days)} joined this week` },
        { label: 'Total revenue', value: subs ? pdfFormat.inr(subs.revenue.totalInr) : '-', accent: 'green', sub: subs ? `${subs.revenue.transactionCount} payments` : undefined },
        { label: 'Active premium', value: pdfFormat.num(subs?.subscriptions.activePremium ?? 0), accent: 'gold', sub: subs ? `${subs.subscriptions.conversionRatePercent}% conversion rate` : undefined },
        { label: 'Free users', value: pdfFormat.num(stats.freeUsers), accent: 'sky', sub: 'Yet to subscribe' },
        { label: '5xx errors (1h)', value: pdfFormat.num(obs?.errorsLastHour ?? 0), accent: (obs?.errorsLastHour ?? 0) > 0 ? 'red' : 'green', sub: 'Server errors last hour' },
        { label: 'Open error groups', value: pdfFormat.num(obs?.openErrorGroups ?? 0), accent: 'red', sub: 'Tracked by observability' },
        { label: 'Kundli cache', value: pdfFormat.num(stats.cachedKundliCount), accent: 'violet', sub: 'Cached chart computations' },
        { label: 'AI cache', value: pdfFormat.num(stats.aiCacheCount), accent: 'green', sub: 'Cached AI responses' },
      ],
    },
    {
      kind: 'table',
      title: 'Signups - last 14 days',
      columns: [
        { header: 'Date', width: 34 },
        { header: 'New users', width: 22, align: 'center' },
        { header: 'Trend', width: 42 },
      ],
      rows: stats.signups.map((s): PdfCellValue[] => [s.date, s.count, { t: 'bar', frac: s.count / maxSignup }]),
    },
    {
      kind: 'table',
      title: 'Signup providers',
      columns: [
        { header: 'Provider', width: 44 },
        { header: 'Accounts', width: 20, align: 'center' },
        { header: 'Share', width: 40 },
      ],
      rows: stats.providers.map((p): PdfCellValue[] => [p.provider, p.count, { t: 'bar', frac: p.count / maxProvider }]),
    },
    ...(subs
      ? ([{
          kind: 'keyValue',
          title: 'Revenue detail',
          items: [
            ['Total collected', pdfFormat.inr(subs.revenue.totalInr)],
            ['Recurring revenue', `${pdfFormat.inr(subs.revenue.recurringInr)} (${subs.revenue.recurringPayments} charges)`],
            ['Trial revenue', `${pdfFormat.inr(subs.revenue.trialInr)} (${subs.revenue.trialPayments} trials)`],
            ['Cancelled / expired', pdfFormat.num(subs.subscriptions.cancelled)],
          ],
        } as PdfSection])
      : []),
  ]

  generatePdfReport({
    fileName: 'ShreeYantra_Dashboard_Summary',
    reportTitle: 'Executive Summary',
    reportSubtitle: 'One-page health check of users, revenue and platform reliability.',
    metaChips: chips([`Snapshot: ${pdfFormat.date(new Date())}`]),
    sections,
  })
}

/* ------------------------------------------------------------------ */
/* Analytics screen                                                    */
/* ------------------------------------------------------------------ */

export function exportAnalyticsReport(analytics: AnalyticsStats): void {
  const topScreens = analytics.topScreens.slice(0, 10)
  const platforms = analytics.platforms.slice(0, 8)
  const countries = analytics.countries.slice(0, 8)
  const cities = analytics.cities.slice(0, 8)
  const maxScreens = Math.max(1, ...topScreens.map((s) => s.count))
  const maxPlatform = Math.max(1, ...platforms.map((p) => p.count))
  const maxCountry = Math.max(1, ...countries.map((c) => c.count))
  const maxCity = Math.max(1, ...cities.map((c) => c.count))

  const sections: PdfSection[] = [
    {
      kind: 'kpis',
      title: 'Engagement snapshot',
      items: [
        { label: 'Active users today', value: pdfFormat.num(analytics.activeUsers.today), accent: 'indigo', sub: `${analytics.activeUsers.last7Days} in last 7 days` },
        { label: 'Devices today', value: pdfFormat.num(analytics.activeDevices.today), accent: 'sky', sub: `${analytics.activeDevices.last30Days} in last 30 days` },
        { label: 'Events today', value: pdfFormat.num(analytics.totals.eventsToday), accent: 'green', sub: `${analytics.totals.events7d} in last 7 days` },
        { label: 'Total events', value: pdfFormat.num(analytics.totals.totalEvents), accent: 'gold', sub: 'All-time tracked events' },
      ],
    },
    {
      kind: 'table',
      title: 'Top screens',
      columns: [
        { header: 'Screen', width: 52 },
        { header: 'Views', width: 16, align: 'center' },
        { header: 'Share of events', width: 30 },
      ],
      rows: topScreens.map((s): PdfCellValue[] => [trunc(s.screen, 30), s.count, { t: 'bar', frac: s.count / maxScreens }]),
    },
    {
      kind: 'table',
      title: 'Platforms',
      columns: [
        { header: 'Platform', width: 52 },
        { header: 'Events', width: 16, align: 'center' },
        { header: 'Share', width: 30 },
      ],
      rows: platforms.map((p): PdfCellValue[] => [p.platform || '-', p.count, { t: 'bar', frac: p.count / maxPlatform }]),
    },
    {
      kind: 'table',
      title: 'Top countries & cities',
      columns: [
        { header: 'Country', width: 36 },
        { header: 'Share', width: 22 },
        { header: 'City', width: 30 },
        { header: 'Share', width: 22 },
      ],
      rows: (() => {
        const len = Math.max(countries.length, cities.length)
        const rows: PdfCellValue[][] = []
        for (let i = 0; i < len; i++) {
          rows.push([
            countries[i]?.country ?? '',
            countries[i] ? { t: 'bar', frac: countries[i].count / maxCountry } : '',
            cities[i]?.city ?? '',
            cities[i] ? { t: 'bar', frac: cities[i].count / maxCity } : '',
          ])
        }
        return rows
      })(),
    },
    {
      kind: 'table',
      title: 'Recent events (latest 15)',
      columns: [
        { header: 'Time', width: 27, size: 6.6 },
        { header: 'Event', width: 34 },
        { header: 'Screen', width: 30 },
        { header: 'Location', width: 28 },
      ],
      rows: analytics.recent.slice(0, 15).map((e): PdfCellValue[] => [
        pdfFormat.dateTime(e.createdAt),
        e.name,
        e.screen || '-',
        [e.city, e.country].filter(Boolean).join(', ') || '-',
      ]),
    },
  ]

  generatePdfReport({
    fileName: 'ShreeYantra_Analytics_Report',
    reportTitle: 'App Analytics Report',
    reportSubtitle: 'Engagement, screens, devices and geography - IP based and privacy friendly.',
    metaChips: chips([`Generated: ${pdfFormat.date(new Date())}`]),
    sections,
  })
}

/* ------------------------------------------------------------------ */
/* User activity screen                                                */
/* ------------------------------------------------------------------ */

export function exportActivityReport(payload: {
  users: ActivityUser[]
  total: number
  overview?: ActivityOverview
  filtersLabel?: string
}): void {
  const onlineNow = payload.overview?.onlineUsers ?? payload.users.filter((u) => u.online).length

  const sections: PdfSection[] = [
    {
      kind: 'kpis',
      title: 'Live activity snapshot',
      items: [
        { label: 'Online right now', value: pdfFormat.num(onlineNow), accent: 'green', sub: payload.overview ? `${payload.overview.onlineDevices} devices connected` : undefined },
        { label: 'AI asks today', value: pdfFormat.num(payload.overview?.aiAsksToday ?? 0), accent: 'violet', sub: `${payload.overview?.aiAsks7d ?? 0} in last 7 days` },
        { label: 'Errors today', value: pdfFormat.num(payload.overview?.errorsToday ?? 0), accent: (payload.overview?.errorsToday ?? 0) > 0 ? 'red' : 'sky', sub: `${payload.overview?.errors7d ?? 0} in last 7 days` },
        { label: 'AI chat turns', value: pdfFormat.num(payload.overview?.chatTurnsTotal ?? 0), accent: 'gold', sub: `${payload.overview?.usersWithAiChat ?? 0} users with history` },
      ],
    },
    {
      kind: 'table',
      title: 'User activity directory',
      note: payload.users.length >= 2000 ? 'Directory truncated to the first 2,000 rows.' : undefined,
      columns: [
        { header: 'User', width: 48 },
        { header: 'Plan', width: 15, align: 'center' },
        { header: 'State', width: 17, align: 'center' },
        { header: 'Last seen', width: 18 },
        { header: 'Location', width: 24 },
        { header: 'Events', width: 13, align: 'center' },
        { header: 'Sessions', width: 14, align: 'center' },
        { header: 'AI asks', width: 12, align: 'center' },
      ],
      rows: payload.users.map((u): PdfCellValue[] => [
        { t: 'user', name: u.name || (u.deleted ? '(deleted account)' : 'Unknown'), contact: u.email || u.phone || '' },
        { t: 'pill', label: String(u.plan), tone: u.plan === 'premium' ? 'gold' : 'neutral' },
        { t: 'pill', label: u.online ? 'Online' : 'Offline', tone: u.online ? 'success' : 'neutral' },
        u.lastSeen ? ago(u.lastSeen) : '-',
        [u.city, u.country].filter(Boolean).join(', ') || '-',
        u.events,
        u.sessions,
        u.aiTurns ?? u.aiEvents ?? 0,
      ]),
    },
  ]

  generatePdfReport({
    fileName: 'ShreeYantra_User_Activity_Report',
    reportTitle: 'User Activity Report',
    reportSubtitle: 'Who is online, on which device, from where, and how much they use the app.',
    metaChips: chips([
      `Users: ${pdfFormat.num(payload.users.length)}${payload.total > payload.users.length ? ` of ${pdfFormat.num(payload.total)}` : ''}`,
      payload.filtersLabel ? `Filters: ${payload.filtersLabel}` : '',
    ]),
    sections,
  })
}

/* ------------------------------------------------------------------ */
/* Notifications screen                                                */
/* ------------------------------------------------------------------ */

export function exportNotificationsReport(items: NotificationItem[], filtersLabel?: string): void {
  const sent = items.filter((n) => n.sentAt).length
  const scheduled = items.filter((n) => n.scheduledAt && !n.sentAt).length
  const reads = items.reduce((sum, n) => sum + (n.readBy?.length ?? 0), 0)

  const sections: PdfSection[] = [
    {
      kind: 'kpis',
      title: 'Campaign summary',
      items: [
        { label: 'Notifications', value: pdfFormat.num(items.length), accent: 'indigo', sub: 'Included in this export' },
        { label: 'Sent', value: pdfFormat.num(sent), accent: 'green', sub: `${scheduled} scheduled pending` },
        { label: 'Scheduled', value: pdfFormat.num(scheduled), accent: 'gold', sub: 'Queued for delivery' },
        { label: 'Total reads', value: pdfFormat.num(reads), accent: 'violet', sub: 'Across all campaigns' },
      ],
    },
    {
      kind: 'table',
      title: 'Notification log',
      columns: [
        { header: 'Title', width: 44, size: 6.8 },
        { header: 'Type', width: 18, align: 'center' },
        { header: 'Audience', width: 20, align: 'center' },
        { header: 'State', width: 20, align: 'center' },
        { header: 'Sent', width: 24, size: 6.6 },
        { header: 'Reads', width: 11, align: 'center' },
      ],
      rows: items.map((n): PdfCellValue[] => [
        trunc(n.title, 38),
        { t: 'pill', label: n.type, tone: n.type === 'promo' ? 'gold' : n.type === 'prediction' ? 'success' : 'info' },
        { t: 'pill', label: n.audience, tone: 'neutral' },
        { t: 'pill', label: n.sentAt ? 'Sent' : n.scheduledAt ? 'Scheduled' : 'Draft', tone: n.sentAt ? 'success' : n.scheduledAt ? 'warning' : 'neutral' },
        n.sentAt ? pdfFormat.dateTime(n.sentAt) : n.scheduledAt ? `Due ${pdfFormat.dateTime(n.scheduledAt)}` : '-',
        n.readBy?.length ?? 0,
      ]),
    },
  ]

  generatePdfReport({
    fileName: 'ShreeYantra_Notifications_Report',
    reportTitle: 'Notifications Report',
    reportSubtitle: 'Push campaign history with audience, delivery state and read counts.',
    metaChips: chips([filtersLabel ? `Filters: ${filtersLabel}` : '']),
    sections,
  })
}
