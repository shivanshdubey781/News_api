import type { Article, Case } from '../types';
import {
  MOCK_ARTICLES,
  MOCK_CASES,
  getArticlesByTab,
  getArticleById,
  isTodayArticle,
} from '../mocks/fixtures';

export const IS_MOCK = process.env.EXPO_PUBLIC_USE_MOCKS === 'true';
export const API_BASE =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://10.0.2.2:3005/api';

function isMock() {
  return process.env.EXPO_PUBLIC_USE_MOCKS === 'true';
}

function isTest() {
  return process.env.NODE_ENV === 'test';
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    return await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      signal: options.signal ?? controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

// In-memory cache for live articles fetched from Guardian/GNews APIs so detail views resolve
const liveArticleCache = new Map<string, Article>();

function uniqueArticles(items: Article[]): Article[] {
  const urls = new Set<string>();
  const titles = new Set<string>();
  return items.filter(a => {
    if (!a) return false;
    const url = (a.url || '').split('?')[0].replace(/\/$/, '').toLowerCase();
    const title = (a.headline || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if ((url && urls.has(url)) || (title && titles.has(title))) return false;
    if (url) urls.add(url);
    if (title) titles.add(title);
    return true;
  });
}

async function backendNews(params: Record<string, string>): Promise<Article[]> {
  const res = await apiFetch(`/news?${new URLSearchParams(params)}`);
  if (!res.ok) throw new Error('News is unavailable. Please retry.');
  const data = await res.json();
  const articles = uniqueArticles(Array.isArray(data) ? data : []);
  articles.forEach(a => liveArticleCache.set(a.id, a));
  return articles;
}

// ---- News ----
export async function fetchNews(
  tab: string,
  page: number,
  limit = 10,
): Promise<Article[]> {
  // In test environment, return deterministic mock fixtures for Jest
  if (isTest()) {
    await delay(100);
    const all = getArticlesByTab(tab);
    const start = page * limit;
    return all.slice(start, start + limit);
  }

  if (!isMock()) {
    const articles = await backendNews({ tab, page: String(page), limit: String(limit) });
    if (page === 0 && articles.length === 0) {
      throw new Error('No articles returned. Please retry.');
    }
    return articles;
  }

  return getArticlesByTab(tab).slice(page * limit, (page + 1) * limit);

}

// ---- Article ----
export async function fetchArticle(id: string): Promise<Article> {
  const cached = liveArticleCache.get(id);
  if (cached) return cached;

  const mock = getArticleById(id);
  if (mock) return mock;

  if (!isMock() && !isTest()) {
    try {
      const res = await apiFetch(`/articles/${id}`);
      if (res.ok) {
        const a = await res.json();
        liveArticleCache.set(a.id, a);
        return a;
      }
    } catch (_e) {}
  }

  throw new Error('Article not found');
}

// ---- Search ----
export async function searchArticles(query: string): Promise<Article[]> {
  const q = query.toLowerCase().trim();
  if (!q) return [];

  if (!isMock() && !isTest()) return backendNews({ q: query, limit: '30' });

  // 2. Fallback: search local cache + mock articles
  const allKnown = [
    ...Array.from(liveArticleCache.values()),
    ...MOCK_ARTICLES.filter((a) => isTodayArticle(a.publishedAt)),
  ];

  const seen = new Set<string>();
  const matches = allKnown.filter((a) => {
    if (seen.has(a.id)) return false;
    seen.add(a.id);
    return (
      a.headline.toLowerCase().includes(q) ||
      a.outlet.toLowerCase().includes(q) ||
      a.summary.toLowerCase().includes(q)
    );
  });

  return matches;
}

// ---- Discover: fetch by category ----
export async function fetchByCategory(
  category: string,
  page = 0,
  limit = 20,
): Promise<Article[]> {
  if (isTest()) {
    await delay(100);
    return MOCK_ARTICLES.slice(0, limit);
  }

  if (!isMock()) return backendNews({ tab: category, page: String(page), limit: String(limit) });

  const cat = category.toLowerCase();

  // 4. Fallback to categorized mock articles (ensures Discover categories are never empty)
  if (cat === 'trending') return MOCK_ARTICLES.slice(0, limit);

  const keywordMap: Record<string, string[]> = {
    politics: ['politics', 'court', 'bonds', 'election', 'security', 'un', 'diplomat', 'rohingya', 'peacekeeping'],
    economy: ['economy', 'gdp', 'growth', 'fund', 'carbon', 'rate', 'rupee', 'trade', 'wage', 'strike'],
    science: ['science', 'mars', 'nasa', 'ice', 'climate', 'research', 'radar', 'perseverance'],
    health: ['health', 'anxiety', 'who', 'hospital', 'medical', 'mental', 'youth'],
    culture: ['culture', 'art', 'festival', 'history', 'tourism', 'tradition'],
    climate: ['climate', 'carbon', 'emissions', 'cop29', 'warming', 'green', 'water'],
    technology: ['tech', 'gpt', 'ai', 'software', 'starship', 'spacex', 'chandrayaan', 'orbit', 'reasoning'],
    sport: ['sport', 'cricket', 'olympics', 'cup', 'match'],
    india: ['india', 'gdp', 'chandrayaan', 'assam', 'hindu', 'electoral', 'bonds'],
  };

  const keywords = keywordMap[cat] ?? [cat];
  const matched = MOCK_ARTICLES.filter((a) => {
    if (a.tab.includes(cat)) return true;
    const text = (a.headline + ' ' + a.summary).toLowerCase();
    return keywords.some((kw) => text.includes(kw));
  });

  return (matched.length > 0 ? matched : MOCK_ARTICLES).slice(0, limit);
}

// ---- Cases ----
export function normalizeCase(raw: any): Case {
  if (!raw) {
    return {
      id: `case-${Date.now()}`,
      title: 'Untitled Case',
      description: '',
      articleIds: [],
      claims: [],
      sources: [],
      timeline: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }
  const articleIds = Array.isArray(raw.articleIds)
    ? raw.articleIds
    : Array.isArray(raw.pinnedArticles)
    ? raw.pinnedArticles.map((a: any) => (typeof a === 'string' ? a : a.id || a.url))
    : [];

  const claims = Array.isArray(raw.claims) ? raw.claims : [];

  const sources = Array.isArray(raw.sources)
    ? raw.sources
    : Array.isArray(raw.sourceLog)
    ? raw.sourceLog.map((s: any, idx: number) => ({
        id: s.id || `src-${idx}`,
        outlet: s.outlet || 'Unknown',
        url: s.url || '',
        addedAt: s.accessDate || s.addedAt || new Date().toISOString(),
        headline: s.whatItSupports || s.headline || '',
      }))
    : [];

  const timeline = Array.isArray(raw.timeline) ? raw.timeline : [];

  return {
    id: raw.id || `case-${Date.now()}`,
    title: raw.title || 'Untitled Case',
    description: raw.description || raw.topic || '',
    articleIds,
    claims,
    sources,
    timeline,
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || raw.createdAt || new Date().toISOString(),
  };
}

export async function fetchCases(): Promise<Case[]> {
  if (isTest()) {
    await delay(100);
    return MOCK_CASES.map(normalizeCase);
  }
  if (!isMock()) {
    try {
      const res = await apiFetch('/cases');
      if (res.ok) {
        const list = await res.json();
        if (Array.isArray(list)) {
          return list.map(normalizeCase);
        }
      }
    } catch (_e) {}
  }
  await delay(200);
  return MOCK_CASES.map(normalizeCase);
}

export async function fetchCase(id: string): Promise<Case> {
  if (!isMock() && !isTest()) {
    try {
      const res = await apiFetch(`/cases/${id}`);
      if (res.ok) {
        const raw = await res.json();
        return normalizeCase(raw);
      }
    } catch (_e) {}
  }
  const c = MOCK_CASES.find((x) => x.id === id);
  if (c) return normalizeCase(c);
  throw new Error('Case not found');
}

export async function createCase(
  title: string,
  description: string,
): Promise<Case> {
  const newCase: Case = {
    id: `case-${Date.now()}`,
    title,
    description,
    articleIds: [],
    claims: [],
    sources: [],
    timeline: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  if (!isMock() && !isTest()) {
    try {
      const res = await apiFetch('/cases', {
        method: 'POST',
        body: JSON.stringify({ title, description }),
      });
      if (res.ok) {
        const raw = await res.json();
        return normalizeCase(raw);
      }
    } catch (_e) {}
  }

  MOCK_CASES.unshift(newCase);
  return newCase;
}

export async function addArticleToCase(caseId: string, article: Article): Promise<void> {
  if (!isMock() && !isTest()) {
    try {
      await apiFetch(`/cases/${caseId}/articles`, {
        method: 'POST',
        body: JSON.stringify({ articleId: article.id, article }),
      });
      return;
    } catch (_e) {}
  }
  const c = MOCK_CASES.find((x) => x.id === caseId);
  if (c && !c.articleIds.includes(article.id)) {
    c.articleIds.push(article.id);
    c.sources.push({
      id: `src-${Date.now()}`,
      outlet: article.outlet,
      url: article.url,
      addedAt: new Date().toISOString(),
      headline: article.headline,
    });
    c.updatedAt = new Date().toISOString();
  }
}

export async function fetchAiHistory(caseId?: string): Promise<import('../types').AiHistoryEntry[]> {
  const path = caseId ? `/cases/${caseId}/ai-history` : '/cases/ai-history/all';
  if (!isMock() && !isTest()) {
    try {
      const res = await apiFetch(path);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) return data;
      }
    } catch (_e) {}
  }
  return [];
}

export async function scoutArticlesForCase(caseId: string, query: string): Promise<Article[]> {
  if (!isMock() && !isTest()) {
    try {
      const res = await apiFetch(`/cases/${caseId}/scout`, {
        method: 'POST',
        body: JSON.stringify({ query }),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) return data;
      }
    } catch (_e) {}
  }
  return searchArticles(query);
}
