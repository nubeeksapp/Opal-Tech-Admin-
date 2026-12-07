import { supabase, isSupabaseConfigured } from './supabase';
import type { Post } from '../types/database';

export interface SearchTermMetric {
  id: string;
  term: string;
  search_count: number;
  trend_percentage: number; // e.g. +45%
  is_trending: boolean;
  category_name: string;
  last_searched_at: string;
  period: '7d' | '30d' | 'all';
  device_distribution?: {
    samsung: number;
    pixel: number;
    xiaomi: number;
    other: number;
  };
}

const LOCAL_STORAGE_KEY = 'opal_tech_search_analytics_v1';

// Initial realistic Android app search telemetry seed
export const DEFAULT_SEARCH_TERMS: SearchTermMetric[] = [
  {
    id: 'st-1',
    term: 'gemini all scenes prompt',
    search_count: 3840,
    trend_percentage: 124,
    is_trending: true,
    category_name: 'Tech Tips',
    last_searched_at: new Date(Date.now() - 1000 * 60 * 12).toISOString(), // 12 mins ago
    period: '7d',
    device_distribution: { samsung: 45, pixel: 32, xiaomi: 15, other: 8 },
  },
  {
    id: 'st-2',
    term: 'battery drain fix 2026',
    search_count: 2910,
    trend_percentage: 68,
    is_trending: true,
    category_name: 'Utilities & Tools',
    last_searched_at: new Date(Date.now() - 1000 * 60 * 35).toISOString(),
    period: '7d',
    device_distribution: { samsung: 52, pixel: 18, xiaomi: 22, other: 8 },
  },
  {
    id: 'st-3',
    term: 'copy prompt code block',
    search_count: 2450,
    trend_percentage: 85,
    is_trending: true,
    category_name: 'Tech Tips',
    last_searched_at: new Date(Date.now() - 1000 * 60 * 50).toISOString(),
    period: '7d',
    device_distribution: { samsung: 40, pixel: 30, xiaomi: 20, other: 10 },
  },
  {
    id: 'st-4',
    term: 'adblock without root',
    search_count: 2180,
    trend_percentage: 42,
    is_trending: true,
    category_name: 'Security & Privacy',
    last_searched_at: new Date(Date.now() - 1000 * 60 * 85).toISOString(),
    period: '7d',
    device_distribution: { samsung: 38, pixel: 25, xiaomi: 27, other: 10 },
  },
  {
    id: 'st-5',
    term: 'hidden developer options',
    search_count: 1870,
    trend_percentage: 31,
    is_trending: false,
    category_name: 'Productivity',
    last_searched_at: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
    period: '7d',
    device_distribution: { samsung: 42, pixel: 28, xiaomi: 20, other: 10 },
  },
  {
    id: 'st-6',
    term: 'wifi 7 speed booster',
    search_count: 1540,
    trend_percentage: 19,
    is_trending: false,
    category_name: 'Utilities & Tools',
    last_searched_at: new Date(Date.now() - 1000 * 60 * 180).toISOString(),
    period: '7d',
    device_distribution: { samsung: 48, pixel: 22, xiaomi: 20, other: 10 },
  },
  {
    id: 'st-7',
    term: 'camera raw hdr pro',
    search_count: 1320,
    trend_percentage: 27,
    is_trending: false,
    category_name: 'Media & Video',
    last_searched_at: new Date(Date.now() - 1000 * 60 * 240).toISOString(),
    period: '7d',
    device_distribution: { samsung: 55, pixel: 30, xiaomi: 10, other: 5 },
  },
  {
    id: 'st-8',
    term: 'crypto wallet backup offline',
    search_count: 1190,
    trend_percentage: 14,
    is_trending: false,
    category_name: 'Finance & Crypto',
    last_searched_at: new Date(Date.now() - 1000 * 60 * 310).toISOString(),
    period: '7d',
    device_distribution: { samsung: 35, pixel: 40, xiaomi: 15, other: 10 },
  },
  {
    id: 'st-9',
    term: 'liquid glass clock widget',
    search_count: 980,
    trend_percentage: 54,
    is_trending: true,
    category_name: 'Customization',
    last_searched_at: new Date(Date.now() - 1000 * 60 * 420).toISOString(),
    period: '7d',
    device_distribution: { samsung: 40, pixel: 20, xiaomi: 30, other: 10 },
  },
  {
    id: 'st-10',
    term: 'audio bass equalizer dolby',
    search_count: 850,
    trend_percentage: 9,
    is_trending: false,
    category_name: 'Media & Video',
    last_searched_at: new Date(Date.now() - 1000 * 60 * 560).toISOString(),
    period: '7d',
    device_distribution: { samsung: 50, pixel: 20, xiaomi: 20, other: 10 },
  },
];

