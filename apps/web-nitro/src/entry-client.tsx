import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { I18nextProvider } from 'react-i18next'
import { BrowserRouter } from 'react-router-dom'
import './globals.css'
import { AppShell } from './App'
import { getClientI18n } from './i18n'
import { InitialDataProvider, readClientInitialData } from './ssr-data'

const container = document.getElementById('root')!
const initialData = readClientInitialData()
const i18n = getClientI18n(initialData?.locale ?? 'zh-CN')

const tree = (
  <StrictMode>
    <I18nextProvider i18n={i18n}>
      <InitialDataProvider value={initialData}>
        <BrowserRouter>
          <AppShell />
        </BrowserRouter>
      </InitialDataProvider>
    </I18nextProvider>
  </StrictMode>
)

if (!container.hasChildNodes()) {
  createRoot(container).render(tree)
} else {
  hydrateRoot(container, tree)
}
