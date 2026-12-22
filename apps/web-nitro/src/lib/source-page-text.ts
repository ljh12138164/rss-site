import zhCNMessages from '../messages/zh-CN.json'
import { aiSourceTitleKey } from './ai-source-title-key'
import type { SignalSource } from './technology-sources'

export const AI_DESCRIPTION = '汇集 AI 官方动态、产品更新、大模型研究与技术博客。'

export function aiSourcePageText(source: Pick<SignalSource, 'id' | 'name' | 'description'>) {
  const titleKey = aiSourceTitleKey(source.id)
  const title = titleKey
    ? zhCNMessages.sourcePage[titleKey]
    : `${source.name} ${source.description}`
  return {
    title,
    description: `${source.name}：${source.description}。按时间浏览原文出处，或用 RSS 阅读器单独订阅此来源。`
  }
}
