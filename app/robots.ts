import { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/seo'

// SEO-tool and scraper crawlers that send no readers. Each of their visits to a
// cached page that has expired costs an ISR regeneration (Hobby: 200K writes and
// 4 CPU-hrs a month), so they are turned away. Search engines and AI assistants
// are not listed here.
const NO_VALUE_CRAWLERS = [
  'AhrefsBot',
  'SemrushBot',
  'MJ12bot',
  'DotBot',
  'DataForSeoBot',
  'BLEXBot',
  'serpstatbot',
  'Barkrowler',
  'PetalBot',
  'Bytespider',
  'MegaIndex',
  'SeekportBot',
]

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/admin',
          '/admin/',
          '/api/',
          '/login',
          '/CLAUDE.md',
          '/assets/',
          '/404.html',
          '/cdn-cgi/',
          '/subscribe/',
        ],
      },
      { userAgent: NO_VALUE_CRAWLERS, disallow: '/' },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
