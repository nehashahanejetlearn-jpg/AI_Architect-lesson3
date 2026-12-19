import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { NewsArticle, NewsArticlesPayload, NewsBotConfig } from './src/types/news.ts';
import { parseRssFeed, validateHttpUrl } from './src/utils/rssParser.ts';
import { summarizeArticlesWithCache } from './server/geminiSummarizer.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CONFIG_PATH = path.resolve(__dirname, 'src', 'config', 'newsBotConfig.json');
const STATIC_ARTICLES_PATH = path.resolve(__dirname, 'public', 'data', 'news-articles.json');
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024; // 2 MB cap
const FETCH_TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MANUAL_COOLDOWN_MS = 30 * 1000; // 30 seconds cooldown to avoid upstream 429 rate limits

interface CachedRssEntry {
  cachedAt: number;
  payload: NewsArticlesPayload;
}

const rssCache = new Map<string, CachedRssEntry>();
const inflightFetches = new Map<string, Promise<NewsArticlesPayload>>();

function readNewsBotConfig(): NewsBotConfig {
  const raw = fs.readFileSync(CONFIG_PATH, 'utf-8');
  return JSON.parse(raw) as NewsBotConfig;
}

function readStaticSnapshot(): NewsArticlesPayload | null {
  try {
    if (!fs.existsSync(STATIC_ARTICLES_PATH)) return null;
    const raw = fs.readFileSync(STATIC_ARTICLES_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as NewsArticlesPayload;
    if (!Array.isArray(parsed.articles) || parsed.articles.length === 0) return null;
    return {
      ...parsed,
      sourceMode: 'static-json',
    };
  } catch {
    return null;
  }
}

function writeStaticSnapshot(payload: NewsArticlesPayload): void {
  try {
    fs.mkdirSync(path.dirname(STATIC_ARTICLES_PATH), { recursive: true });
    fs.writeFileSync(STATIC_ARTICLES_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf-8');
  } catch (err) {
    console.warn('[NewsBot] Could not persist news-articles.json snapshot:', err);
  }
}

function collectExistingArticles(cached?: CachedRssEntry): NewsArticle[] {
  const combined: NewsArticle[] = [];
  if (cached?.payload?.articles) combined.push(...cached.payload.articles);
  const snapshot = readStaticSnapshot();
  if (snapshot?.articles) combined.push(...snapshot.articles);
  return combined;
}

function isPrivateIpAddress(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((p) => !Number.isFinite(p))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast/reserved
    return false;
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // unique local
    if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
      return true; // link-local
    }
    if (lower.startsWith('::ffff:')) {
      return isPrivateIpAddress(lower.slice(7));
    }
    return false;
  }
  return true;
}

async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  const parsed = validateHttpUrl(rawUrl);
  if (!parsed) {
    throw new Error('Invalid RSS feed URL. Please provide a valid http:// or https:// URL.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('Blocked unsafe host address.');
  }

  if (net.isIP(host)) {
    if (isPrivateIpAddress(host)) {
      throw new Error('Blocked private or loopback IP address.');
    }
    return parsed;
  }

  const records = await dns.lookup(host, { all: true });
  if (!records.length) {
    throw new Error(`Could not resolve RSS feed host: ${host}`);
  }
  for (const record of records) {
    if (isPrivateIpAddress(record.address)) {
      throw new Error('Blocked RSS host resolving to a private or loopback address.');
    }
  }
  return parsed;
}

async function readTextWithLimit(response: Response, maxBytes: number): Promise<string> {
  const contentLength = response.headers.get('content-length');
  if (contentLength && Number(contentLength) > maxBytes) {
    throw new Error('RSS feed response exceeds maximum allowed size (2 MB).');
  }
  if (!response.body) {
    return await response.text();
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error('RSS feed response exceeds maximum allowed size (2 MB).');
      }
      chunks.push(value);
    }
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8').decode(combined);
}

class UpstreamHttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function fetchRssXmlSafely(initialUrl: string): Promise<{ xml: string; finalUrl: string }> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const safeUrl = await assertSafeExternalUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const response = await fetch(safeUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.1',
          'User-Agent': 'VayuScopeIndia-NewsBot/1.0',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new Error('RSS feed returned a redirect without a Location header.');
        }
        currentUrl = new URL(location, safeUrl).toString();
        continue;
      }

      if (!response.ok) {
        throw new UpstreamHttpError(
          `RSS feed returned HTTP ${response.status} (${response.statusText || 'Error'}).`,
          response.status
        );
      }

      const xml = await readTextWithLimit(response, MAX_RESPONSE_BYTES);
      return { xml, finalUrl: safeUrl.toString() };
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('RSS feed exceeded maximum redirect limit.');
}

