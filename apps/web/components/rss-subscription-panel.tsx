'use client'

import { listSignalSections, listSignalSources } from '@rss-site/signals'
import { Check, Copy } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { rssSourcesPath } from '../lib/rss-selection'
import { ActionButton } from './action-button'
import { SourceIcon } from './source-icon'
import { UiCheckbox, UiCheckboxGroup } from './ui/checkbox'
import { UiRadio, UiRadioGroup } from './ui/radio-group'
import { UiSelect } from './ui/select'
import { UiTextField } from './ui/text-field'

const articleSections = listSignalSections().filter(
  (section) => listSignalSources({ section: section.id, isArticle: true }).length > 0
)

const articleSources = listSignalSources({ isArticle: true })

export default function RssSubscriptionPanel({
  basePath,
  defaultMode
}: {
  basePath: string
  defaultMode: 'section' | 'custom'
}) {
  const t = useTranslations('rss')
  const tCommon = useTranslations('common')
  const tNav = useTranslations('nav')
  const tSearch = useTranslations('search')
  const tSections = useTranslations('sections')
  const address = window.location.origin
  const [copied, setCopied] = useState(false)
  const [messageKey, setMessageKey] = useState<'copiedUrl' | 'manualCopyUrl' | null>(null)
  const [mode, setMode] = useState<'section' | 'custom'>(defaultMode)
  const [selectedSection, setSelectedSection] = useState(basePath.slice(1))
  const [selected, setSelected] = useState<string[]>([])
  const [filterSection, setFilterSection] = useState(
    defaultMode === 'custom' ? '' : basePath.slice(1)
  )

  const sectionAddress = new URL(`/feeds/${selectedSection}.xml`, address).href
  const customAddress =
    mode === 'custom' && selected.length ? new URL(rssSourcesPath(selected), address).href : ''
  const currentAddress = mode === 'section' ? sectionAddress : customAddress
  const visibleSources = articleSources.filter(
    (source) => !filterSection || source.section === filterSection
  )

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(currentAddress)
      setCopied(true)
      setMessageKey('copiedUrl')
    } catch {
      setCopied(false)
      setMessageKey('manualCopyUrl')
    }
  }

  return (
    <>
      <UiRadioGroup
        label={t('scope')}
        value={mode}
        onChange={(next) => {
          setMode(next as 'section' | 'custom')
          setCopied(false)
          setMessageKey(null)
        }}
        className="mt-4"
      >
        <UiRadio value="section">{t('entireChannel')}</UiRadio>
        <UiRadio value="custom">{t('selectedSources')}</UiRadio>
      </UiRadioGroup>

      {mode === 'section' ? (
        <UiSelect
          label={tSearch('channel')}
          value={selectedSection}
          onChange={(next) => {
            setSelectedSection(next)
            setCopied(false)
            setMessageKey(null)
          }}
          options={[
            { value: 'daily', label: tNav('dailyBriefing') },
            ...articleSections.map((section) => ({
              value: section.id,
              label: tSections(`${section.id}.title`)
            }))
          ]}
          className="mt-4"
        />
      ) : (
        <div className="mt-4 space-y-3">
          <UiSelect
            label={t('filterByChannel')}
            layout="inline"
            value={filterSection}
            onChange={setFilterSection}
            options={[
              { value: '', label: tSearch('allChannels') },
              ...articleSections.map((section) => ({
                value: section.id,
                label: tSections(`${section.id}.title`)
              }))
            ]}
            triggerClassName="w-44"
          />

          <div className="overflow-hidden rounded-sm border border-border bg-card">
            <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-2">
              <span className="font-mono text-xs font-medium text-muted-foreground tabular-nums">
                {t('selectedCount', {
                  selected: selected.length,
                  total: articleSources.length
                })}
              </span>
              {selected.length > 0 && (
                <ActionButton
                  variant="ghost"
                  size="default"
                  className="min-h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                  onPress={() => {
                    setSelected([])
                    setCopied(false)
                    setMessageKey(null)
                  }}
                >
                  {t('clearSelection')}
                </ActionButton>
              )}
            </div>
            <UiCheckboxGroup
              ariaLabel={t('selectSourcesAria')}
              value={selected}
              onChange={(next) => {
                setSelected(next)
                setCopied(false)
                setMessageKey(null)
              }}
              className="max-h-52 divide-y divide-border/50 overflow-y-auto slim-scrollbar px-3 py-1"
            >
              {visibleSources.map((source) => (
                <UiCheckbox key={source.id} value={source.id} className="py-1">
                  <SourceIcon source={source} className="size-4" />
                  <span className="truncate" title={source.name}>
                    {source.name}
                  </span>
                </UiCheckbox>
              ))}
            </UiCheckboxGroup>
          </div>
        </div>
      )}

      <div className="mt-4 space-y-1.5">
        <label className="block text-xs font-medium text-muted-foreground" htmlFor="rss-address">
          {t('feedUrl')}
        </label>
        <div className="flex items-center gap-2">
          <UiTextField
            id="rss-address"
            ariaLabel={t('feedUrl')}
            isReadOnly
            value={currentAddress}
            placeholder={t('selectAtLeastOne')}
            onFocus={(event) => event.currentTarget.select()}
            className="flex-1"
            inputClassName="font-mono text-xs"
          />
          <ActionButton isDisabled={!currentAddress} onPress={() => void copyAddress()}>
            {copied ? (
              <Check className="size-3.5" aria-hidden="true" />
            ) : (
              <Copy className="size-3.5" aria-hidden="true" />
            )}
            {copied ? tCommon('copied') : tCommon('copy')}
          </ActionButton>
        </div>
      </div>

      <p role="status" className="mt-2 min-h-5 font-mono text-xs text-primary">
        {messageKey ? t(messageKey) : ''}
      </p>
    </>
  )
}
