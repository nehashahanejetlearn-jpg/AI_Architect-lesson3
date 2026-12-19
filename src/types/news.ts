export interface LiveDataSource {
  id: string;
  name: string;
  category: string;
  websiteUrl: string;
  endpointUrl: string;
  description: string;
}

export interface NewsBotConfig {
  newsBotEnabled: boolean;
  rssFeedUrl: string;
  feedName: string;
  feedWebsiteUrl: string;
  maxArticles: number;
  dataFilePath: string;
  liveDataSources: LiveDataSource[];
}

export type SummaryVerificationStatus = 'supported' | 'needs_review' | 'not_checked';

export interface NewsArticle {
  id?: string;
  title: string;
  link: string;
  pubDate: string;
  source?: string;
  description: string;
  summary?: string;
  summarySource?: 'gemini' | 'original';
  verificationStatus?: SummaryVerificationStatus;
  needsVerification?: boolean;
  verificationNotes?: string[];
  summarizedAtIso?: string;
}

export interface NewsArticlesPayload {
  feedUrl: string;
  feedName: string;
  feedWebsiteUrl: string;
  fetchedAtIso: string;
  articleCount: number;
  sourceMode: 'live-rss' | 'static-json';
  articles: NewsArticle[];
}

export interface RssFetchLogEntry {
  id: string;
  timestampIso: string;
  level: 'info' | 'success' | 'warning' | 'error';
  message: string;
}
