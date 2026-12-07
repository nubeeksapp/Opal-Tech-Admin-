import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import type { Post, Category } from '../types/database';
import {
  fetchPosts,
  fetchCategories,
  deletePost as deletePostApi,
  createPost,
  updatePost,
  fetchPostById,
  subscribeToPosts,
  subscribeToCategories,
  createCategory,
  isSupabaseConfigured,
  formatSupabaseError,
  syncAllDefaultCategories,
  normalizeCategoryId,
} from '../lib/supabase';

import { useAuth } from './AuthContext';

// All pre-added categories for the Opal Tech Android application matching Browse Topics & Supabase
export const PRE_ADDED_CATEGORIES: Category[] = [
  { id: 'opal_tech', name: 'Opal Tech', order: 1, icon_emoji: '💎' },
  { id: 'tech_tips', name: 'Tech Tips', order: 2, icon_emoji: '📱' },
  { id: 'online_jobs', name: 'Online Jobs', order: 3, icon_emoji: '💼' },
  { id: 'app_review', name: 'App Review', order: 4, icon_emoji: '⭐' },
];

export const PRIMARY_CATEGORY_ORDER = ['Opal Tech', 'Tech Tips', 'Online Jobs', 'App Review'];

export function sortCategoriesWithPrimary(cats: Category[]): Category[] {
  return [...cats].sort((a, b) => {
    const idxA = PRIMARY_CATEGORY_ORDER.findIndex(
      (p) => p.toLowerCase() === a.name.trim().toLowerCase()
    );
    const idxB = PRIMARY_CATEGORY_ORDER.findIndex(
      (p) => p.toLowerCase() === b.name.trim().toLowerCase()
    );
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.name.localeCompare(b.name);
  });
}

// Placeholder articles removed per instructions
export const PRE_ADDED_ARTICLES: Post[] = [];

interface PostsContextType {
  posts: Post[];
  categories: Category[];
  categoriesMap: Record<string, string>;
  isLoading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  addCategory: (name: string) => Promise<{ success: boolean; data?: Category; error?: string }>;
  deleteApp: (id: string) => Promise<{ success: boolean; error?: string }>;
  addApp: (newPost: Post) => Promise<{ success: boolean; data?: Post; error?: string }>;
  editApp: (id: string, updates: Partial<Post>) => Promise<{ success: boolean; data?: Post; error?: string }>;
  getPostById: (id: string) => Promise<{ data: Post | null; error: string | null }>;
  stats: {
    totalApps: number;
    totalViews: number;
    featuredCount: number;
  };
}

const PostsContext = createContext<PostsContextType | undefined>(undefined);

