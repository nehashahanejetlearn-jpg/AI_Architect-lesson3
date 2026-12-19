import { useEffect, useState } from 'react';
import { fetchRssArticles } from '../services/newsService.ts';
import type { NewsArticle, NewsArticlesPayload } from '../types/news.ts';
import { validateHttpUrl } from '../utils/rssParser.ts';

function formatShortDate(raw: string): string {
  if (!raw) return '';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString('en-US', {
    month: 'numeric',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

function formatBotTimestamp(raw: string): string {
  if (!raw) return '';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleString('en-US', {
    month: 'numeric',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

function resolveArticleSource(article: NewsArticle, safeArticleUrl?: string): string {
  if (article.source && article.source.trim().length > 0) {
    return article.source.trim();
  }
  if (safeArticleUrl) {
    try {
      return new URL(safeArticleUrl).hostname.replace(/^www\./i, '');
    } catch {
      return '';
    }
  }
  return '';
}

export function NewsBotSection() {
  const [payload, setPayload] = useState<NewsArticlesPayload | null>(null);
  const [isDisabled, setIsDisabled] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [hasError, setHasError] = useState<boolean>(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadNews() {
      setIsLoading(true);
      setHasError(false);
      try {
        const result = await fetchRssArticles(controller.signal);
        if (controller.signal.aborted) return;
        setIsDisabled(Boolean(result.disabled));
        setPayload(result.payload);
      } catch {
        if (!controller.signal.aborted) {
          setHasError(true);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    void loadNews();
    return () => controller.abort();
  }, []);

  return (
    <section id="news" aria-labelledby="news-heading" className="scroll-mt-24">
      <div className="mb-7">
        <h1
          id="news-heading"
          className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white"
        >
          Air Quality News
        </h1>
        {payload?.fetchedAtIso && !isDisabled && (
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            Updated by my news bot: {formatBotTimestamp(payload.fetchedAtIso)}
          </p>
        )}
      </div>

      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5" aria-busy="true" aria-label="Loading news">
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <div
              key={idx}
              className="h-44 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700/50 p-6 animate-pulse"
            >
              <div className="h-4 w-5/6 bg-slate-200 dark:bg-slate-700 rounded" />
              <div className="mt-2 h-4 w-2/3 bg-slate-200 dark:bg-slate-700 rounded" />
              <div className="mt-4 h-3 w-28 bg-slate-200 dark:bg-slate-700 rounded" />
              <div className="mt-4 h-3 w-full bg-slate-200 dark:bg-slate-700 rounded" />
              <div className="mt-2 h-3 w-4/5 bg-slate-200 dark:bg-slate-700 rounded" />
            </div>
          ))}
        </div>
      )}

      {!isLoading && (hasError || isDisabled || !payload || payload.articles.length === 0) && (
        <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-700/50 bg-white dark:bg-[#1E293B] text-center">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {isDisabled
              ? 'News updates are currently paused.'
              : 'No news stories are available right now.'}
          </p>
        </div>
      )}

      {!isLoading && !hasError && !isDisabled && payload && payload.articles.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {payload.articles.map((article, index) => {
            const safeArticleUrl = validateHttpUrl(article.link)?.toString();
            const shortDate = formatShortDate(article.pubDate);
            const sourceLabel = resolveArticleSource(article, safeArticleUrl);
            const isGeminiSummary =
              article.summarySource === 'gemini' && Boolean(article.summary && article.summary.trim());
            const bodyText = isGeminiSummary ? article.summary!.trim() : article.description;

            return (
              <article
                key={article.id || `${index}-${article.link}`}
                className="bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700/50 hover:border-sky-400/60 dark:hover:border-sky-400/50 rounded-xl p-6 flex flex-col transition-colors duration-150 shadow-sm dark:shadow-lg dark:shadow-slate-950/25"
              >
                <h2 className="text-[17px] font-bold leading-snug text-sky-700 dark:text-sky-400">
                  {safeArticleUrl ? (
                    <a
                      href={safeArticleUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-sky-600 dark:hover:text-sky-300 hover:underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-sky-400 rounded"
                    >
                      {article.title}
                    </a>
                  ) : (
                    article.title
                  )}
                </h2>

                {(shortDate || sourceLabel) && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {shortDate && <time className="tabular-nums">{shortDate}</time>}
                    {shortDate && sourceLabel && <span aria-hidden="true">·</span>}
                    {sourceLabel && <span>{sourceLabel}</span>}
                  </div>
                )}

                {isGeminiSummary && (
                  <p className="mt-3 text-[11px] font-semibold tracking-wide text-sky-700 dark:text-sky-400/90">
                    Gemini AI Summary
                  </p>
                )}

                <p className={`${isGeminiSummary ? 'mt-1.5' : 'mt-3'} text-sm leading-relaxed text-slate-700 dark:text-slate-200/90`}>
                  {bodyText}
                </p>

                {isGeminiSummary && article.needsVerification && (
                  <p className="mt-3 text-xs text-amber-700 dark:text-amber-400">
                    Please verify this AI-generated summary
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
