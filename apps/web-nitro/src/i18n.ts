import i18next, { type i18n as I18nInstance } from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './messages/en.json'
import zhCN from './messages/zh-CN.json'

export type SiteLocale = 'zh-CN' | 'en'
export const DEFAULT_LOCALE: SiteLocale = 'zh-CN'

const resources = {
  'zh-CN': { translation: zhCN },
  en: { translation: en }
}

export function createSsrI18n(locale: SiteLocale = DEFAULT_LOCALE): I18nInstance {
  const inst = i18next.createInstance()
  void inst.use(initReactI18next).init({
    lng: locale,
    fallbackLng: DEFAULT_LOCALE,
    resources,
    interpolation: { escapeValue: false },
    react: { useSuspense: false }
  })
  return inst
}

let clientI18n: I18nInstance | undefined
export function getClientI18n(locale: SiteLocale = DEFAULT_LOCALE): I18nInstance {
  if (!clientI18n) {
    clientI18n = createSsrI18n(locale)
  } else if (clientI18n.language !== locale) {
    void clientI18n.changeLanguage(locale)
  }
  return clientI18n
}
