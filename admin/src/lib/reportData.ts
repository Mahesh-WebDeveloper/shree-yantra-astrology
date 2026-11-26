import { endpoints } from '@/api/endpoints'
import type {
  ActivityUser,
  PaymentTransactionRow,
  SubscriptionRow,
} from '@/api/endpoints'
import type { NotificationItem, Pagination, User } from '@/api/types'

/** Safety cap so a very large dataset cannot freeze the browser tab. */
export const EXPORT_HARD_CAP = 2000

type Paged<T> = { rows: T[]; pagination?: Pagination }

async function collectAll<T>(
  fetchPage: (page: number) => Promise<Paged<T>>,
): Promise<{ items: T[]; total: number; truncated: boolean }> {
  const items: T[] = []
  let page = 1
  let total = 0
  for (;;) {
    const res = await fetchPage(page)
    items.push(...res.rows)
    if (!res.pagination) {
      total = items.length
      break
    }
    total = res.pagination.total
    if (page >= res.pagination.pages || items.length >= EXPORT_HARD_CAP) break
    page += 1
  }
  return { items, total, truncated: items.length >= EXPORT_HARD_CAP }
}

export function fetchAllUsers(params: Record<string, string | number | undefined> = {}) {
  return collectAll<User>((page) =>
    endpoints.users({ ...params, page, limit: 100 }).then((res) => ({ rows: res.users, pagination: res.pagination })),
  )
}

export function fetchAllSubscriptions(params: Record<string, string | number | undefined> = {}) {
  return collectAll<SubscriptionRow>((page) =>
    endpoints
      .subscriptions({ ...params, page, limit: 100 })
      .then((res) => ({ rows: res.subscriptions, pagination: res.pagination })),
  )
}

export function fetchAllTransactions(params: Record<string, string | number | undefined> = {}) {
  return collectAll<PaymentTransactionRow>((page) =>
    endpoints
      .paymentTransactions({ ...params, page, limit: 100 })
      .then((res) => ({ rows: res.transactions, pagination: res.pagination })),
  )
}

export function fetchAllNotifications() {
  return collectAll<NotificationItem>((page) =>
    endpoints.notifications({ page, limit: 100 }).then((res) => ({ rows: res.notifications, pagination: res.pagination })),
  )
}

export function fetchAllActivityUsers(): Promise<{ items: ActivityUser[]; total: number; truncated: boolean }> {
  const fetchPage = async (page: number): Promise<Paged<ActivityUser>> => {
    const res = await endpoints.activityUsers({ page, limit: 100 })
    const hasMore = page * 100 < res.total
    return {
      rows: res.users,
      pagination: { page, limit: 100, total: res.total, pages: hasMore ? page + 1 : page },
    }
  }
  return collectAll(fetchPage)
}
