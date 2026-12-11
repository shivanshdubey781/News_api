// Set mock mode BEFORE any imports so the module constant picks it up
process.env.EXPO_PUBLIC_USE_MOCKS = 'true';

// Mock SecureStore so auth doesn't fail
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

// Now import — EXPO_PUBLIC_USE_MOCKS is already 'true'
import { fetchNews, fetchArticle } from '../api/client';

describe('API client (mock mode)', () => {
  it('fetchNews returns articles for "for-you" tab', async () => {
    const articles = await fetchNews('for-you', 0);
    expect(articles).toBeInstanceOf(Array);
    expect(articles.length).toBeGreaterThan(0);
    expect(articles[0]).toHaveProperty('id');
    expect(articles[0]).toHaveProperty('headline');
    expect(articles[0]).toHaveProperty('outlet');
  });

  it('fetchNews paginates correctly — page 0 and page 1 differ', async () => {
    const page0 = await fetchNews('for-you', 0, 5);
    const page1 = await fetchNews('for-you', 1, 5);
    expect(page0.length).toBeGreaterThan(0);
    // page1 may be empty if not enough articles, but if it exists, it differs
    if (page1.length > 0) {
      expect(page0[0].id).not.toBe(page1[0].id);
    }
  });

  it('fetchNews filters by tab', async () => {
    const indiaArticles = await fetchNews('india', 0);
    // All india-tab articles should include "india" in their tab array
    indiaArticles.forEach((a) => {
      expect(a.tab).toContain('india');
    });
  });

  it('fetchArticle returns the correct article by id', async () => {
    const article = await fetchArticle('art-1');
    expect(article.id).toBe('art-1');
    expect(article.headline).toBeTruthy();
  });

  it('fetchArticle throws for unknown id', async () => {
    await expect(fetchArticle('nonexistent-id')).rejects.toThrow('Article not found');
  });

  it('fetchNews page 3 returns empty array when no more articles (limit 10, only 24 total)', async () => {
    const page3 = await fetchNews('for-you', 3);
    // 24 articles / 10 per page = pages 0,1,2 have content; page 3 is empty
    expect(page3).toHaveLength(0);
  });
});