async function fetchAndCacheRss(
  targetUrl: string,
  config: NewsBotConfig,
  isDefaultFeed: boolean
): Promise<NewsArticlesPayload> {
  const existingInflight = inflightFetches.get(targetUrl);
  if (existingInflight) {
    return existingInflight;
  }

  const fetchPromise = (async () => {
    const { xml, finalUrl } = await fetchRssXmlSafely(targetUrl);
    const parsed = parseRssFeed(xml, finalUrl, config.maxArticles || 10);

    const existingArticles = collectExistingArticles(rssCache.get(targetUrl));
    const summaryResult = await summarizeArticlesWithCache(parsed.articles, existingArticles);

    const payload: NewsArticlesPayload = {
      feedUrl: targetUrl,
      feedName: parsed.feedTitle || config.feedName,
      feedWebsiteUrl: parsed.feedWebsiteUrl || config.feedWebsiteUrl,
      fetchedAtIso: new Date().toISOString(),
      articleCount: summaryResult.articles.length,
      sourceMode: 'live-rss',
      articles: summaryResult.articles,
    };

    rssCache.set(targetUrl, { cachedAt: Date.now(), payload });
    if (isDefaultFeed && summaryResult.articles.length > 0) {
      writeStaticSnapshot(payload);
    }

    console.info(
      `[NewsBot] Retrieved ${payload.articleCount} unique article(s) from ${finalUrl} (Gemini new: ${summaryResult.newlySummarizedCount}, cached: ${summaryResult.reusedCount}, fallback: ${summaryResult.fallbackCount}, keySet: ${summaryResult.geminiConfigured}).`
    );
    return payload;
  })().finally(() => {
    inflightFetches.delete(targetUrl);
  });

  inflightFetches.set(targetUrl, fetchPromise);
  return fetchPromise;
}

async function createServer() {
  const app = express();
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  app.get('/api/rss', async (req, res) => {
    let config: NewsBotConfig;
    try {
      config = readNewsBotConfig();
    } catch (err) {
      console.error('[NewsBot] Failed to read newsBotConfig.json:', err);
      res.status(500).json({ error: 'Unable to read news bot configuration file.' });
      return;
    }

    const enabledParam = typeof req.query.enabled === 'string' ? req.query.enabled.toLowerCase() : undefined;
    const isEnabled = enabledParam !== undefined ? enabledParam === 'true' : config.newsBotEnabled;

    if (!isEnabled) {
      console.info('[NewsBot] Skipped RSS fetch because the news bot is disabled.');
      const emptyPayload: NewsArticlesPayload = {
        feedUrl: config.rssFeedUrl,
        feedName: config.feedName,
        feedWebsiteUrl: config.feedWebsiteUrl,
        fetchedAtIso: new Date().toISOString(),
        articleCount: 0,
        sourceMode: 'live-rss',
        articles: [],
      };
      res.json({ disabled: true, message: 'News bot fetching is disabled.', ...emptyPayload });
      return;
    }

    const customUrl = typeof req.query.url === 'string' && req.query.url.trim().length > 0 ? req.query.url.trim() : null;
    const targetUrl = customUrl ?? config.rssFeedUrl;
    const isDefaultFeed = targetUrl === config.rssFeedUrl;
    const isManualRefresh = req.query.refresh === 'true';

    // Serve fresh in-memory cache (only bypass on TTL or manual refresh cooldown)
    const cached = rssCache.get(targetUrl);
    if (cached) {
      const ageMs = Date.now() - cached.cachedAt;
      const ttl = isManualRefresh ? MANUAL_COOLDOWN_MS : CACHE_TTL_MS;
      const hasMissingGeminiSummary =
        Boolean(process.env.GEMINI_API_KEY?.trim()) &&
        cached.payload.articles.some((a) => a.summarySource !== 'gemini');
      if (ageMs < ttl && !hasMissingGeminiSummary) {
        const notice = isManualRefresh
          ? 'Served recently cached live RSS articles to avoid upstream rate limiting.'
          : 'Served cached live RSS articles (auto-refreshes every 10 minutes).';
        res.json({ ...cached.payload, notice });
        return;
      }
    }

    try {
      const payload = await fetchAndCacheRss(targetUrl, config, isDefaultFeed);
      res.json(payload);
    } catch (err) {
      const isRateLimitedOrTransient =
        (err instanceof UpstreamHttpError && (err.status === 429 || err.status >= 500)) ||
        (err instanceof Error && err.name === 'AbortError');

      const message =
        err instanceof Error
          ? err.name === 'AbortError'
            ? 'RSS feed request timed out after 10 seconds.'
            : err.message
          : 'Failed to retrieve articles from the RSS feed.';

      // On HTTP 429 / transient upstream failure for the configured default feed, fall back cleanly to cached or static snapshot
      if (isRateLimitedOrTransient && isDefaultFeed) {
        const baseFallback = cached?.payload
          ? { ...cached.payload, sourceMode: 'static-json' as const }
          : readStaticSnapshot();

        if (baseFallback) {
          const summaryResult = await summarizeArticlesWithCache(baseFallback.articles, baseFallback.articles);
          const enrichedFallback: NewsArticlesPayload = {
            ...baseFallback,
            articleCount: summaryResult.articles.length,
            articles: summaryResult.articles,
          };
          if (summaryResult.newlySummarizedCount > 0) {
            writeStaticSnapshot(enrichedFallback);
            rssCache.set(targetUrl, { cachedAt: Date.now(), payload: enrichedFallback });
          }
          console.warn(
            `[NewsBot] Upstream rate-limited/unavailable (${message}). Serving saved snapshot (${enrichedFallback.articleCount} articles, Gemini new: ${summaryResult.newlySummarizedCount}).`
          );
          res.json({
            ...enrichedFallback,
            notice: `Upstream feed temporarily rate-limited (${message}). Displaying saved snapshot of ${enrichedFallback.articleCount} real articles.`,
          });
          return;
        }
      }

      console.error(`[NewsBot] Error fetching ${targetUrl}: ${message}`);
      res.status(400).json({ error: message, feedUrl: targetUrl });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.info(`VayuScope India server listening on http://localhost:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
