export interface ArticleTranslation {
  title: string
  contentHtml: string | null
  summary: string | null
}

export interface EventTranslation {
  title: string
  summary: string
}

export type TranslationStreamEvent =
  | { type: 'title'; title: string; total: number }
  | { type: 'block'; index: number; html: string; completed: number; total: number }
  | { type: 'summary'; summary: string }
  | { type: 'done'; translation: ArticleTranslation }
  | { type: 'error'; error: string }
