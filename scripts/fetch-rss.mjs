import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(ROOT_DIR, 'src', 'config', 'newsBotConfig.json');
const GEMINI_MODEL = 'gemini-helium';
const MAX_RETRIES = 2;
const INTER_ARTICLE_DELAY_MS = 250;

const NAMED_ENTITIES = {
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

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
  'by', 'from', 'as', 'is', 'was', 'are', 'were', 'be', 'been', 'being', 'this',
  'that', 'these', 'those', 'it', 'its', 'has', 'have', 'had', 'will', 'would',
  'can', 'could', 'may', 'might', 'should', 'about', 'after', 'before', 'over',
  'under', 'between', 'during', 'while', 'when', 'where', 'which', 'who', 'whom',
  'into', 'through', 'against', 'amid', 'says', 'said', 'reports', 'reported',
  'article', 'story', 'report', 'update', 'updates', 'news', 'latest', 'source',
  'original', 'details', 'provides', 'notes', 'according', 'headline', 'states',
  'mentioned', 'shared', 'published', 'covers', 'shows', 'remains', 'continue',
  'continues', 'also', 'more', 'most', 'very', 'some', 'such', 'than', 'then',
  'there', 'their', 'they', 'them', 'only', 'just', 'still', 'across',
]);

const GENERIC_PROPER_TOKENS = new Set([
  'the', 'this', 'that', 'these', 'those', 'it', 'in', 'on', 'at', 'as', 'by',
  'for', 'from', 'with', 'while', 'when', 'after', 'before', 'amid', 'according',
  'residents', 'officials', 'authorities', 'experts', 'air', 'quality', 'index',
  'pollution', 'article', 'report', 'news', 'today', 'yesterday', 'tomorrow',
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august',
  'september', 'october', 'november', 'december', 'aqi', 'pm', 'pm2', 'pm10',
  'india', 'indian', 'north', 'south', 'east', 'west', 'central',
]);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function validateHttpUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname) return null;
    return parsed;
  } catch {
    return null;
  }
}

function decodeHtmlEntities(text) {
  return text.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (full, entity) => {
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

function stripCdata(value) {
  return value.replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, '$1');
}

function cleanXmlText(raw) {
  const unwrapped = stripCdata(String(raw || '').trim());
  const firstDecode = decodeHtmlEntities(unwrapped);
  const withoutScripts = firstDecode
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const withoutTags = withoutScripts.replace(/<[^>]+>/g, ' ');
  const finalDecode = decodeHtmlEntities(withoutTags);
  return finalDecode.replace(/\s+/g, ' ').trim();
}

function extractTagContent(block, tagName) {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = regex.exec(block);
  return match ? match[1] : '';
}

function extractAtomLink(block) {
  const hrefRegex = /<link\b[^>]*\bhref=["']([^"']+)["'][^>]*\/?>/i;
  const match = hrefRegex.exec(block);
  if (match && match[1]) return match[1].trim();
  return extractTagContent(block, 'link');
}

function extractSourceName(rawSource, title, linkUrl) {
  const cleanedSource = cleanXmlText(rawSource);
  if (cleanedSource) return cleanedSource;
  const dashIdx = title.lastIndexOf(' - ');
  if (dashIdx > 10 && dashIdx < title.length - 2) {
    const tail = title.slice(dashIdx + 3).trim();
    if (tail.length >= 2 && tail.length <= 48) return tail;
  }
  return linkUrl.hostname.replace(/^www\./i, '');
}

function normalizeArticleKey(link, title) {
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

function parseRssFeed(xml, feedUrl, maxArticles = 10) {
  const cappedMax = Math.min(Math.max(1, Math.floor(maxArticles)), 10);
  const trimmed = String(xml || '').trim();
  if (!trimmed || (!/<rss[\s>]/i.test(trimmed) && !/<feed[\s>]/i.test(trimmed) && !/<channel[\s>]/i.test(trimmed))) {
    throw new Error('Response is not a valid RSS or Atom XML feed.');
  }

  const parsedFeedUrl = validateHttpUrl(feedUrl);
  const fallbackWebsite = parsedFeedUrl ? `${parsedFeedUrl.protocol}//${parsedFeedUrl.host}/` : '';

  const channelMatch = /<channel[\s>]([\s\S]*?)<\/channel>/i.exec(trimmed);
  const headerSource = channelMatch ? channelMatch[1].split(/<item[\s>]/i)[0] : trimmed.split(/<entry[\s>]/i)[0];
  const feedTitle = cleanXmlText(extractTagContent(headerSource, 'title')) || 'RSS News Feed';
  const rawFeedLink = cleanXmlText(stripCdata(extractAtomLink(headerSource)));
  const feedWebsiteUrl = validateHttpUrl(rawFeedLink)?.toString() || fallbackWebsite;

  const articles = [];
  const seenKeys = new Set();

  const itemRegex = /<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi;
  let itemMatch;
  while ((itemMatch = itemRegex.exec(trimmed)) !== null && articles.length < cappedMax) {
    const block = itemMatch[1];
    const title = cleanXmlText(extractTagContent(block, 'title'));
    const rawLink = decodeHtmlEntities(stripCdata(extractTagContent(block, 'link')).trim());
    const validLink = validateHttpUrl(rawLink);
    const pubDate = cleanXmlText(extractTagContent(block, 'pubDate') || extractTagContent(block, 'dc:date'));
    const description = cleanXmlText(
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
        pubDate: pubDate || new Date().toUTCString(),
        source: extractSourceName(rawSource, title, validLink),
        description: description || 'No description provided by the RSS feed.',
      });
    }
  }

  if (articles.length === 0) {
    const entryRegex = /<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/gi;
    let entryMatch;
    while ((entryMatch = entryRegex.exec(trimmed)) !== null && articles.length < cappedMax) {
      const block = entryMatch[1];
      const title = cleanXmlText(extractTagContent(block, 'title'));
      const rawLink = decodeHtmlEntities(stripCdata(extractAtomLink(block)).trim());
      const validLink = validateHttpUrl(rawLink);
      const pubDate = cleanXmlText(extractTagContent(block, 'published') || extractTagContent(block, 'updated'));
      const description = cleanXmlText(extractTagContent(block, 'summary') || extractTagContent(block, 'content'));
      const rawSource = extractTagContent(block, 'source');

      if (title && validLink) {
        const key = normalizeArticleKey(validLink.toString(), title);
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        articles.push({
          id: key,
          title,
          link: validLink.toString(),
          pubDate: pubDate || new Date().toUTCString(),
          source: extractSourceName(rawSource, title, validLink),
          description: description || 'No description provided by the feed.',
        });
      }
    }
  }

  return { feedTitle, feedWebsiteUrl, articles };
}

