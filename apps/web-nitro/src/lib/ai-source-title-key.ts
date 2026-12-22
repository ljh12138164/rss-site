import type { SignalSourceId } from './technology-sources'

const aiSourceSearchTitleKeys = {
  openai: 'openaiTitle',
  chatgpt: 'chatgptTitle',
  anthropic: 'anthropicTitle',
  deepseek: 'deepseekTitle',
  'google-ai': 'geminiTitle',
  qwen: 'qwenTitle'
} as const satisfies Partial<Record<SignalSourceId, string>>

export function aiSourceTitleKey(id: SignalSourceId) {
  return Object.hasOwn(aiSourceSearchTitleKeys, id)
    ? aiSourceSearchTitleKeys[id as keyof typeof aiSourceSearchTitleKeys]
    : undefined
}
