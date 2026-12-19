import type { NewsArticle, SummaryVerificationStatus } from '../types/news.ts';

export interface VerificationResult {
  verificationStatus: SummaryVerificationStatus;
  needsVerification: boolean;
  verificationNotes: string[];
}

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
  'by', 'from', 'as', 'is', 'was', 'are', 'were', 'be', 'been', 'being', 'this',
  'that', 'these', 'those', 'it', 'its', 'has', 'have', 'had', 'will', 'would',
  'can', 'could', 'may', 'might', 'should', 'about', 'after', 'before', 'over',
  'under', 'between', 'during', 'while', 'when', 'where', 'which', 'who', 'whom',
  'into', 'through', 'against', 'amid', 'says', 'said', 'reports', 'reported',
  'article', 'story', 'report', 'update', 'updates', 'news', 'latest', 'source',
  'original', 'details', 'provides', 'provides', 'notes', 'according', 'headline',
  'states', 'mentioned', 'shared', 'published', 'covers', 'shows', 'remains',
  'continue', 'continues', 'also', 'more', 'most', 'very', 'some', 'such', 'than',
  'then', 'there', 'their', 'they', 'them', 'only', 'just', 'still', 'across',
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

function normalizeToken(word: string): string {
  return word.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
}

export function splitSentences(text: string): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  // Protect common decimal points and abbreviations so "6.2°C" or "deg. C" aren't split
  const protectedText = cleaned
    .replace(/(\d)\.(\d)/g, '$1<DOT>$2')
    .replace(/\b(Mr|Mrs|Ms|Dr|Prof|St|vs|deg|No|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\./gi, '$1<DOT>');

  return protectedText
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“‘'])/)
    .map((part) => part.replace(/<DOT>/g, '.').trim())
    .filter(Boolean);
}

function extractNumbers(text: string): string[] {
  const matches = text.match(/\d+(?:\.\d+)?/g);
  return matches ? [...new Set(matches)] : [];
}

function extractMidSentenceCapitalizedTerms(summary: string): string[] {
  const sentences = splitSentences(summary);
  const terms: string[] = [];
  for (const sentence of sentences) {
    const words = sentence.split(/\s+/);
    // Start at index 1 to ignore normal sentence-initial capitalization
    for (let i = 1; i < words.length; i++) {
      const cleaned = words[i].replace(/^[^A-Za-z]+|[^A-Za-z0-9]+$/g, '');
      if (cleaned.length >= 3 && /^[A-Z][a-z]+/.test(cleaned)) {
        const lower = cleaned.toLowerCase();
        if (!GENERIC_PROPER_TOKENS.has(lower)) {
          terms.push(cleaned);
        }
      }
    }
  }
  return [...new Set(terms)];
}

/**
 * Heuristic fact-grounding check comparing a generated summary against its
 * original RSS article metadata/text. This flags potential unsupported claims
 * for manual review and never guarantees complete factual accuracy.
 */
export function verifySummaryAgainstSource(
  summary: string,
  article: Pick<NewsArticle, 'title' | 'description' | 'source' | 'pubDate'>
): VerificationResult {
  const trimmedSummary = summary.trim();
  if (!trimmedSummary) {
    return {
      verificationStatus: 'needs_review',
      needsVerification: true,
      verificationNotes: ['Summary text was empty.'],
    };
  }

  const sourceCorpus = [article.title, article.description, article.source || '', article.pubDate]
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  const sourceLower = sourceCorpus.toLowerCase();

  const notes: string[] = [];

  // 1. Check sentence count (target is exactly two sentences)
  const sentences = splitSentences(trimmedSummary);
  if (sentences.length !== 2) {
    notes.push(`Expected 2 sentences, detected ${sentences.length}.`);
  }

  // 2. Check numeric values (AQI scores, temperatures, dates, percentages)
  const summaryNumbers = extractNumbers(trimmedSummary);
  const sourceNumbers = new Set(extractNumbers(sourceCorpus));
  const unsupportedNumbers = summaryNumbers.filter((num) => !sourceNumbers.has(num));
  if (unsupportedNumbers.length > 0) {
    notes.push(`Unverified number(s) not found in original article: ${unsupportedNumbers.join(', ')}.`);
  }

  // 3. Check mid-sentence capitalized entities / names
  const capitalizedTerms = extractMidSentenceCapitalizedTerms(trimmedSummary);
  const unsupportedEntities = capitalizedTerms.filter((term) => !sourceLower.includes(term.toLowerCase()));
  if (unsupportedEntities.length > 0) {
    notes.push(`Unverified proper noun(s): ${unsupportedEntities.slice(0, 4).join(', ')}.`);
  }

  // 4. Lexical content-word overlap check
  const sourceWords = new Set(
    sourceLower
      .split(/[^a-z0-9]+/)
      .map(normalizeToken)
      .filter((w) => w.length >= 4 && !STOP_WORDS.has(w))
  );

  const summaryWords = trimmedSummary
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map(normalizeToken)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));

  if (summaryWords.length >= 6 && sourceWords.size >= 4) {
    let matchedCount = 0;
    for (const word of summaryWords) {
      if (sourceWords.has(word)) {
        matchedCount++;
      } else {
        // Allow simple prefix match for inflections (e.g., "pollute"/"pollution", "drop"/"drops")
        const prefix = word.slice(0, 5);
        if (prefix.length >= 4 && [...sourceWords].some((sw) => sw.startsWith(prefix))) {
          matchedCount++;
        }
      }
    }
    const overlapRatio = matchedCount / summaryWords.length;
    if (overlapRatio < 0.32) {
      notes.push(`Low overlap with original article wording (${Math.round(overlapRatio * 100)}%).`);
    }
  }

  // 5. Note when RSS feed only supplied a headline-length description (flag extra caution)
  const descClean = (article.description || '').trim();
  const titleClean = (article.title || '').trim();
  const isHeadlineOnly =
    descClean.length < 40 ||
    descClean.toLowerCase().replace(/[^a-z0-9]+/g, '') ===
      titleClean.toLowerCase().replace(/[^a-z0-9]+/g, '');
  if (isHeadlineOnly && unsupportedNumbers.length > 0) {
    notes.push('Source RSS item contained limited text beyond the headline.');
  }

  const needsVerification = notes.length > 0;
  return {
    verificationStatus: needsVerification ? 'needs_review' : 'supported',
    needsVerification,
    verificationNotes: notes,
  };
}
