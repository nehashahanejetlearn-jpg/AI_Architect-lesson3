import { GoogleGenAI } from '@google/genai';
import type { NewsArticle } from '../src/types/news.ts';
import { splitSentences, verifySummaryAgainstSource } from '../src/utils/summaryVerifier.ts';

const GEMINI_MODEL = 'gemini-helium';
const MAX_RETRIES = 2;
const INTER_ARTICLE_DELAY_MS = 250;

let sharedClient: GoogleGenAI | null = null;
let cachedApiKey = '';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!sharedClient || cachedApiKey !== apiKey) {
    sharedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedApiKey = apiKey;
  }
  return sharedClient;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableError(err: unknown): boolean {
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

interface GeminiSummaryPayload {
  summary?: string;
}

function extractSafeSummary(rawText: string | undefined): string | null {
  if (!rawText) return null;
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  try {
    const parsed = JSON.parse(trimmed) as GeminiSummaryPayload;
    if (typeof parsed.summary === 'string' && parsed.summary.trim().length > 0) {
      return parsed.summary.replace(/\s+/g, ' ').trim();
    }
  } catch {
    // Fallback if plain text returned unexpectedly
    if (!trimmed.startsWith('{')) {
      return trimmed.replace(/\s+/g, ' ').trim();
    }
  }
  return null;
}

function formatArticleInput(article: NewsArticle): string {
  return [
    `Headline: ${article.title}`,
    article.source ? `Source: ${article.source}` : '',
    article.pubDate ? `Published: ${article.pubDate}` : '',
    `Original article description/content: ${article.description || ''}`,
  ]
    .filter(Boolean)
    .join('\n');
}

export async function summarizeArticleWithGemini(article: NewsArticle): Promise<NewsArticle> {
  const ai = getGeminiClient();
  const baseArticle: NewsArticle = {
    ...article,
    summary: article.description,
    summarySource: 'original',
    verificationStatus: 'not_checked',
    needsVerification: false,
    verificationNotes: [],
  };

  if (!ai) {
    return baseArticle;
  }

  const hasContent = Boolean((article.title && article.title.trim()) || (article.description && article.description.trim()));
  if (!hasContent) {
    return baseArticle;
  }

  const systemInstruction = [
    'You summarize air quality and pollution news articles for general readers.',
    'Write EXACTLY TWO sentences in simple, clear English.',
    'Preserve the exact facts, numbers, city names, and meaning from the provided text.',
    'STRICT RULE: Use ONLY facts explicitly present in the provided headline, source, publication date, and description.',
    'Do NOT invent causes, numbers, locations, quotes, health recommendations, or extra details that are not stated.',
    'If the provided description is brief or repeats the headline, summarize what is stated and clearly note in the second sentence which news outlet reported it and when, without adding outside facts.',
    'Respond with JSON matching the schema.',
  ].join(' ');

  let lastError: unknown = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        input: formatArticleInput(article),
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: 'low',
        },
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

      const summary = extractSafeSummary(interaction.output_text);
      if (!summary) {
        throw new Error('Gemini returned an empty summary response.');
      }

      // Sanity check that summary has readable text and verify grounding against source article
      const sentences = splitSentences(summary);
      if (sentences.length === 0) {
        throw new Error('Gemini summary contained no valid sentences.');
      }

      const verification = verifySummaryAgainstSource(summary, article);

      return {
        ...article,
        summary,
        summarySource: 'gemini',
        verificationStatus: verification.verificationStatus,
        needsVerification: verification.needsVerification,
        verificationNotes: verification.verificationNotes,
        summarizedAtIso: new Date().toISOString(),
      };
    } catch (err) {
      lastError = err;
      if (attempt < MAX_RETRIES && isRetryableError(err)) {
        const delayMs = 600 * Math.pow(2, attempt);
        await sleep(delayMs);
        continue;
      }
      break;
    }
  }

  const errMsg = lastError instanceof Error ? lastError.message : String(lastError);
  console.warn(`[GeminiSummary] Failed for "${article.title}": ${errMsg}. Retaining original description.`);
  return baseArticle;
}

export async function summarizeArticlesWithCache(
  articles: NewsArticle[],
  existingArticles: NewsArticle[]
): Promise<{
  articles: NewsArticle[];
  newlySummarizedCount: number;
  reusedCount: number;
  fallbackCount: number;
  geminiConfigured: boolean;
}> {
  const ai = getGeminiClient();
  const geminiConfigured = Boolean(ai);

  // Map stored articles that already have a valid Gemini summary so we never re-summarize the same article
  const cachedByKey = new Map<string, NewsArticle>();
  for (const existing of existingArticles) {
    if (existing.summarySource === 'gemini' && existing.summary && existing.summary.trim().length > 0) {
      const key = existing.id || existing.link.toLowerCase();
      cachedByKey.set(key, existing);
      cachedByKey.set(existing.link.toLowerCase(), existing);
    }
  }

  const results: NewsArticle[] = [];
  let newlySummarizedCount = 0;
  let reusedCount = 0;
  let fallbackCount = 0;

  for (const article of articles) {
    const key = article.id || article.link.toLowerCase();
    const cached = cachedByKey.get(key) || cachedByKey.get(article.link.toLowerCase());

    if (cached) {
      results.push({
        ...article,
        source: article.source || cached.source,
        summary: cached.summary,
        summarySource: 'gemini',
        verificationStatus: cached.verificationStatus ?? 'not_checked',
        needsVerification: Boolean(cached.needsVerification),
        verificationNotes: Array.isArray(cached.verificationNotes) ? cached.verificationNotes : [],
        summarizedAtIso: cached.summarizedAtIso,
      });
      reusedCount++;
      continue;
    }

    if (!geminiConfigured) {
      results.push({
        ...article,
        summary: article.description,
        summarySource: 'original',
        verificationStatus: 'not_checked',
        needsVerification: false,
        verificationNotes: [],
      });
      fallbackCount++;
      continue;
    }

    const summarized = await summarizeArticleWithGemini(article);
    if (summarized.summarySource === 'gemini') {
      newlySummarizedCount++;
      if (results.length < articles.length - 1) {
        await sleep(INTER_ARTICLE_DELAY_MS);
      }
    } else {
      fallbackCount++;
    }
    results.push(summarized);
  }

  return {
    articles: results,
    newlySummarizedCount,
    reusedCount,
    fallbackCount,
    geminiConfigured,
  };
}
