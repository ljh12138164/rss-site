import { createHash } from 'node:crypto'
import { convert } from 'html-to-text'
import { ArrowUpRight } from 'lucide-react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { renderArticleContent } from '../lib/article-content'
import { looksLikeEnglish } from '../lib/article-language'
import {
  articleSource,
  canIndexArticleSource,
  createArticlePath,
  parseArticleIdFromSlug
} from '../lib/article-route'
import { ARTICLE_SUMMARY_VERSION } from '../lib/article-summary-result'
import { bilibiliPlayerUrl, hasBilibiliDescription } from '../lib/bilibili-video'
import { isSafeExternalImageUrl } from '../lib/image-proxy'
import {
  articleDescription,
  createArticleStructuredData,
  createPageMetadata,
  serializeStructuredData
} from '../lib/seo'
import { getNewsArticle, getSameSourceArticles, type SignalArticle } from '../lib/signal-article'
import { optionalCanonical } from '../lib/site-url'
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

export type ArticlePageProps = { params: Promise<{ source: string; slug: string }> }
const loadArticle = cache(getNewsArticle)
function articleCanBeIndexed(article: SignalArticle) {
  return article.isIndexable === true && canIndexArticleSource(article.source)
}

function articlePreviewImage(article: SignalArticle) {
  const url = article.imageUrl
  return articleCanBeIndexed(article) && url?.startsWith('https://') && isSafeExternalImageUrl(url)
    ? url
    : undefined
}
const dateOptions = {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'Asia/Shanghai'
} satisfies Intl.DateTimeFormatOptions

async function resolveArticleRoute(params: ArticlePageProps['params'], section: string) {
  const { source, slug } = await params
  const entry = articleSource(source)
  const id = parseArticleIdFromSlug(slug)
  if (!entry || entry.section.id !== section || !id) notFound()
  return { id, source: entry.source }
}

async function resolveArticle(params: ArticlePageProps['params'], section: string) {
  const { id, source } = await resolveArticleRoute(params, section)
  const article = await loadArticle(id, source.id)
  if (!article) notFound()
  return { article, source }
}

export async function articleMetadata(props: ArticlePageProps, section: string): Promise<Metadata> {
  const { article } = await resolveArticle(props.params, section)
  const path = createArticlePath(article.source, article.title, article.id)
  const description = articleDescription(
    article.summary,
    article.summary?.trim() ? '' : renderArticleContent(article.contentHtml ?? '', article.url)
  )
  const modifiedAt = article.contentUpdatedAt ?? article.lastSeenAt
  return {
    ...createPageMetadata({
      title: article.title,
      description:
        article.source === 'bilibili' && !hasBilibiliDescription(description)
          ? article.title
          : (description ?? article.title),
      path,
      type: 'article',
      publishedTime: article.publishedAt?.toISOString(),
      modifiedTime: modifiedAt.toISOString(),
      image: articlePreviewImage(article)
    }),
    robots: { index: articleCanBeIndexed(article), follow: true }
  }
}

