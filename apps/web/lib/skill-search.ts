import { skillPath } from '../../../shared/skills'
import type { FeedResult, SkillFeeds } from './hot-feed'
import { parseSkillMetadata } from './skill-metadata'

// Keep database IDs and unused article fields out of the two client-side rankings.
function toSkillList(feed: FeedResult) {
  if (feed.state !== 'ready') return feed
  return {
    ...feed,
    items: feed.items.map(({ sourceKey, position, title, author, summary, url }) => ({
      sourceKey,
      position,
      name: title.replace(/^#\d+\s+/, ''),
      author,
      href: skillPath(sourceKey) ?? url,
      ...parseSkillMetadata(summary)
    }))
  }
}

export function toSkillLists(feeds: SkillFeeds) {
  return {
    'skills-all-time': toSkillList(feeds['skills-all-time']),
    'skills-trending': toSkillList(feeds['skills-trending'])
  }
}

export type SkillList = ReturnType<typeof toSkillList>

function normalize(value: string) {
  return value.normalize('NFKC').toLowerCase()
}

export function searchSkillFeed(feed: SkillList, query: string): SkillList {
  const words = normalize(query).trim().split(/\s+/).filter(Boolean)
  if (feed.state !== 'ready' || !words.length) return feed
  return {
    ...feed,
    items: feed.items.filter((item) => {
      const text = normalize(
        [item.name, item.sourceKey, item.author, item.description, item.source]
          .filter(Boolean)
          .join(' ')
      )
      return words.every((word) => text.includes(word))
    })
  }
}
