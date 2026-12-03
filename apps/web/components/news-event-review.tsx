'use client'

import { AlertCircle, AlertTriangle, CheckCircle2, RefreshCw, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useId, useState } from 'react'
import { newsSentences } from '../lib/news-event-model'
import type { Resolution, ReviewItem } from '../lib/news-event-repository'

type Queue = { items: ReviewItem[]; counts: { status: string; count: number; retrying: number }[] }
type Feedback = { tone: 'success' | 'warning' | 'error'; text: string } | null

const field =
  'mt-1.5 block min-h-11 w-full max-w-full rounded-lg border border-border bg-background px-3 py-2 text-sm leading-snug focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-60'

const actions = { advance: '新增进展', support: '补充来源', hold: '需要判断', unrelated: '无关' }

const actionHints: Record<Resolution['action'], string> = {
  support: '作为补充来源归入该旧闻所在进展节点',
  advance: '在对应旧闻时间线下新增一条进展节点',
  dismiss: '忽略当前模型建议并移出待审队列',
  retry: '放弃本次结果并重新排队匹配'
}

function ReviewForm({
  item,
  save
}: {
  item: ReviewItem
  save: (input: Resolution) => Promise<void>
}) {
  const idPrefix = useId()
  const newSentences = newsSentences(item)
  const initial =
    item.candidates.find((c) => c.id === item.suggestion.candidate) ?? item.candidates[0]
  const [candidate, setCandidate] = useState(initial?.id ?? '')
  const old = item.candidates.find((c) => c.id === candidate)
  const oldSentences = old ? newsSentences(old) : []
  const [action, setAction] = useState<Resolution['action']>(
    item.suggestion.decision === 'advance' ? 'advance' : 'support'
  )
  const [fact, setFact] = useState(item.title)
  const [newSpan, setNewSpan] = useState(
    Math.max(0, newSentences.indexOf(item.suggestion.newQuote))
  )
  const [oldSpan, setOldSpan] = useState(
    initial ? Math.max(0, newsSentences(initial).indexOf(item.suggestion.oldQuote)) : 0
  )
  const [busy, setBusy] = useState(false)

  const selectedNewQuote = newSentences[newSpan] ?? ''
  const selectedOldQuote = oldSentences[oldSpan] ?? ''
  const needsMatch = action === 'advance' || action === 'support'

  return (
    <form
      aria-label={item.title}
      className="space-y-4 rounded-xl border border-border bg-background/60 p-4 sm:p-5"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        try {
          await save({ action, candidate, version: item.version, fact, oldSpan, newSpan })
        } finally {
          setBusy(false)
        }
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium text-primary">
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>模型建议 · {actions[item.suggestion.decision]}</span>
        </p>
        <span className="text-xs tabular-nums text-muted-foreground">
          候选旧闻 {item.candidates.length} 条
        </span>
      </div>

      <h3 className="break-words text-base font-semibold leading-snug">{item.title}</h3>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="min-w-0 space-y-2 rounded-lg border border-border bg-card p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="rounded bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
              新稿摘要与证据
            </span>
            {selectedNewQuote && selectedNewQuote === item.suggestion.newQuote && (
              <span className="text-xs text-muted-foreground">模型推荐句</span>
            )}
          </div>
          <p className="break-words text-sm leading-relaxed text-muted-foreground">
            {item.excerpt}
          </p>
          {selectedNewQuote && (
            <blockquote className="border-l-2 border-primary pl-3 text-sm leading-relaxed break-words">
              <span className="mb-0.5 block text-xs text-muted-foreground">已选新稿证据</span>
              {selectedNewQuote}
            </blockquote>
          )}
        </div>

        <div className="min-w-0 space-y-2 rounded-lg border border-border bg-card p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="rounded border border-border bg-background px-2 py-0.5 text-xs font-medium text-muted-foreground">
              对应旧闻对照
            </span>
            {selectedOldQuote && selectedOldQuote === item.suggestion.oldQuote && (
              <span className="text-xs text-muted-foreground">模型推荐句</span>
            )}
          </div>
          {old ? (
            <>
              <p className="break-words text-sm font-medium leading-snug">{old.title}</p>
              <p className="break-words text-sm leading-relaxed text-muted-foreground">
                {old.excerpt}
              </p>
              {selectedOldQuote && (
                <blockquote className="border-l-2 border-border pl-3 text-sm leading-relaxed break-words">
                  <span className="mb-0.5 block text-xs text-muted-foreground">已选旧稿证据</span>
                  {selectedOldQuote}
                </blockquote>
              )}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              当前没有可对照的候选旧闻，可选择忽略本条建议或重新匹配。
            </p>
          )}
        </div>
      </div>

      <fieldset disabled={busy} className="space-y-3.5 border-t border-border pt-4">
        <legend className="sr-only">确认新闻归属</legend>

        <div className="grid gap-3 sm:grid-cols-2">
          <label htmlFor={`${idPrefix}-action`} className="block min-w-0 text-sm font-medium">
            处理方式
            <select
              id={`${idPrefix}-action`}
              className={field}
              value={action}
              onChange={(e) => setAction(e.target.value as Resolution['action'])}
            >
              <option value="support">补到已有进展</option>
              <option value="advance">新增进展</option>
              <option value="dismiss">忽略本条建议</option>
              <option value="retry">重新匹配</option>
            </select>
          </label>

          {needsMatch && (
            <label htmlFor={`${idPrefix}-candidate`} className="block min-w-0 text-sm font-medium">
              对应旧闻
              <select
                id={`${idPrefix}-candidate`}
                className={field}
                required
                value={candidate}
                onChange={(e) => {
                  setCandidate(e.target.value)
                  setOldSpan(0)
                }}
              >
                {!old && <option value="">没有可用候选</option>}
                {item.candidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {needsMatch && (
          <div className="grid gap-3 sm:grid-cols-2">
            {old && (
              <label htmlFor={`${idPrefix}-old-span`} className="block min-w-0 text-sm font-medium">
                旧稿证据
                <select
                  id={`${idPrefix}-old-span`}
                  className={field}
                  value={oldSpan}
                  onChange={(e) => setOldSpan(Number(e.target.value))}
                >
                  {oldSentences.map((s, i) => (
                    <option key={s} value={i}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label htmlFor={`${idPrefix}-new-span`} className="block min-w-0 text-sm font-medium">
              新稿证据
              <select
                id={`${idPrefix}-new-span`}
                className={field}
                value={newSpan}
                onChange={(e) => setNewSpan(Number(e.target.value))}
              >
                {newSentences.map((s, i) => (
                  <option key={s} value={i}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {action === 'advance' && (
          <label htmlFor={`${idPrefix}-fact`} className="block min-w-0 text-sm font-medium">
            <span className="flex items-center justify-between gap-2">
              <span>进展说明</span>
              <span className="text-xs font-normal tabular-nums text-muted-foreground">
                {fact.length}/500
              </span>
            </span>
            <input
              id={`${idPrefix}-fact`}
              required
              maxLength={500}
              className={field}
              value={fact}
              onChange={(e) => setFact(e.target.value)}
            />
          </label>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-muted-foreground">{actionHints[action]}</p>
          <button
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
            type="submit"
          >
            {busy ? '正在保存' : '确认处理'}
          </button>
        </div>
      </fieldset>
    </form>
  )
}

export function NewsEventReview({ token }: { token: string }) {
  const [queue, setQueue] = useState<Queue | null>(null)
  const [loading, setLoading] = useState(true)
  const [feedback, setFeedback] = useState<Feedback>(null)

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true)
      try {
        const res = await fetch('/api/admin/news-event-suggestions', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
          signal
        })
        if (!res.ok) throw new Error()
        setQueue(await res.json())
      } catch {
        if (!signal?.aborted) {
          setFeedback({ tone: 'error', text: '审核队列读取失败，请刷新' })
        }
      } finally {
        if (!signal?.aborted) setLoading(false)
      }
    },
    [token]
  )

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [load])

  const counts = Object.fromEntries((queue?.counts ?? []).map((row) => [row.status, row.count]))
  const pendingCount = (counts.pending ?? 0) + (counts.running ?? 0)
  const analyzedCount =
    (counts.single ?? 0) + (counts.review ?? 0) + (counts.approved ?? 0) + (counts.dismissed ?? 0)
  const reviewCount = counts.review ?? 0
  const retryingCount = queue?.counts.find((c) => c.status === 'pending')?.retrying ?? 0

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-lg font-semibold">新闻事件审核</h2>
          <p className="text-sm text-muted-foreground">
            对照旧闻与新稿摘要，确认时间线归属与进展描述。
          </p>
        </div>
        <button
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-sm font-medium text-primary hover:border-primary/40 disabled:opacity-60"
          type="button"
          disabled={loading}
          onClick={() => {
            setFeedback(null)
            void load()
          }}
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>刷新进度</span>
        </button>
      </div>

      {queue ? (
        <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-lg border border-border bg-background px-3 py-2.5">
            <dt className="text-xs text-muted-foreground">待分析</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums">{pendingCount}</dd>
          </div>
          <div className="rounded-lg border border-border bg-background px-3 py-2.5">
            <dt className="text-xs text-muted-foreground">已分析</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums">{analyzedCount}</dd>
          </div>
          <div className="rounded-lg border border-border bg-background px-3 py-2.5">
            <dt className="text-xs text-muted-foreground">待审核</dt>
            <dd
              className={`mt-1 text-lg font-semibold tabular-nums ${reviewCount > 0 ? 'text-primary' : ''}`}
            >
              {reviewCount}
            </dd>
          </div>
          <div className="rounded-lg border border-border bg-background px-3 py-2.5">
            <dt className="text-xs text-muted-foreground">等待重试</dt>
            <dd
              className={`mt-1 text-lg font-semibold tabular-nums ${retryingCount > 0 ? 'text-amber-600 dark:text-amber-400' : ''}`}
            >
              {retryingCount}
            </dd>
          </div>
        </dl>
      ) : (
        loading && <p className="text-sm text-muted-foreground">正在读取审核队列…</p>
      )}

      <div role="status" aria-live="polite">
        {feedback && (
          <div
            className={`flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-sm ${
              feedback.tone === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : feedback.tone === 'warning'
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                  : 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300'
            }`}
          >
            {feedback.tone === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            ) : feedback.tone === 'warning' ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span className="break-words">{feedback.text}</span>
          </div>
        )}
      </div>

      {queue?.items.length === 0 && (
        <p className="rounded-lg border border-border bg-background px-4 py-6 text-center text-sm text-muted-foreground">
          当前没有待审建议
        </p>
      )}

      {queue && queue.items.length > 0 && (
        <div className="space-y-4">
          {queue.items.map((item) => (
            <ReviewForm
              key={`${item.id}:${item.version}`}
              item={item}
              save={async (input) => {
                try {
                  const res = await fetch(`/api/admin/news-event-suggestions/${item.id}/resolve`, {
                    method: 'POST',
                    headers: {
                      Authorization: `Bearer ${token}`,
                      'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(input)
                  })
                  setFeedback(
                    res.ok
                      ? { tone: 'success', text: '已保存' }
                      : res.status === 409
                        ? { tone: 'warning', text: '报道或候选已变化，请刷新后重新匹配' }
                        : { tone: 'error', text: '保存失败，请检查证据并重试' }
                  )
                  await load()
                } catch {
                  setFeedback({ tone: 'error', text: '连接失败，请刷新确认处理结果' })
                }
              }}
            />
          ))}
        </div>
      )}
    </section>
  )
}