function splitSentences(text) {
  const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const protectedText = cleaned
    .replace(/(\d)\.(\d)/g, '$1<DOT>$2')
    .replace(/\b(Mr|Mrs|Ms|Dr|Prof|St|vs|deg|No|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\./gi, '$1<DOT>');
  return protectedText
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“‘'])/)
    .map((part) => part.replace(/<DOT>/g, '.').trim())
    .filter(Boolean);
}

function extractNumbers(text) {
  const matches = String(text || '').match(/\d+(?:\.\d+)?/g);
  return matches ? [...new Set(matches)] : [];
}

function extractMidSentenceCapitalizedTerms(summary) {
  const sentences = splitSentences(summary);
  const terms = [];
  for (const sentence of sentences) {
    const words = sentence.split(/\s+/);
    for (let i = 1; i < words.length; i++) {
      const cleaned = words[i].replace(/^[^A-Za-z]+|[^A-Za-z0-9]+$/g, '');
      if (cleaned.length >= 3 && /^[A-Z][a-z]+/.test(cleaned)) {
        if (!GENERIC_PROPER_TOKENS.has(cleaned.toLowerCase())) {
          terms.push(cleaned);
        }
      }
    }
  }
  return [...new Set(terms)];
}

function verifySummaryAgainstSource(summary, article) {
  const trimmedSummary = String(summary || '').trim();
  if (!trimmedSummary) {
    return { verificationStatus: 'needs_review', needsVerification: true, verificationNotes: ['Summary text was empty.'] };
  }
  const sourceCorpus = [article.title, article.description, article.source || '', article.pubDate]
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  const sourceLower = sourceCorpus.toLowerCase();
  const notes = [];

  const sentences = splitSentences(trimmedSummary);
  if (sentences.length !== 2) {
    notes.push(`Expected 2 sentences, detected ${sentences.length}.`);
  }

  const summaryNumbers = extractNumbers(trimmedSummary);
  const sourceNumbers = new Set(extractNumbers(sourceCorpus));
  const unsupportedNumbers = summaryNumbers.filter((n) => !sourceNumbers.has(n));
  if (unsupportedNumbers.length > 0) {
    notes.push(`Unverified number(s) not found in original article: ${unsupportedNumbers.join(', ')}.`);
  }

  const capTerms = extractMidSentenceCapitalizedTerms(trimmedSummary);
  const unsupportedEntities = capTerms.filter((t) => !sourceLower.includes(t.toLowerCase()));
  if (unsupportedEntities.length > 0) {
    notes.push(`Unverified proper noun(s): ${unsupportedEntities.slice(0, 4).join(', ')}.`);
  }

  const sourceWords = new Set(
    sourceLower
      .split(/[^a-z0-9]+/)
      .map((w) => w.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, ''))
      .filter((w) => w.length >= 4 && !STOP_WORDS.has(w))
  );
  const summaryWords = trimmedSummary
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map((w) => w.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, ''))
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));

  if (summaryWords.length >= 6 && sourceWords.size >= 4) {
    let matched = 0;
    for (const word of summaryWords) {
      if (sourceWords.has(word)) {
        matched++;
      } else {
        const prefix = word.slice(0, 5);
        if (prefix.length >= 4 && [...sourceWords].some((sw) => sw.startsWith(prefix))) {
          matched++;
        }
      }
    }
    const overlap = matched / summaryWords.length;
    if (overlap < 0.32) {
      notes.push(`Low overlap with original article wording (${Math.round(overlap * 100)}%).`);
    }
  }

  const needsVerification = notes.length > 0;
  return {
    verificationStatus: needsVerification ? 'needs_review' : 'supported',
    needsVerification,
    verificationNotes: notes,
  };
}

