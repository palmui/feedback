export interface TourStep {
  id: string
  title: string
  description?: string | undefined
  target?: string | HTMLElement | (() => HTMLElement | null) | undefined
}
export type TourProgress = 'fraction' | 'dots' | 'bar' | 'none'

export interface ConsentCategory {
  id: string
  label: string
  description?: string | undefined
  required?: boolean | undefined
}
export type ConsentSelection = readonly string[]

export interface SetupChecklistItem<Icon = unknown> {
  id: string
  title: string
  description?: string | undefined
  icon?: Icon | undefined
  done?: boolean | undefined
  optional?: boolean | undefined
  action?: { label: string; href?: string } | undefined
  secondaryAction?: { label: string; href?: string } | undefined
}

export type TimelineVariant = 'simple' | 'activity' | 'feed' | 'tracking'
export type TimelineStatus = 'complete' | 'current' | 'upcoming' | 'error'

export interface TimelineEvent {
  id: string
  title: string
  description?: string | undefined
  date?: string | Date | number | undefined
  status?: TimelineStatus | undefined
  actor?: string | undefined
  avatar?: string | undefined
  details?: string | undefined
  expandable?: boolean | undefined
}

export interface TimelineLabels {
  empty: string
  loading: string
  loadMore: string
  complete: string
  current: string
  upcoming: string
  error: string
}

export interface TimelineProps {
  items: readonly TimelineEvent[]
  variant?: TimelineVariant | undefined
  groupByDay?: boolean | undefined
  stickyDays?: boolean | undefined
  timePosition?: 'inline' | 'side' | undefined
  locale?: string | undefined
  timeZone?: string | undefined
  now?: string | Date | number | undefined
  defaultExpandedKeys?: readonly string[] | undefined
  loading?: boolean | undefined
  hasMore?: boolean | undefined
  labels?: Partial<TimelineLabels> | undefined
}

export interface TimelineEntry { readonly item: TimelineEvent; readonly date: Date | null; readonly time: string }
export interface TimelineDayGroup { readonly label: string; readonly entries: TimelineEntry[] }
export interface TimelineGroupingOptions { groupByDay?: boolean | undefined; locale?: string | undefined; timeZone?: string | undefined; now?: TimelineEvent['date'] }
export interface FeedbackRect { readonly left: number; readonly top: number; readonly width: number; readonly height: number }
export interface FeedbackSizeRect { readonly width: number; readonly height: number }
