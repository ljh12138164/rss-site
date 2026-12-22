// Content HTML is sanitized server-side in rss-api-go (bluemonday + goquery).
export function renderArticleContent(
  html: string | null | undefined,
  _url?: string,
  _section?: string
): string {
  return html ?? ''
}