function isRetryableError(err) {
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit') ||
    msg.includes('503') ||
    msg.includes('500') ||
    msg.includes('unavailable') ||
    msg.includes('timeout') ||
    msg.includes('econnreset')
  );
}

async function summarizeArticleWithGemini(ai, article) {
  const systemInstruction = [
    'You summarize air quality and pollution news articles for general readers.',
    'Write EXACTLY TWO sentences in simple, clear English.',
    'Preserve the exact facts, numbers, city names, and meaning from the provided text.',
    'STRICT RULE: Use ONLY facts explicitly present in the provided headline, source, publication date, and description.',
    'Do NOT invent causes, numbers, locations, quotes, health recommendations, or extra details that are not stated.',
    'If the provided description is brief or repeats the headline, summarize what is stated and clearly note in the second sentence which news outlet reported it and when, without adding outside facts.',
    'Respond with JSON matching the schema.',
  ].join(' ');

  const input = [
    `Headline: ${article.title}`,
    article.source ? `Source: ${article.source}` : '',
    article.pubDate ? `Published: ${article.pubDate}` : '',
    `Original article description/content: ${article.description || ''}`,
  ]
    .filter(Boolean)
    .join('\n');

  let lastErr = null;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        input,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: {
                type: 'string',
                description: 'Exactly two clear, factual sentences summarizing only the provided article content.',
              },
            },
            required: ['summary'],
          },
        },
        store: false,
      });

      const rawText = String(interaction.output_text || '').trim();
      let summary = '';
      try {
        const parsed = JSON.parse(rawText);
        if (typeof parsed.summary === 'string') summary = parsed.summary.replace(/\s+/g, ' ').trim();
      } catch {
        if (rawText && !rawText.startsWith('{')) summary = rawText.replace(/\s+/g, ' ').trim();
      }

      if (!summary) {
        throw new Error('Gemini returned an empty summary.');
      }

      const verification = verifySummaryAgainstSource(summary, article);
      return {
        ...article,
        summary,
        summarySource: 'gemini',
        ...verification,
        summarizedAtIso: new Date().toISOString(),
      };
    } catch (err) {
      lastErr = err;
      if (attempt < MAX_RETRIES && isRetryableError(err)) {
        await sleep(600 * Math.pow(2, attempt));
        continue;
      }
      break;
    }
  }

  console.warn(`[GeminiSummary] Failed for "${article.title}": ${lastErr instanceof Error ? lastErr.message : String(lastErr)}. Retaining original description.`);
  return {
    ...article,
    summary: article.description,
    summarySource: 'original',
    verificationStatus: 'not_checked',
    needsVerification: false,
    verificationNotes: [],
  };
}

function loadExistingArticles(outputPath) {
  try {
    if (!fs.existsSync(outputPath)) return [];
    const data = JSON.parse(fs.readFileSync(outputPath, 'utf-8'));
    return Array.isArray(data.articles) ? data.articles : [];
  } catch {
    return [];
  }
}