export function ArticleReader({
  article,
  source,
  related = []
}: {
  article: SignalArticle
  source: SignalSource
  related?: { id: string; title: string; source: string }[]
}) {
  const entry = articleSource(source.id)
  if (!entry) return null
  const section = entry.section
  const isBilibili = source.id === 'bilibili'
  const renderedBody = article.contentHtml
    ? renderArticleContent(article.contentHtml, article.url, section.id)
    : ''
  const summaryTextOptions = {
    wordwrap: false as const,
    selectors: [
      { selector: 'a', options: { ignoreHref: true } },
      { selector: 'img', format: 'skip' }
    ]
  }
  const bodyText = convert(renderedBody, summaryTextOptions).trim()
  const body = isBilibili && !hasBilibiliDescription(bodyText) ? '' : renderedBody
  const summary = isBilibili && !hasBilibiliDescription(article.summary) ? null : article.summary
  const canTranslate = looksLikeEnglish(`${article.title}\n${body || summary || ''}`)
  const summaryText = (body ? bodyText : '') || convert(summary ?? '', summaryTextOptions).trim()
  const canSummarize = Array.from(summaryText.replace(/\s/g, '')).length >= 200
  const summaryKey = `${ARTICLE_SUMMARY_VERSION}:${source.id}:${article.id}:${createHash('sha256')
    .update(JSON.stringify([article.title, body, article.summary]))
    .digest('hex')}`
  const displayAuthor = isPlaceholderZhihuAuthor(source.id, article.author) ? null : article.author
  const modifiedAt = article.contentUpdatedAt ?? article.lastSeenAt
  const canonical = optionalCanonical(createArticlePath(article.source, article.title, article.id))
  const structuredJson = canonical
    ? serializeStructuredData(
        createArticleStructuredData({
          type:
            section.id === 'news' || section.id === 'finance'
              ? 'NewsArticle'
              : section.id === 'ai' || section.id === 'technology'
                ? 'TechArticle'
                : 'Article',
          canonical,
          title: article.title,
          ...(summary ? { description: summary } : {}),
          sourceUrl: article.url,
          sourceName: source.name,
          sectionName: section.title,
          sectionPath: `/${section.id}`,
          sourcePath: `/${section.id}/${source.id}`,
          ...(article.publishedAt ? { publishedAt: article.publishedAt.toISOString() } : {}),
          modifiedAt: modifiedAt.toISOString(),
          ...(displayAuthor ? { author: displayAuthor } : {}),
          language: canTranslate ? 'en' : 'zh-CN',
          image: articlePreviewImage(article)
        })
      )
    : undefined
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
              className="inline-flex min-h-9 items-center rounded-full px-2.5 transition-colors hover:bg-accent hover:text-primary"
              href="/"
            >
              <TranslatedText id="common.allStories" />
            </HoverPrefetchLink>
            <span aria-hidden="true">/</span>
            <HoverPrefetchLink
              className="inline-flex min-h-9 items-center rounded-full px-2.5 transition-colors hover:bg-accent hover:text-primary"
              href={`/${section.id}`}
            >
              <TranslatedText id={`sections.${section.id}.title`} />
            </HoverPrefetchLink>
            <span aria-hidden="true">/</span>
            <HoverPrefetchLink
              className="inline-flex min-h-9 items-center rounded-full px-2.5 transition-colors hover:bg-accent hover:text-primary"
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
                  cover={article.imageUrl}
                />
              ) : undefined
            }
            canTranslate={canTranslate}
            summaryControl={
              canSummarize ? (
                <ArticleSummary
                  key={summaryKey}
                  cacheKey={summaryKey}
                  articleId={article.id}
                  automatic={section.id === 'news'}
                />
              ) : undefined
            }
            sourceLabel={
              <div
                data-motion="hero-stagger"
                className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 font-mono text-xs font-semibold text-primary shadow-xs"
              >
                <SourceIcon source={source} className="size-3.5" />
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
                  <time dateTime={article.publishedAt.toISOString()}>
                    <FormattedDate date={article.publishedAt} options={dateOptions} />
                  </time>
                )}
                <a
                  href={outbound}
                  target="_blank"
                  rel="noreferrer noopener external"
                  data-outbound
                  className="group inline-flex min-h-10 items-center gap-1 rounded-full px-2.5 transition-colors hover:bg-accent hover:text-primary"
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
                className="group inline-flex min-h-10 items-center gap-2 rounded-full border border-border bg-card px-4 text-xs font-medium text-primary transition-colors hover:border-primary/60 hover:bg-accent"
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
                      data-spotlight
                      className="editorial-surface editorial-surface-interactive spotlight-surface flex min-h-14 items-center rounded-xl p-3.5 text-sm font-medium leading-6 text-pretty text-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
                      href={createArticlePath(item.source, item.title, item.id)}
                    >
                      <span className="line-clamp-2">{item.title}</span>
                    </HoverPrefetchLink>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {structuredJson && <script type="application/ld+json">{structuredJson}</script>}
        </article>
      </EditorialMotion>
    </SiteShell>
  )
}

export async function renderArticlePage(props: ArticlePageProps, section: string) {
  const { id, source } = await resolveArticleRoute(props.params, section)
  const [article, related] = await Promise.all([
    loadArticle(id, source.id),
    getSameSourceArticles(id, source.id).catch(() => [])
  ])
  if (!article) notFound()
  return <ArticleReader article={article} source={source} related={related} />
}
