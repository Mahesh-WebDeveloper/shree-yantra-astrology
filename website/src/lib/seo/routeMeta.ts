export type PageSeo = {
  /** Route pattern, e.g. `/kundli` or `/gita/:n` */
  path: string
  title: string
  description: string
  /** Include in sitemap.xml */
  sitemap?: boolean
  /** `index` (default) or `noindex` */
  robots?: 'index' | 'noindex'
  priority?: number
  changefreq?:
    | 'always'
    | 'hourly'
    | 'daily'
    | 'weekly'
    | 'monthly'
    | 'yearly'
    | 'never'
  /** Open Graph type override */
  ogType?: 'website' | 'article'
  /** Breadcrumb labels for structured data */
  breadcrumbs?: { name: string; path: string }[]
}

function featureMeta(
  route: string,
  title: string,
  description: string,
  extra?: Partial<PageSeo>,
): PageSeo {
  return {
    path: route,
    title: `${title} | Shree Yantra Astrology`,
    description,
    sitemap: true,
    robots: 'index',
    priority: route === '/' ? 1 : 0.7,
    changefreq: route === '/' ? 'weekly' : 'monthly',
    ...extra,
  }
}

/** Static SEO registry — English meta for crawlers; on-page copy remains bilingual via LangProvider. */
export const PAGE_SEO: PageSeo[] = [
  featureMeta(
    '/faq',
    'Frequently asked questions',
    'Find answers about charts, language, naming reports and the devotional library.',
  ),
  featureMeta(
    '/',
    'Shree Yantra — Vedic Astrology App for Kundli, Panchang & Rashifal',
    'Download Shree Yantra Astrology — a Hindi-English Vedic astrology app with personalised Kundli, location-based Panchang, Rashifal, Muhurat, Kundli Milan, Numerology and a spiritual library.',
    { priority: 1, changefreq: 'weekly' },
  ),
  featureMeta(
    '/app',
    'Shree Yantra Astrology App — Features & Download',
    'Explore the Shree Yantra Astrology Android app: Janam Kundli, Rashifal, Panchang, Choghadiya, Muhurat, Vedic guidance, Gita, Ramayan, Aarti, Mantra and more.',
    {
      priority: 0.95,
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: 'App', path: '/app' },
      ],
    },
  ),
  featureMeta(
    '/shree-yantra',
    'Shree Yantra Guide — Meaning, Benefits, Puja, Placement & Meditation',
    'Complete guide to Shree Yantra (Sri Yantra / Sri Chakra): meaning, symbolism, traditional worship, puja vidhi, placement, mantra, meditation and common questions — with responsible spiritual context.',
    {
      priority: 0.95,
      ogType: 'article',
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: 'Shree Yantra Guide', path: '/shree-yantra' },
      ],
    },
  ),
  featureMeta(
    '/about',
    'About Shree Yantra Astrology',
    'Learn about Shree Yantra Astrology — our mission, editorial approach, and how we present Vedic astrology and spiritual content responsibly.',
    {
      priority: 0.6,
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: 'About', path: '/about' },
      ],
    },
  ),
  featureMeta(
    '/disclaimer',
    'Astrology & Spiritual Content Disclaimer',
    'Important disclaimer: Vedic astrology and spiritual guidance on Shree Yantra Astrology are traditional beliefs and informational guidance — not guaranteed outcomes or professional advice.',
    {
      priority: 0.5,
      robots: 'index',
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: 'Disclaimer', path: '/disclaimer' },
      ],
    },
  ),
  featureMeta(
    '/help',
    'Help & FAQ — Shree Yantra Astrology',
    'Answers to common questions about the Shree Yantra Astrology app, downloads, Kundli, Panchang and support contact.',
    { priority: 0.65 },
  ),
  featureMeta(
    '/legal',
    'Privacy Policy & Terms — Shree Yantra Astrology',
    'Privacy policy and terms of service for Shree Yantra Astrology app and website.',
    { priority: 0.4, changefreq: 'yearly' },
  ),
  featureMeta(
    '/delete-account',
    'Delete your account — Shree Yantra Astrology',
    'Request deletion of your Shree Yantra Astrology account and associated data.',
    { priority: 0.4 },
  ),
  featureMeta(
    '/privacy',
    'Privacy Policy — Shree Yantra Astrology',
    'How Shree Yantra Astrology collects, uses and protects your personal data.',
    {
      priority: 0.4,
      changefreq: 'yearly',
    },
  ),
  featureMeta(
    '/terms',
    'Terms of Service — Shree Yantra Astrology',
    'Terms of service for using Shree Yantra Astrology app and website.',
    {
      priority: 0.4,
      changefreq: 'yearly',
    },
  ),
  featureMeta(
    '/privacy-security',
    'Privacy & Security — Shree Yantra Astrology',
    'Privacy and security information for Shree Yantra Astrology.',
    {
      priority: 0.3,
      robots: 'noindex',
      sitemap: false,
    },
  ),
]

export function getSeoForPath(pathname: string): PageSeo {
  const path = pathname.replace(/\/+$/, '') || '/'
  const exact = PAGE_SEO.find((p) => p.path === path)
  if (exact) return exact

  return {
    path,
    title: 'Page Not Found | Shree Yantra Astrology',
    description:
      'The page you requested could not be found on Shree Yantra Astrology.',
    robots: 'noindex',
    sitemap: false,
  }
}

export function getSitemapEntries(): {
  loc: string
  priority: number
  changefreq: PageSeo['changefreq']
}[] {
  return PAGE_SEO.filter(
    (p) => p.sitemap !== false && p.robots !== 'noindex',
  ).map((p) => ({
    loc: p.path,
    priority: p.priority ?? 0.5,
    changefreq: p.changefreq ?? 'monthly',
  }))
}