export const PostsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAdmin } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const getSavedArticles = (): Post[] => {
    try {
      const saved = localStorage.getItem('opal_tech_articles');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          // Filter out any legacy placeholder articles (post-101 .. post-106, sample-)
          const filtered = parsed.filter(
            (p: Post) =>
              !p.id?.startsWith('post-10') &&
              !p.id?.startsWith('sample-') &&
              p.title !== 'Opal Shield VPN & Privacy Guard' &&
              p.title !== 'Pulse Battery & Thermal Optimizer' &&
              p.title !== 'Apex Launcher Ultra Edition' &&
              p.title !== 'Vortex File Commander' &&
              p.title !== 'Lumina HDR Camera Pro' &&
              p.title !== 'Cipher Vault Cryptographic Ledger'
          );
          if (filtered.length !== parsed.length) {
            localStorage.setItem('opal_tech_articles', JSON.stringify(filtered));
          }
          return filtered;
        }
      }
    } catch {
      // ignore
    }
    return [];
  };

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    const fallbackArticles = getSavedArticles();

    if (!isSupabaseConfigured) {
      setCategories(PRE_ADDED_CATEGORIES);
      setPosts(fallbackArticles);
      setIsLoading(false);
      return;
    }

    try {
      const [catsRes, postsRes] = await Promise.all([
        fetchCategories(),
        fetchPosts(),
      ]);

      if (catsRes.error || !catsRes.data || catsRes.data.length === 0) {
        setCategories(PRE_ADDED_CATEGORIES);
      } else {
        // Enforce strictly the four canonical Opal Tech Android app categories, deduplicated
        const unique = new Map<string, Category>();
        PRE_ADDED_CATEGORIES.forEach((c) => unique.set(c.id, c));
        catsRes.data.forEach((c) => {
          const norm = normalizeCategoryId(c.id || c.name);
          if (unique.has(norm)) {
            unique.set(norm, { ...unique.get(norm), ...c, id: norm });
          }
        });

        const canonicalOrder = ['opal_tech', 'tech_tips', 'online_jobs', 'app_review'];
        const finalCats = Array.from(unique.values()).sort(
          (a, b) => canonicalOrder.indexOf(a.id) - canonicalOrder.indexOf(b.id)
        );
        setCategories(finalCats);
      }

      if (postsRes.error) {
        console.warn('Supabase fetch error, using stored articles:', postsRes.error);
        setError(formatSupabaseError(postsRes.error));
        setPosts(fallbackArticles);
      } else if (postsRes.data && postsRes.data.length > 0) {
        // Filter out any legacy placeholder articles
        const realPosts = postsRes.data.filter(
          (p: Post) =>
            !p.id?.startsWith('post-10') &&
            !p.id?.startsWith('sample-') &&
            p.title !== 'Opal Shield VPN & Privacy Guard' &&
            p.title !== 'Pulse Battery & Thermal Optimizer' &&
            p.title !== 'Apex Launcher Ultra Edition' &&
            p.title !== 'Vortex File Commander' &&
            p.title !== 'Lumina HDR Camera Pro' &&
            p.title !== 'Cipher Vault Cryptographic Ledger'
        );
        setPosts(realPosts);
      } else {
        setPosts(fallbackArticles);
      }
    } catch (err: any) {
      setError(formatSupabaseError(err));
      setPosts(fallbackArticles);
    } finally {
      setIsLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadData();

    // Setup Supabase Realtime subscription
    const channel = subscribeToPosts(
      (newPost) => {
        setPosts((prev) => {
          const filtered = prev.filter((p) => p.id !== newPost.id);
          const updated = [newPost, ...filtered];
          return updated.sort((a, b) => {
            const dateA = a.publish_date ? new Date(a.publish_date).getTime() : 0;
            const dateB = b.publish_date ? new Date(b.publish_date).getTime() : 0;
            return dateB - dateA;
          });
        });
      },
      (updatedPost) => {
        setPosts((prev) =>
          prev.map((p) => (p.id === updatedPost.id ? updatedPost : p))
        );
      },
      (deletedId) => {
        setPosts((prev) => prev.filter((p) => p.id !== deletedId));
      }
    );

    // Setup Supabase Realtime subscription for categories (synced with Android app)
    const catChannel = subscribeToCategories(
      (newCat) => {
        const norm = normalizeCategoryId(newCat.id || newCat.name);
        if (norm === 'opal_tech' || norm === 'tech_tips' || norm === 'online_jobs' || norm === 'app_review') {
          setCategories((prev) => {
            const updated = prev.map((c) => (c.id === norm ? { ...c, ...newCat, id: norm } : c));
            return sortCategoriesWithPrimary(updated);
          });
        }
      },
      (updatedCat) => {
        const norm = normalizeCategoryId(updatedCat.id || updatedCat.name);
        if (norm === 'opal_tech' || norm === 'tech_tips' || norm === 'online_jobs' || norm === 'app_review') {
          setCategories((prev) =>
            sortCategoriesWithPrimary(
              prev.map((c) => (c.id === norm ? { ...c, ...updatedCat, id: norm } : c))
            )
          );
        }
      },
      (_deletedId) => {
        // Opal Tech core categories are permanently preserved
      }
    );

    return () => {
      if (channel) {
        channel.unsubscribe();
      }
      if (catChannel) {
        catChannel.unsubscribe();
      }
    };
  }, [loadData]);

  // Categories Map for fast lookup (id -> name)
  const categoriesMap = useMemo(() => {
    const map: Record<string, string> = {
      'opal_tech': 'Opal Tech',
      'cat-opaltech': 'Opal Tech',
      'tech_tips': 'Tech Tips',
      'cat-techtips': 'Tech Tips',
      'online_jobs': 'Online Jobs',
      'cat-onlinejobs': 'Online Jobs',
      'app_review': 'App Review',
      'cat-appreview': 'App Review',
    };
    categories.forEach((cat) => {
      map[cat.id] = cat.name;
    });
    return map;
  }, [categories]);

  // Calculated Stats
  const stats = useMemo(() => {
    const totalApps = posts.length;
    const totalViews = posts.reduce((sum, p) => sum + (Number(p.view_count ?? p.views_count) || 0), 0);
    const featuredCount = posts.filter((p) => Boolean(p.is_featured)).length;
    return {
      totalApps,
      totalViews,
      featuredCount,
    };
  }, [posts]);

  // Delete App handler
  const deleteApp = useCallback(
    async (id: string): Promise<{ success: boolean; error?: string }> => {
      if (!isAdmin) {
        return {
          success: false,
          error: 'Permission denied: Only admin (nbekele79@gmail.com) is allowed to remove apps.',
        };
      }

      if (isSupabaseConfigured) {
        const res = await deletePostApi(id);
        if (!res.success) {
          return { success: false, error: formatSupabaseError(res.error) };
        }
      }

      setPosts((prev) => {
        const updated = prev.filter((p) => p.id !== id);
        try {
          localStorage.setItem('opal_tech_articles', JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
      return { success: true };
    },
    [isAdmin]
  );

  // Add App handler
  const addApp = useCallback(
    async (newPost: Post): Promise<{ success: boolean; data?: Post; error?: string }> => {
      if (!isAdmin) {
        return {
          success: false,
          error: 'Permission denied: Only admin (nbekele79@gmail.com) is allowed to upload apps.',
        };
      }

      if (isSupabaseConfigured) {
        const { data, error } = await createPost(newPost);
        if (error) {
          return { success: false, error: formatSupabaseError(error) };
        }
        if (data) {
          setPosts((prev) => [data, ...prev.filter((p) => p.id !== data.id)]);
          return { success: true, data };
        }
      }

      setPosts((prev) => {
        const updated = [newPost, ...prev.filter((p) => p.id !== newPost.id)];
        try {
          localStorage.setItem('opal_tech_articles', JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
      return { success: true, data: newPost };
    },
    [isAdmin]
  );

  // Edit App handler - guarantees all pre-added articles can be edited
  const editApp = useCallback(
    async (
      id: string,
      updates: Partial<Post>
    ): Promise<{ success: boolean; data?: Post; error?: string }> => {
      if (!isAdmin) {
        return {
          success: false,
          error: 'Permission denied: Only admin (nbekele79@gmail.com) is allowed to edit apps.',
        };
      }

      if (isSupabaseConfigured) {
        const { data, error } = await updatePost(id, updates);
        if (error) {
          console.warn('Supabase update returned notice, keeping local update:', error);
        }
        if (data) {
          setPosts((prev) => prev.map((p) => (p.id === id ? data : p)));
          return { success: true, data };
        }
      }

      setPosts((prev) => {
        const updated = prev.map((p) => (p.id === id ? { ...p, ...updates } : p));
        try {
          localStorage.setItem('opal_tech_articles', JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
      return { success: true };
    },
    [isAdmin]
  );

  // Get post by ID - ensures pre-added articles are always accessible for editing
  const getPostById = useCallback(
    async (id: string): Promise<{ data: Post | null; error: string | null }> => {
      // 1. Check in loaded posts
      const localFound = posts.find((p) => p.id === id);
      if (localFound) {
        return { data: localFound, error: null };
      }

      // 2. Check in saved articles storage
      const savedArticles = getSavedArticles();
      const savedFound = savedArticles.find((p) => p.id === id);
      if (savedFound) {
        return { data: savedFound, error: null };
      }

      // 3. Query Supabase
      if (isSupabaseConfigured) {
        const res = await fetchPostById(id);
        if (res.error) {
          return { data: null, error: formatSupabaseError(res.error) };
        }
        return res;
      }

      return { data: null, error: 'App entry not found' };
    },
    [posts]
  );

  // Add Category handler (synced to Supabase and Android app)
  const addCategory = useCallback(
    async (name: string): Promise<{ success: boolean; data?: Category; error?: string }> => {
      const cleanName = name.trim();
      if (!cleanName) {
        return { success: false, error: 'Category name cannot be empty.' };
      }

      const res = await createCategory(cleanName);
      if (res.error) {
        return { success: false, error: formatSupabaseError(res.error) };
      }

      if (res.data) {
        setCategories((prev) => {
          if (prev.some((c) => c.id === res.data!.id)) return prev;
          return sortCategoriesWithPrimary([...prev, res.data!]);
        });
        return { success: true, data: res.data };
      }

      return { success: false, error: 'Failed to create category.' };
    },
    []
  );

  return (
    <PostsContext.Provider
      value={{
        posts,
        categories,
        categoriesMap,
        isLoading,
        error,
        refetch: loadData,
        addCategory,
        deleteApp,
        addApp,
        editApp,
        getPostById,
        stats,
      }}
    >
      {children}
    </PostsContext.Provider>
  );
};

export function usePosts(): PostsContextType {
  const context = useContext(PostsContext);
  if (!context) {
    throw new Error('usePosts must be used within a PostsProvider');
  }
  return context;
}
