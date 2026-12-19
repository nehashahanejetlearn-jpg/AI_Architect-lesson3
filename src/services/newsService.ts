import type { NewsArticlesPayload } from '../types/news.ts';
import { validateHttpUrl } from '../utils/rssParser.ts';

export interface FetchRssResult {
  payload: NewsArticlesPayload;
  disabled?: boolean;
}

export async function fetchRssArticles(signal?: AbortSignal): Promise<FetchRssResult> {
  let response: Response;
  try {
    response = await fetch('/api/rss', { signal });
  } catch (err) {
    if (signal?.aborted) throw err;
    return await fetchStaticFallbackJson(signal);
  }

  // Static host fallback (e.g., GitHub Pages where /api/rss backend is absent)
  const contentType = response.headers.get('content-type') || '';
  if (response.status === 404 || (response.ok && !contentType.includes('application/json'))) {
    return await fetchStaticFallbackJson(signal);
  }

  const body = (await response.json()) as Partial<NewsArticlesPayload> & {
    error?: string;
    disabled?: boolean;
  };

  if (!response.ok) {
    throw new Error(body.error || 'Unable to load news right now.');
  }

  const articles = Array.isArray(body.articles) ? body.articles.slice(0, 10) : [];

  return {
    disabled: body.disabled,
    payload: {
      feedUrl: body.feedUrl || '',
      feedName: body.feedName || 'Air Quality News',
      feedWebsiteUrl: validateHttpUrl(body.feedWebsiteUrl || '')?.toString() || '',
      fetchedAtIso: body.fetchedAtIso || new Date().toISOString(),
      articleCount: articles.length,
      sourceMode: body.sourceMode === 'static-json' ? 'static-json' : 'live-rss',
      articles,
    },
  };
}

async function fetchStaticFallbackJson(signal?: AbortSignal): Promise<FetchRssResult> {
  const staticRes = await fetch('./data/news-articles.json', { signal });
  if (!staticRes.ok) {
    throw new Error('Unable to load news articles right now.');
  }
  const data = (await staticRes.json()) as NewsArticlesPayload;
  const articles = Array.isArray(data.articles) ? data.articles.slice(0, 10) : [];
  return {
    payload: {
      feedUrl: data.feedUrl || '',
      feedName: data.feedName || 'Air Quality News',
      feedWebsiteUrl: validateHttpUrl(data.feedWebsiteUrl || '')?.toString() || '',
      fetchedAtIso: data.fetchedAtIso || '',
      articleCount: articles.length,
      sourceMode: 'static-json',
      articles,
    },
  };
}
