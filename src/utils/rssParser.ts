import type { NewsArticle } from '../types/news.ts';

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
};

export function validateHttpUrl(rawUrl: string): URL | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function decodeHtmlEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (full, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    }
    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    }
    const lower = entity.toLowerCase();
    return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, lower) ? NAMED_ENTITIES[lower] : full;
  });
}

export function stripCdata(value: string): string {
  return value.replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, '$1');
}

export function cleanXmlText(raw: string): string {
  const unwrapped = stripCdata(raw.trim());
  const firstDecode = decodeHtmlEntities(unwrapped);
  const withoutScripts = firstDecode
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const withoutTags = withoutScripts.replace(/<[^>]+>/g, ' ');
  const finalDecode = decodeHtmlEntities(withoutTags);
  return finalDecode.replace(/\s+/g, ' ').trim();
}

function extractTagContent(block: string, tagName: string): string {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = regex.exec(block);
  return match ? match[1] : '';
}

function extractAtomLink(block: string): string {
  const hrefRegex = /<link\b[^>]*\bhref=["']([^"']+)["'][^>]*\/?>/i;
  const match = hrefRegex.exec(block);
  if (match && match[1]) return match[1].trim();
  return extractTagContent(block, 'link');
}

function deriveOriginUrl(parsedUrl: URL): string {
  return `${parsedUrl.protocol}//${parsedUrl.host}/`;
}

export function extractSourceName(rawSource: string, title: string, linkUrl: URL): string {
  const cleanedSource = cleanXmlText(rawSource);
  if (cleanedSource) return cleanedSource;

  const dashIdx = title.lastIndexOf(' - ');
  if (dashIdx > 10 && dashIdx < title.length - 2) {
    const tail = title.slice(dashIdx + 3).trim();
    if (tail.length >= 2 && tail.length <= 48) {
      return tail;
    }
  }

  return linkUrl.hostname.replace(/^www\./i, '');
}

export function normalizeArticleKey(link: string, title: string): string {
  const cleanTitle = title
    .toLowerCase()
    .replace(/\s+-\s+[^-]+$/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (cleanTitle.length >= 16) {
    return `title:${cleanTitle}`;
  }
  const parsed = validateHttpUrl(link);
  if (parsed) {
    parsed.searchParams.delete('oc');
    parsed.searchParams.delete('utm_source');
    parsed.searchParams.delete('utm_medium');
    parsed.searchParams.delete('utm_campaign');
    return `url:${parsed.origin}${parsed.pathname}${parsed.search}`.toLowerCase();
  }
  return `raw:${link.trim().toLowerCase()}|${title.trim().toLowerCase()}`;
}

export interface ParsedRssFeed {
  feedTitle: string;
  feedWebsiteUrl: string;
  articles: NewsArticle[];
}

export function parseRssFeed(xml: string, feedUrl: string, maxArticles = 10): ParsedRssFeed {
  const cappedMax = Math.min(Math.max(1, Math.floor(maxArticles)), 10);
  const trimmedXml = xml.trim();

  if (
    !trimmedXml ||
    (!/<rss[\s>]/i.test(trimmedXml) && !/<feed[\s>]/i.test(trimmedXml) && !/<channel[\s>]/i.test(trimmedXml))
  ) {
    throw new Error('The URL did not return a valid RSS or Atom XML feed.');
  }

  const parsedFeedUrl = validateHttpUrl(feedUrl);
  const fallbackWebsite = parsedFeedUrl ? deriveOriginUrl(parsedFeedUrl) : '';

  const channelBlockMatch = /<channel[\s>]([\s\S]*?)<\/channel>/i.exec(trimmedXml);
  const headerSource = channelBlockMatch
    ? channelBlockMatch[1].split(/<item[\s>]/i)[0]
    : trimmedXml.split(/<entry[\s>]/i)[0];

  const feedTitle = cleanXmlText(extractTagContent(headerSource, 'title')) || 'RSS News Feed';
  const rawFeedLink = cleanXmlText(stripCdata(extractAtomLink(headerSource)));
  const validFeedWebsite = validateHttpUrl(rawFeedLink)?.toString() || fallbackWebsite;

  const articles: NewsArticle[] = [];
  const seenKeys = new Set<string>();

  // Parse RSS 2.0 <item> entries with duplicate avoidance
  const itemRegex = /<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi;
  let itemMatch: RegExpExecArray | null;
  while ((itemMatch = itemRegex.exec(trimmedXml)) !== null && articles.length < cappedMax) {
    const block = itemMatch[1];
    const title = cleanXmlText(extractTagContent(block, 'title'));
    const rawLink = decodeHtmlEntities(stripCdata(extractTagContent(block, 'link')).trim());
    const validLink = validateHttpUrl(rawLink);
    const rawPubDate = cleanXmlText(extractTagContent(block, 'pubDate') || extractTagContent(block, 'dc:date'));
    const rawDescription = cleanXmlText(
      extractTagContent(block, 'description') || extractTagContent(block, 'content:encoded')
    );
    const rawSource = extractTagContent(block, 'source');

    if (title && validLink) {
      const key = normalizeArticleKey(validLink.toString(), title);
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      articles.push({
        id: key,
        title,
        link: validLink.toString(),
        pubDate: rawPubDate || new Date().toUTCString(),
        source: extractSourceName(rawSource, title, validLink),
        description: rawDescription || 'No description provided by the RSS feed.',
      });
    }
  }

  // Fallback for Atom <entry> feeds if no RSS <item> elements exist
  if (articles.length === 0) {
    const entryRegex = /<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/gi;
    let entryMatch: RegExpExecArray | null;
    while ((entryMatch = entryRegex.exec(trimmedXml)) !== null && articles.length < cappedMax) {
      const block = entryMatch[1];
      const title = cleanXmlText(extractTagContent(block, 'title'));
      const rawLink = decodeHtmlEntities(stripCdata(extractAtomLink(block)).trim());
      const validLink = validateHttpUrl(rawLink);
      const rawPubDate = cleanXmlText(extractTagContent(block, 'published') || extractTagContent(block, 'updated'));
      const rawDescription = cleanXmlText(extractTagContent(block, 'summary') || extractTagContent(block, 'content'));
      const rawSource = extractTagContent(block, 'source');

      if (title && validLink) {
        const key = normalizeArticleKey(validLink.toString(), title);
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        articles.push({
          id: key,
          title,
          link: validLink.toString(),
          pubDate: rawPubDate || new Date().toUTCString(),
          source: extractSourceName(rawSource, title, validLink),
          description: rawDescription || 'No description provided by the feed.',
        });
      }
    }
  }

  return {
    feedTitle,
    feedWebsiteUrl: validFeedWebsite,
    articles,
  };
}
