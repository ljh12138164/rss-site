import { HomeView } from '../components/latest-overview'
import { getHomeHubData } from '../lib/home-hub'
import {
  createHomepageStructuredData,
  createPageMetadata,
  SITE_DESCRIPTION,
  SITE_HOME_TITLE,
  serializeStructuredData
} from '../lib/seo'
import { optionalCanonical } from '../lib/site-url'

export const dynamic = 'force-dynamic'

export const metadata = {
  ...createPageMetadata({
    title: SITE_HOME_TITLE,
    description: SITE_DESCRIPTION,
    path: '/',
    absoluteTitle: true
  }),
  alternates: optionalCanonical('/') ? { canonical: '/' } : undefined
}

export default async function HomePage() {
  const { digest, dailyReport, topModels } = await getHomeHubData()
  const canonical = optionalCanonical('/')

  return (
    <>
      <HomeView digest={digest} dailyReport={dailyReport} topModels={topModels} />
      {canonical && (
        <script type="application/ld+json">
          {serializeStructuredData(
            createHomepageStructuredData(canonical, dailyReport?.publishedAt)
          )}
        </script>
      )}
    </>
  )
}
