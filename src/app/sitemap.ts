import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';
import { staticTournaments } from '@/lib/staticTournaments';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const pages: [string, number, MetadataRoute.Sitemap[number]['changeFrequency']][] = [
    ['', 1, 'daily'],
    ['/schedule', 0.9, 'daily'],
    ['/notice', 0.8, 'daily'],
    ['/organization', 0.7, 'monthly'],
    ['/members', 0.6, 'monthly'],
    ['/ads', 0.4, 'monthly'],
    ['/league', 0.5, 'weekly'],
    ['/league/records', 0.5, 'weekly'],
    ['/division', 0.5, 'weekly'],
    ['/board', 0.5, 'daily'],
  ];
  return [
    ...pages.map(([path, priority, changeFrequency]) => ({ url: SITE_URL + path, lastModified: now, changeFrequency, priority })),
    ...staticTournaments
      .filter((t) => t.visibility === 'public')
      .map((t) => ({ url: SITE_URL + '/schedule/' + t.id, lastModified: new Date(t.updatedAt), changeFrequency: 'weekly' as const, priority: 0.6 })),
  ];
}
