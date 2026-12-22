import type { ComponentType } from 'react'
import {
  SiAmd,
  SiAnthropic,
  SiApple,
  SiArm,
  SiArstechnica,
  SiBaidu,
  SiBilibili,
  SiBytedance,
  SiCloudflare,
  SiDeepseek,
  SiElevenlabs,
  SiGithub,
  SiGo,
  SiGooglegemini,
  SiHuggingface,
  SiIgn,
  SiJuejin,
  SiKotlin,
  SiLinear,
  SiMeta,
  SiMinimax,
  SiNetflix,
  SiNvidia,
  SiPlaystation,
  SiQwen,
  SiRust,
  SiSmashingmagazine,
  SiSupabase,
  SiSvelte,
  SiSwift,
  SiTypescript,
  SiVercel,
  SiYcombinator,
  SiZhihu
} from 'react-icons/si'
import { getSignalSource, type SignalSource, type SignalSourceId } from '../lib/technology-sources'
import { cn } from '../lib/utils'
import { sheets } from './source-icons'

/** Brand-colored icon from react-icons/simple-icons. */
interface BrandIcon {
  Icon: ComponentType<{ className?: string; style?: React.CSSProperties }>
  /** Official brand hex (simple-icons). */
  color: string
  /** Chip background — light tinted brand wash so the mark reads on both themes. */
  bg: string
}

const brandIcons: Partial<Record<SignalSourceId, BrandIcon>> = {
  github: { Icon: SiGithub, color: '#181717', bg: '#f2f0ea' },
  'github-blog': { Icon: SiGithub, color: '#181717', bg: '#f2f0ea' },
  'cloudflare-blog': { Icon: SiCloudflare, color: '#f38020', bg: '#fff3e6' },
  nvidia: { Icon: SiNvidia, color: '#76b900', bg: '#f0f8e4' },
  amd: { Icon: SiAmd, color: '#ed1c24', bg: '#fde8e9' },
  arm: { Icon: SiArm, color: '#0091bd', bg: '#e6f5fa' },
  'rust-blog': { Icon: SiRust, color: '#ce422b', bg: '#fcebe8' },
  'this-week-in-rust': { Icon: SiRust, color: '#ce422b', bg: '#fcebe8' },
  'go-blog': { Icon: SiGo, color: '#00add8', bg: '#e5f7fc' },
  'svelte-blog': { Icon: SiSvelte, color: '#ff3e00', bg: '#ffece5' },
  'typescript-blog': { Icon: SiTypescript, color: '#3178c6', bg: '#e8f1fb' },
  'swift-blog': { Icon: SiSwift, color: '#f05138', bg: '#fdece9' },
  'kotlin-blog': { Icon: SiKotlin, color: '#7f52ff', bg: '#f1ecff' },
  'netflix-tech': { Icon: SiNetflix, color: '#e50914', bg: '#fce6e7' },
  'meta-engineering': { Icon: SiMeta, color: '#0467df', bg: '#e6f0fe' },
  'meta-ai': { Icon: SiMeta, color: '#0467df', bg: '#e6f0fe' },
  'smashing-magazine': { Icon: SiSmashingmagazine, color: '#d33a2c', bg: '#fbeae8' },
  'skills-all-time': { Icon: SiGithub, color: '#181717', bg: '#f2f0ea' },
  'skills-trending': { Icon: SiGithub, color: '#181717', bg: '#f2f0ea' },
  'hacker-news': { Icon: SiYcombinator, color: '#ffffff', bg: '#f0652f' },
  juejin: { Icon: SiJuejin, color: '#ffffff', bg: '#1e80ff' },
  baidu: { Icon: SiBaidu, color: '#2932e1', bg: '#e9ebfe' },
  anthropic: { Icon: SiAnthropic, color: '#d97757', bg: '#fbe9e2' },
  deepseek: { Icon: SiDeepseek, color: '#4d6bfe', bg: '#e8edff' },
  'google-ai': { Icon: SiGooglegemini, color: '#1c72fb', bg: '#e6f0fe' },
  qwen: { Icon: SiQwen, color: '#615ced', bg: '#ecebfe' },
  minimax: { Icon: SiMinimax, color: '#e21f64', bg: '#fdebf1' },
  elevenlabs: { Icon: SiElevenlabs, color: '#000000', bg: '#f2f0ea' },
  'apple-ml': { Icon: SiApple, color: '#000000', bg: '#f2f0ea' },
  bilibili: { Icon: SiBilibili, color: '#00a1d6', bg: '#e0f4fb' },
  zhihu: { Icon: SiZhihu, color: '#ffffff', bg: '#0084ff' },
  toutiao: { Icon: SiBytedance, color: '#325ab4', bg: '#e7edfb' },
  vercel: { Icon: SiVercel, color: '#000000', bg: '#f2f0ea' },
  linear: { Icon: SiLinear, color: '#5e6ad2', bg: '#eef0fc' },
  supabase: { Icon: SiSupabase, color: '#3ecf8e', bg: '#171717' },
  huggingface: { Icon: SiHuggingface, color: '#6b4700', bg: '#ffefb3' },
  'ars-technica': { Icon: SiArstechnica, color: '#ff4e00', bg: '#ffece5' },
  ign: { Icon: SiIgn, color: '#bf1313', bg: '#fbe8e8' },
  'playstation-blog': { Icon: SiPlaystation, color: '#003791', bg: '#e6eefb' },
  'ars-gaming': { Icon: SiArstechnica, color: '#ff4e00', bg: '#ffece5' }
}

const fileIcons = new Map(
  sheets.flatMap(({ image, ids }) =>
    ids.map(
      (id, i) =>
        [
          id,
          {
            backgroundImage: `url("${typeof image === 'string' ? image : (image as { src: string }).src}")`,
            backgroundSize: `100% ${ids.length * 100}%`,
            backgroundPosition: `center ${(i / Math.max(1, ids.length - 1)) * 100}%`
          }
        ] as const
    )
  )
)

const badgeColors: Partial<Record<SignalSourceId, string>> = {
  lmsys: 'bg-indigo-100 text-indigo-800',
  allenai: 'bg-teal-100 text-teal-900',
  liquidai: 'bg-sky-100 text-sky-900'
}

export function SourceIcon({
  className,
  source
}: {
  className?: string
  source: Pick<SignalSource, 'id'>
}) {
  const brand = brandIcons[source.id]
  if (brand) {
    const { Icon, color, bg } = brand
    return (
      <span
        aria-hidden="true"
        className={cn(
          'inline-flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-sm ring-1 ring-border/60',
          className
        )}
        style={{ backgroundColor: bg }}
      >
        <Icon className="size-3.5" style={{ color }} />
      </span>
    )
  }

  const file = fileIcons.get(source.id)
  if (!file) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          'inline-flex size-6 shrink-0 items-center justify-center rounded-sm font-mono text-[9px] leading-none font-semibold ring-1 ring-border/60',
          badgeColors[source.id] ?? 'bg-muted text-muted-foreground',
          className
        )}
      >
        {getSignalSource(source.id).code}
      </span>
    )
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-white p-0.5 ring-1 ring-border/60',
        className
      )}
    >
      <span className="size-full bg-no-repeat" style={file} />
    </span>
  )
}
