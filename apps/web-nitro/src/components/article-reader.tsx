import { ArrowUpRight } from 'lucide-react'
import { looksLikeEnglish } from '../lib/article-language'
import { articleSource, createArticlePath } from '../lib/article-route'
import { articleSummaryText, hasSummaryLength } from '../lib/article-summary-text'
import { bilibiliPlayerUrl, hasBilibiliDescription } from '../lib/bilibili-video'
import type { SignalSource } from '../lib/technology-sources'
import { cn } from '../lib/utils'
import { isPlaceholderZhihuAuthor } from '../lib/zhihu-qa'
import { ArticleBookmarkButton } from './article-bookmark-button'
import { ArticleHistoryTracker } from './article-history-tracker'
import { ArticleNewsEvent } from './article-news-event'
import { ArticleSummary } from './article-summary'
import { ArticleTranslation } from './article-translation'
import { BilibiliVideo } from './bilibili-video'
import { EditorialMotion, ReadingProgressBar } from './editorial-motion'
import { HoverPrefetchLink } from './hover-prefetch-link'
import { FormattedDate, TranslatedRegion, TranslatedText } from './site-language'
import { SiteShell } from './site-shell'
import { SourceIcon } from './source-icon'

export interface ReaderArticle {
  id: string
  source: string
  title: string
  url: string
  imageUrl?: string | null
  summary?: string | null
  contentHtml?: string | null
  author?: string | null
  publishedAt?: string | null
  firstSeenAt?: string
  lastSeenAt?: string
  contentUpdatedAt?: string
  isIndexable?: boolean
}

const dateOptions = {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'Asia/Shanghai'
} satisfies Intl.DateTimeFormatOptions