async function main() {
  console.log('[NewsBot] Reading configuration from src/config/newsBotConfig.json...');
  const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));

  if (!config.newsBotEnabled) {
    console.log('[NewsBot] News bot is disabled in configuration. Skipping RSS retrieval.');
    return;
  }

  const parsedUrl = validateHttpUrl(config.rssFeedUrl);
  if (!parsedUrl) {
    console.error(`[NewsBot] Invalid RSS feed URL configured: "${config.rssFeedUrl}"`);
    process.exitCode = 1;
    return;
  }

  const maxArticles = Math.min(Math.max(1, Number(config.maxArticles) || 10), 10);
  const outputRelPath = typeof config.dataFilePath === 'string' ? config.dataFilePath : 'public/data/news-articles.json';
  const outputPath = path.resolve(ROOT_DIR, outputRelPath);
  if (!outputPath.startsWith(ROOT_DIR + path.sep)) {
    console.error('[NewsBot] Invalid dataFilePath outside repository root.');
    process.exitCode = 1;
    return;
  }

  const existingArticles = loadExistingArticles(outputPath);
  const cachedByKey = new Map();
  for (const existing of existingArticles) {
    if (existing.summarySource === 'gemini' && existing.summary && existing.summary.trim().length > 0) {
      const key = existing.id || normalizeArticleKey(existing.link || '', existing.title || '');
      cachedByKey.set(key, existing);
      if (existing.link) cachedByKey.set(existing.link.toLowerCase(), existing);
    }
  }

  const rawApiKey = String(process.env.GEMINI_API_KEY || '').trim();
  const ai =
    rawApiKey && rawApiKey !== 'MY_GEMINI_API_KEY'
      ? new GoogleGenAI({
          apiKey: rawApiKey,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        })
      : null;

  if (!ai) {
    console.warn('[NewsBot] GEMINI_API_KEY not configured. Original RSS descriptions will be retained.');
  }

  console.log(`[NewsBot] Fetching up to ${maxArticles} unique articles from ${parsedUrl.toString()}`);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  let parsed;
  try {
    const response = await fetch(parsedUrl.toString(), {
      signal: controller.signal,
      headers: {
        Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9',
        'User-Agent': 'VayuScopeIndia-NewsBot/1.0',
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} (${response.statusText})`);
    }

    const xml = await response.text();
    parsed = parseRssFeed(xml, parsedUrl.toString(), maxArticles);
  } catch (err) {
    const msg = err instanceof Error ? (err.name === 'AbortError' ? 'Request timed out.' : err.message) : String(err);
    const isTransient = msg.includes('HTTP 429') || msg.includes('HTTP 5') || msg.includes('timed out');
    if (isTransient && existingArticles.length > 0) {
      console.warn(`[NewsBot] Upstream RSS temporarily unavailable (${msg}). Keeping existing ${existingArticles.length} saved article(s).`);
      return;
    }
    console.error(`[NewsBot] Feed error: ${msg}`);
    process.exitCode = 1;
    return;
  } finally {
    clearTimeout(timeout);
  }

  let newlySummarized = 0;
  let reused = 0;
  let fallback = 0;
  const processedArticles = [];

  for (const article of parsed.articles) {
    const cached = cachedByKey.get(article.id) || cachedByKey.get(article.link.toLowerCase());
    if (cached) {
      processedArticles.push({
        ...article,
        source: article.source || cached.source,
        summary: cached.summary,
        summarySource: 'gemini',
        verificationStatus: cached.verificationStatus || 'not_checked',
        needsVerification: Boolean(cached.needsVerification),
        verificationNotes: Array.isArray(cached.verificationNotes) ? cached.verificationNotes : [],
        summarizedAtIso: cached.summarizedAtIso,
      });
      reused++;
      continue;
    }

    if (!ai) {
      processedArticles.push({
        ...article,
        summary: article.description,
        summarySource: 'original',
        verificationStatus: 'not_checked',
        needsVerification: false,
        verificationNotes: [],
      });
      fallback++;
      continue;
    }

    const result = await summarizeArticleWithGemini(ai, article);
    if (result.summarySource === 'gemini') {
      newlySummarized++;
      await sleep(INTER_ARTICLE_DELAY_MS);
    } else {
      fallback++;
    }
    processedArticles.push(result);
  }

  const payload = {
    feedUrl: parsedUrl.toString(),
    feedName: parsed.feedTitle || config.feedName,
    feedWebsiteUrl: parsed.feedWebsiteUrl || config.feedWebsiteUrl,
    fetchedAtIso: new Date().toISOString(),
    articleCount: processedArticles.length,
    sourceMode: 'static-json',
    articles: processedArticles,
  };

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(payload, null, 2) + '\n', 'utf-8');

  console.log(
    `[NewsBot] Success: Saved ${payload.articleCount} unique article(s) to ${outputRelPath} (Gemini new: ${newlySummarized}, reused cache: ${reused}, fallback: ${fallback}).`
  );
}

main();
