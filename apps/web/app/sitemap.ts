import type { MetadataRoute } from 'next';
import { SITEMAP_STATIC_PATHS } from '@/lib/content/route-policy';
import { importedBots } from '@/features/bots/data/imported-bots.server';
import { knowledgeArticles } from '@/features/knowledge/data/knowledge-articles';
import { learningPaths } from '@/features/knowledge/data/learning-paths';
import { knowledgeTopics } from '@/features/knowledge/data/knowledge-topics';

/**
 * Sitemap (PB-018, PROBOTICA-SEC-IR-001-R01 M03.02).
 *
 * Source of truth is route-policy.ts — only PUBLIC_INDEXABLE routes are
 * eligible. Authenticated and application routes are intentionally excluded.
 * Dynamic knowledge routes and bot detail pages are appended here.
 */
const SITE = process.env.NEXT_PUBLIC_SITE_URL || 'https://probotica.at';

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  const url = (path: string) => `${SITE}${path === '/' ? '' : path}`;

  const staticRoutes = SITEMAP_STATIC_PATHS.map((path) => ({
    url: url(path),
    lastModified,
    changeFrequency: 'weekly' as const,
    priority: path === '/' ? 1 : 0.7,
  }));

  // Individual bot pages — high AEO/SEO value; only active bots
  const botRoutes = importedBots
    .filter((b) => b.status === 'active')
    .map((b) => ({
      url: url(`/bots/${b.slug}`),
      lastModified,
      changeFrequency: 'monthly' as const,
      priority: 0.65,
    }));

  const articleRoutes = knowledgeArticles.map((a) => ({
    url: url(`/knowledge/${a.slug}`),
    lastModified: new Date(a.updatedAt || a.publishedAt || lastModified),
    changeFrequency: 'monthly' as const,
    priority: 0.6,
  }));

  const journeyRoutes = learningPaths.map((p) => ({
    url: url(`/knowledge/path/${p.slug}`),
    lastModified,
    changeFrequency: 'monthly' as const,
    priority: 0.6,
  }));

  const categoryRoutes = knowledgeTopics.map((t) => ({
    url: url(`/knowledge/category/${t.slug}`),
    lastModified,
    changeFrequency: 'monthly' as const,
    priority: 0.5,
  }));

  return [...staticRoutes, ...botRoutes, ...articleRoutes, ...journeyRoutes, ...categoryRoutes];
}