export function ArticleReader({
  article,
  source,
  related = [],
  summaryKey
}: {
  article: ReaderArticle
  source: SignalSource
  related?: { id: string; title: string; source: string; path?: string }[]
  summaryKey?: string | null
}) {
  const entry = articleSource(source.id)
  if (!entry) return null
  const section = entry.section
  const isBilibili = source.id === 'bilibili'
  const renderedBody = article.contentHtml ?? ''
  const bodyText = articleSummaryText(renderedBody)
  const body = isBilibili && !hasBilibiliDescription(bodyText) ? '' : renderedBody
  const summary =
    isBilibili && !hasBilibiliDescription(article.summary) ? null : (article.summary ?? null)
  const canTranslate = looksLikeEnglish(`${article.title}\n${body || summary || ''}`)
  const summaryText = (body ? bodyText : '') || articleSummaryText(summary)
  const resolvedSummaryKey = hasSummaryLength(summaryText) && summaryKey ? summaryKey : null
  const displayAuthor = isPlaceholderZhihuAuthor(source.id, article.author) ? null : article.author
  const outbound = article.url
  const mayHaveToc = (body.match(/<h[2-6]\b/gi)?.length ?? 0) > 1

  return (
    <SiteShell mainClassName="py-6 sm:py-10">
      <ReadingProgressBar />
      <ArticleHistoryTracker
        id={article.id}
        title={article.title}
        url={article.url}
        source={source.id}
        sourceName={source.name}
        section={section.id}
      />
      <EditorialMotion mode="article">
        <article
          className={cn(
            'mx-auto w-full max-w-[46rem] min-w-0',
            mayHaveToc ? 'xl:max-w-[62rem]' : 'xl:has-[[data-article-toc]]:max-w-[62rem]'
          )}
        >
          <TranslatedRegion
            as="nav"
            labelId="common.breadcrumb"
            className="mb-6 flex max-w-[46rem] flex-wrap items-center gap-1.5 font-mono text-xs text-muted-foreground"
          >
            <HoverPrefetchLink
              className="inline-flex min-h-9 items-center rounded-md px-2 transition-colors hover:bg-accent hover:text-primary"
              href="/"
            >
              <TranslatedText id="common.allStories" />
            </HoverPrefetchLink>
            <span aria-hidden="true">/</span>
            <HoverPrefetchLink
              className="inline-flex min-h-9 items-center rounded-md px-2 transition-colors hover:bg-accent hover:text-primary"
              href={`/${section.id}`}
            >
              <TranslatedText id={`sections.${section.id}.title`} />
            </HoverPrefetchLink>
            <span aria-hidden="true">/</span>
            <HoverPrefetchLink
              className="inline-flex min-h-9 items-center rounded-md px-2 transition-colors hover:bg-accent hover:text-primary"
              href={`/${section.id}/${source.id}`}
            >
              {source.shortName}
            </HoverPrefetchLink>
          </TranslatedRegion>
          <ArticleTranslation
            articleId={article.id}
            source={source.id}
            title={article.title}
            contentHtml={body}
            summary={summary}
            eventTimeline={section.id === 'news' && <ArticleNewsEvent articleId={article.id} />}
            video={
              isBilibili ? (
                <BilibiliVideo
                  key={article.id}
                  title={article.title}
                  playerUrl={bilibiliPlayerUrl(article.url)}
                  cover={article.imageUrl ?? null}
                />
              ) : undefined
            }
            canTranslate={canTranslate}
            summaryControl={
              resolvedSummaryKey ? (
                <ArticleSummary
                  key={resolvedSummaryKey}
                  cacheKey={resolvedSummaryKey}
                  articleId={article.id}
                  automatic
                />
              ) : undefined
            }
            sourceLabel={
              <div
                data-motion="hero-stagger"
                className="mb-4 inline-flex items-center gap-2 font-mono text-xs font-semibold text-primary"
              >
                <SourceIcon source={source} className="size-4" />
                <span>{source.name}</span>
              </div>
            }
            metadata={
              <div
                data-motion="hero-stagger"
                className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-xs text-muted-foreground"
              >
                {displayAuthor && <span>{displayAuthor}</span>}
                {article.publishedAt && (
                  <time dateTime={new Date(article.publishedAt).toISOString()}>
                    <FormattedDate date={article.publishedAt} options={dateOptions} />
                  </time>
                )}
                <a
                  href={outbound}
                  target="_blank"
                  rel="noreferrer noopener external"
                  data-outbound
                  className="group inline-flex min-h-10 items-center gap-1 rounded-md px-2 transition-colors hover:bg-accent hover:text-primary"
                >
                  <TranslatedText
                    id={isBilibili ? 'article.bilibiliWatch' : 'article.viewOriginal'}
                  />
                  <ArrowUpRight
                    className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </a>
                <ArticleBookmarkButton
                  id={article.id}
                  title={article.title}
                  url={article.url}
                  source={source.id}
                  sourceName={source.name}
                  section={section.id}
                />
              </div>
            }
          />
          <footer
            data-motion="reveal"
            className="mt-8 flex max-w-[46rem] flex-wrap items-center justify-between gap-4 border-t border-border py-6"
          >
            <p className="max-w-md text-xs leading-6 text-muted-foreground">
              <TranslatedText id="article.sourceAttribution" values={{ source: source.name }} />
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <ArticleBookmarkButton
                id={article.id}
                title={article.title}
                url={article.url}
                source={source.id}
                sourceName={source.name}
                section={section.id}
              />
              <a
                href={outbound}
                target="_blank"
                rel="noreferrer noopener external"
                data-outbound
                className="group inline-flex min-h-10 items-center gap-2 rounded-md border border-border bg-card px-3.5 text-xs font-medium text-primary transition-colors hover:border-strong hover:bg-accent"
              >
                <TranslatedText
                  id={isBilibili ? 'article.bilibiliWatch' : 'article.readOriginal'}
                />
                <ArrowUpRight
                  aria-hidden="true"
                  className="size-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                />
              </a>
            </div>
          </footer>
          {related.length > 0 && (
            <section
              data-motion="reveal"
              className="mt-6 max-w-[46rem] border-t border-border pt-6"
              aria-labelledby="same-source-articles"
            >
              <h2 id="same-source-articles" className="text-balance text-lg font-semibold">
                <TranslatedText id="article.sameSource" />
              </h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {related.map((item) => (
                  <li key={item.id}>
                    <HoverPrefetchLink
                      className="flex min-h-14 items-center rounded-lg border border-border bg-card p-3.5 text-sm font-medium leading-6 text-pretty text-foreground transition-colors hover:border-strong hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
                      href={item.path || createArticlePath(item.source, item.title, item.id)}
                    >
                      <span className="line-clamp-2">{item.title}</span>
                    </HoverPrefetchLink>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </article>
      </EditorialMotion>
    </SiteShell>
  )
}