/**
 * Retrieves search terms from Supabase (if table exists) or local storage fallback.
 */
export async function getTopSearchTerms(): Promise<SearchTermMetric[]> {
  // 1. Try Supabase query first if configured
  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from('search_queries' as any)
        .select('*')
        .order('search_count', { ascending: false })
        .limit(20);

      if (!error && Array.isArray(data) && data.length > 0) {
        return data.map((item: any) => ({
          id: item.id || `st-${Math.random()}`,
          term: item.term || item.query || 'Unknown',
          search_count: Number(item.search_count || item.count || 1),
          trend_percentage: Number(item.trend_percentage || 25),
          is_trending: Boolean(item.is_trending ?? (item.search_count > 1500)),
          category_name: item.category_name || item.category || 'General',
          last_searched_at: item.last_searched_at || item.created_at || new Date().toISOString(),
          period: item.period || '7d',
        }));
      }
    } catch {
      // Table doesn't exist yet in Supabase, fall back seamlessly
    }
  }

  // 2. LocalStorage fallback
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Ignore JSON error
  }

  // 3. Seed defaults
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(DEFAULT_SEARCH_TERMS));
  } catch {
    // Ignore
  }

  return DEFAULT_SEARCH_TERMS;
}

/**
 * Record a search query (callable by Android app or test simulation)
 */
export async function recordSearchQuery(
  term: string,
  categoryName: string = 'General'
): Promise<SearchTermMetric[]> {
  const cleanTerm = term.trim().toLowerCase();
  if (!cleanTerm) return await getTopSearchTerms();

  const currentList = await getTopSearchTerms();
  const existingIndex = currentList.findIndex((item) => item.term.toLowerCase() === cleanTerm);

  let updatedList: SearchTermMetric[];

  if (existingIndex >= 0) {
    updatedList = [...currentList];
    const existing = updatedList[existingIndex];
    const newCount = existing.search_count + 1;
    updatedList[existingIndex] = {
      ...existing,
      search_count: newCount,
      trend_percentage: Math.min(250, existing.trend_percentage + 4),
      is_trending: newCount > 1000 || existing.trend_percentage > 30,
      last_searched_at: new Date().toISOString(),
    };
  } else {
    const newEntry: SearchTermMetric = {
      id: `st-${Date.now()}`,
      term: cleanTerm,
      search_count: 1,
      trend_percentage: 100,
      is_trending: true,
      category_name: categoryName,
      last_searched_at: new Date().toISOString(),
      period: '7d',
    };
    updatedList = [newEntry, ...currentList];
  }

  // Re-sort by search_count
  updatedList.sort((a, b) => b.search_count - a.search_count);

  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updatedList));
  } catch {
    // Ignore
  }

  // Optionally try upserting to Supabase
  if (isSupabaseConfigured) {
    try {
      await (supabase.from('search_queries' as any) as any).upsert(
        {
          term: cleanTerm,
          search_count: existingIndex >= 0 ? currentList[existingIndex].search_count + 1 : 1,
          category_name: categoryName,
          last_searched_at: new Date().toISOString(),
        },
        { onConflict: 'term' }
      );
    } catch {
      // Ignore if table not created
    }
  }

  return updatedList;
}

/**
 * Resets search analytics to factory defaults
 */
export function resetSearchTerms(): SearchTermMetric[] {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(DEFAULT_SEARCH_TERMS));
  } catch {
    // Ignore
  }
  return DEFAULT_SEARCH_TERMS;
}

/**
 * Helper to calculate how many existing articles in the database match a search term
 */
export function countMatchingArticles(term: string, posts: Post[]): number {
  if (!term || !posts || posts.length === 0) return 0;
  const keywords = term.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  if (keywords.length === 0) return 0;

  return posts.filter((post) => {
    const title = (post.title || '').toLowerCase();
    const summary = (post.summary || '').toLowerCase();
    const content = (post.content || '').toLowerCase();

    // Check if any significant keyword appears in the title or summary/content
    return keywords.some((kw) => title.includes(kw) || summary.includes(kw) || content.includes(kw));
  }).length;
}
