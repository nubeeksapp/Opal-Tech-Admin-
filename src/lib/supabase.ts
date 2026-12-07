import { createClient, RealtimeChannel } from '@supabase/supabase-js';
import type { Database, Post, Category } from '../types/database';

export function sanitizeSupabaseUrl(url: string): string {
  let cleaned = (url || '').trim();
  // Strip trailing slashes first
  cleaned = cleaned.replace(/\/+$/, '');
  // If user pasted the REST endpoint (e.g. https://...supabase.co/rest/v1), strip /rest/v1
  cleaned = cleaned.replace(/\/rest\/v1\/?$/i, '');
  // Strip trailing slashes again
  cleaned = cleaned.replace(/\/+$/, '');
  return cleaned;
}

export const DEFAULT_SUPABASE_URL = 'https://fabjwphsotffrmofwksr.supabase.co';
export const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_M-1gqzd47xis9gHTTHXT7A_GkQlPJnt';
export const DEFAULT_STORAGE_BUCKET = 'thumbnails';

// Retrieve active configuration from localStorage (override), Vite env, or production project default
function resolveConfig() {
  const customUrl = typeof window !== 'undefined' ? localStorage.getItem('opal_tech_custom_supabase_url') : null;
  const customKey = typeof window !== 'undefined' ? localStorage.getItem('opal_tech_custom_supabase_key') : null;
  const customBucket = typeof window !== 'undefined' ? localStorage.getItem('opal_tech_custom_storage_bucket') : null;

  const envUrl = (import.meta.env?.VITE_SUPABASE_URL || '').trim();
  const envKey = (import.meta.env?.VITE_SUPABASE_ANON_KEY || import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();
  const envBucket = (import.meta.env?.VITE_STORAGE_BUCKET || '').trim();

  // Prefer custom localStorage > valid .env > default production Supabase credentials
  const rawUrl = customUrl || (envUrl && !envUrl.includes('your-project') ? envUrl : DEFAULT_SUPABASE_URL);
  const rawKey = customKey || (envKey && !envKey.includes('your-anon') ? envKey : DEFAULT_SUPABASE_ANON_KEY);
  const rawBucket = customBucket || envBucket || DEFAULT_STORAGE_BUCKET;

  const url = sanitizeSupabaseUrl(rawUrl);
  const isConfigured = Boolean(
    url &&
    !url.includes('placeholder') &&
    rawKey &&
    rawKey.length > 10
  );

  return {
    url,
    anonKey: rawKey,
    storageBucket: rawBucket,
    isConfigured,
    source: (customUrl && customKey) ? ('custom' as const) : (envUrl && envKey ? ('env' as const) : ('default' as const)),
  };
}

const activeConfig = resolveConfig();

export const SUPABASE_URL = activeConfig.url;
export const SUPABASE_ANON_KEY = activeConfig.anonKey;
export const STORAGE_BUCKET = activeConfig.storageBucket;
export const isSupabaseConfigured = activeConfig.isConfigured;

export function getSupabaseConfig() {
  return resolveConfig();
}

export function saveCustomSupabaseConfig(url: string, key: string, bucket: string = 'thumbnails') {
  if (typeof window !== 'undefined') {
    localStorage.setItem('opal_tech_custom_supabase_url', sanitizeSupabaseUrl(url));
    localStorage.setItem('opal_tech_custom_supabase_key', key.trim());
    localStorage.setItem('opal_tech_custom_storage_bucket', bucket.trim() || 'thumbnails');
    window.location.reload();
  }
}

export function clearCustomSupabaseConfig() {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('opal_tech_custom_supabase_url');
    localStorage.removeItem('opal_tech_custom_supabase_key');
    localStorage.removeItem('opal_tech_custom_storage_bucket');
    window.location.reload();
  }
}

// Fallback to prevent crash on module initialization if env vars are unset
const fallbackUrl = 'https://placeholder.supabase.co';
const fallbackKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.dummy';

export const supabase = createClient<Database>(
  isSupabaseConfigured ? SUPABASE_URL : (SUPABASE_URL || fallbackUrl),
  isSupabaseConfigured ? SUPABASE_ANON_KEY : (SUPABASE_ANON_KEY || fallbackKey),
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
    realtime: {
      params: {
        eventsPerSecond: 10,
      },
    },
  }
);

/**
 * Diagnostic tool to verify live connection to Database and Storage
 */
export async function testSupabaseConnection(
  targetUrl?: string,
  targetKey?: string,
  targetBucket?: string
): Promise<{
  success: boolean;
  dbOk: boolean;
  dbMessage: string;
  storageOk: boolean;
  storageMessage: string;
  count?: number;
}> {
  const urlToTest = sanitizeSupabaseUrl(targetUrl || SUPABASE_URL);
  const keyToTest = (targetKey || SUPABASE_ANON_KEY || '').trim();
  const bucketToTest = (targetBucket || STORAGE_BUCKET || 'thumbnails').trim();

  if (!urlToTest || !keyToTest) {
    return {
      success: false,
      dbOk: false,
      dbMessage: 'URL or Public Anon Key is missing.',
      storageOk: false,
      storageMessage: 'Cannot test storage without valid credentials.',
    };
  }

  try {
    const testClient = createClient<Database>(urlToTest, keyToTest, {
      auth: { persistSession: false },
    });

    // 1. Test Database (public.posts)
    let dbOk = false;
    let dbMessage = '';
    let count: number | undefined;

    try {
      const { data, error, count: postCount } = await testClient
        .from('posts')
        .select('id', { count: 'exact' })
        .limit(1);

      if (error) {
        dbMessage = `Database error: ${error.message} (code: ${error.code || 'unknown'})`;
      } else {
        dbOk = true;
        count = postCount ?? data?.length ?? 0;
        dbMessage = `Connected to 'public.posts' table (${count} entries found).`;
      }
    } catch (e: any) {
      dbMessage = `Failed querying posts: ${e?.message || 'Network error'}`;
    }

    // 2. Test Storage (bucket)
    let storageOk = false;
    let storageMessage = '';

    try {
      const { data: bucketFiles, error: storageErr } = await testClient.storage
        .from(bucketToTest)
        .list('', { limit: 1 });

      if (storageErr) {
        storageMessage = `Bucket '${bucketToTest}' warning: ${storageErr.message}. Ensure the bucket exists and has public read access.`;
      } else {
        storageOk = true;
        storageMessage = `Storage bucket '${bucketToTest}' is reachable (${bucketFiles?.length ?? 0} root objects found).`;
      }
    } catch (e: any) {
      storageMessage = `Storage check failed: ${e?.message || 'Network error'}`;
    }

    return {
      success: dbOk,
      dbOk,
      dbMessage,
      storageOk,
      storageMessage,
      count,
    };
  } catch (err: any) {
    return {
      success: false,
      dbOk: false,
      dbMessage: `Client initialization failed: ${err?.message || 'Check URL format'}`,
      storageOk: false,
      storageMessage: 'Storage test skipped due to client error.',
    };
  }
}

/**
 * Data layer utilities for public tables and RPCs
 */
export function formatSupabaseError(error: any): string {
  if (!error) return 'An unexpected error occurred.';
  const msg = typeof error === 'string' ? error : error?.message || error?.details || '';
  const lower = msg.toLowerCase();
  if (
    lower.includes('row-level security') ||
    lower.includes('permission denied') ||
    lower.includes('violates row-level security policy') ||
    error?.code === '42501' ||
    error?.code === 'PGRST301'
  ) {
    return 'Permission denied: Supabase Row-Level Security (RLS) blocked this action. A live Supabase Auth session for nbekele79@gmail.com is required. (If Email logins are disabled in your Supabase project, enable them under Authentication > Providers > Email).';
  }
  if (
    lower.includes('posts_category_id_fkey') ||
    lower.includes('foreign key constraint') ||
    error?.code === '23503'
  ) {
    return 'Database category error: The chosen category was not found in the Supabase categories table. The category has now been automatically synced—please click Save again.';
  }
  return msg || 'An unexpected error occurred.';
}

export const AUTHORIZED_ADMIN_UID = '2d65daf8-cfe9-4c78-9ae4-4c328d865558';
export const AUTHORIZED_ADMIN_UIDS = [
  '2d65daf8-cfe9-4c78-9ae4-4c328d865558',
  '7a33f7d0-5800-4ab4-a2db-83a6a2970f32',
];
export const AUTHORIZED_ADMIN_EMAIL = 'nbekele79@gmail.com';

export async function checkIsAdmin(): Promise<{ isAdmin: boolean; error?: string }> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) {
      const isUidMatch = AUTHORIZED_ADMIN_UIDS.includes(session.user.id);
      const isEmailMatch =
        session.user.email?.toLowerCase() === AUTHORIZED_ADMIN_EMAIL.toLowerCase() ||
        session.user.email === '2d65daf8-cfe9-4c78-9ae4-4c328d865558';
      if (isUidMatch || isEmailMatch) {
        return { isAdmin: true };
      }
      return { isAdmin: false };
    }

    const { data, error } = await supabase.rpc('is_admin');
    if (error) {
      console.warn('is_admin RPC returned error:', error.message);
      return { isAdmin: false, error: formatSupabaseError(error) };
    }
    return { isAdmin: Boolean(data) };
  } catch (err: any) {
    console.error('Error invoking is_admin RPC:', err);
    return { isAdmin: false, error: formatSupabaseError(err) };
  }
}

export async function fetchCategories(): Promise<{ data: Category[] | null; error: string | null }> {
  try {
    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .order('order', { ascending: true, nullsFirst: false });

    if (error) {
      console.warn('Categories query notice:', error.message);
      return { data: PRE_ADDED_CATEGORIES_DATA, error: null };
    }

    const allowedMap = new Map<string, Category>();
    PRE_ADDED_CATEGORIES_DATA.forEach((cat) => {
      allowedMap.set(cat.id, cat);
    });

    if (data && Array.isArray(data)) {
      data.forEach((cat: any) => {
        const normId = normalizeCategoryId(cat?.id || cat?.name);
        if (normId === 'opal_tech' || normId === 'tech_tips' || normId === 'online_jobs' || normId === 'app_review') {
          const existing = allowedMap.get(normId);
          allowedMap.set(normId, {
            ...existing,
            ...cat,
            id: normId,
            name: existing?.name || cat?.name || normId,
          });
        }
      });
    }

    const canonicalOrder = ['opal_tech', 'tech_tips', 'online_jobs', 'app_review'];
    const filtered = Array.from(allowedMap.values()).sort(
      (a, b) => canonicalOrder.indexOf(a.id) - canonicalOrder.indexOf(b.id)
    );

    return { data: filtered, error: null };
  } catch (err: any) {
    return { data: PRE_ADDED_CATEGORIES_DATA, error: null };
  }
}

export async function fetchPosts(): Promise<{ data: Post[] | null; error: string | null }> {
  try {
    const { data, error } = await supabase
      .from('posts')
      .select('*')
      .order('publish_date', { ascending: false, nullsFirst: false });

    if (error) return { data: null, error: error.message };
    return { data, error: null };
  } catch (err: any) {
    return { data: null, error: err?.message || 'Failed to fetch posts' };
  }
}

export async function fetchPostById(id: string): Promise<{ data: Post | null; error: string | null }> {
  try {
    const { data, error } = await supabase
      .from('posts')
      .select('*')
      .eq('id', id)
      .single();
    if (error) return { data: null, error: error.message };
    return { data, error: null };
  } catch (err: any) {
    return { data: null, error: err?.message || 'Failed to fetch post by ID' };
  }
}

export function normalizeCategoryId(catIdOrName?: string | null): string {
  if (!catIdOrName) return 'opal_tech';
  const clean = catIdOrName.trim().toLowerCase();
  if (clean === 'opal_tech' || clean === 'cat-opaltech' || clean === 'opal tech') return 'opal_tech';
  if (clean === 'tech_tips' || clean === 'cat-techtips' || clean === 'tech tips') return 'tech_tips';
  if (clean === 'online_jobs' || clean === 'cat-onlinejobs' || clean === 'online jobs') return 'online_jobs';
  if (clean === 'app_review' || clean === 'cat-appreview' || clean === 'app review') return 'app_review';
  return catIdOrName;
}

export const PRE_ADDED_CATEGORIES_DATA: Category[] = [
  { id: 'opal_tech', name: 'Opal Tech', order: 1, icon_emoji: '💎' },
  { id: 'tech_tips', name: 'Tech Tips', order: 2, icon_emoji: '📱' },
  { id: 'online_jobs', name: 'Online Jobs', order: 3, icon_emoji: '💼' },
  { id: 'app_review', name: 'App Review', order: 4, icon_emoji: '⭐' },
];

export async function ensureCategoryExists(categoryId: string, categoryName?: string): Promise<void> {
  if (!categoryId) return;
  try {
    const normId = normalizeCategoryId(categoryId);
    const known = PRE_ADDED_CATEGORIES_DATA.find((c) => c.id === normId || c.name.toLowerCase() === (categoryName || '').toLowerCase());
    const catPayload = {
      id: normId,
      name: categoryName || known?.name || normId,
    };
    await (supabase.from('categories') as any).upsert(catPayload, { onConflict: 'id' });
  } catch (err) {
    console.warn('Could not auto-insert category:', err);
  }
}

export async function syncAllDefaultCategories(): Promise<void> {
  try {
    await (supabase.from('categories') as any).upsert(PRE_ADDED_CATEGORIES_DATA, { onConflict: 'id' });
  } catch (err) {
    console.warn('Could not sync default categories:', err);
  }
}

export async function createPost(post: Post): Promise<{ data: Post | null; error: string | null }> {
  try {
    if (post.category_id) {
      post.category_id = normalizeCategoryId(post.category_id);
      await ensureCategoryExists(post.category_id);
    }
    const { data, error } = await (supabase.from('posts') as any)
      .insert(post)
      .select()
      .single();
    if (error) {
      if (error.message?.includes('posts_category_id_fkey') || error.code === '23503') {
        // Auto-sync all categories and retry once
        await syncAllDefaultCategories();
        if (post.category_id) await ensureCategoryExists(post.category_id);
        const retry = await (supabase.from('posts') as any)
          .insert(post)
          .select()
          .single();
        if (!retry.error && retry.data) {
          return { data: retry.data as Post, error: null };
        }
      }
      return { data: null, error: formatSupabaseError(error) };
    }
    return { data: data as Post, error: null };
  } catch (err: any) {
    return { data: null, error: formatSupabaseError(err) };
  }
}

export async function updatePost(
  id: string,
  updates: Partial<Post>
): Promise<{ data: Post | null; error: string | null }> {
  try {
    if (updates.category_id) {
      updates.category_id = normalizeCategoryId(updates.category_id);
      await ensureCategoryExists(updates.category_id);
    }
    const { data, error } = await (supabase.from('posts') as any)
      .update(updates)
      .eq('id', id)
      .select()
      .single();
    if (error) {
      if (error.message?.includes('posts_category_id_fkey') || error.code === '23503') {
        await syncAllDefaultCategories();
        if (updates.category_id) await ensureCategoryExists(updates.category_id);
        const retry = await (supabase.from('posts') as any)
          .update(updates)
          .eq('id', id)
          .select()
          .single();
        if (!retry.error && retry.data) {
          return { data: retry.data as Post, error: null };
        }
      }
      return { data: null, error: formatSupabaseError(error) };
    }
    return { data: data as Post, error: null };
  } catch (err: any) {
    return { data: null, error: formatSupabaseError(err) };
  }
}

export async function uploadThumbnail(
  file: File,
  postId: string
): Promise<{ url: string | null; error: string | null }> {
  if (!isSupabaseConfigured) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        resolve({ url: reader.result as string, error: null });
      };
      reader.onerror = () => resolve({ url: null, error: 'Failed to read file' });
      reader.readAsDataURL(file);
    });
  }

  try {
    const ext = file.name.split('.').pop()?.toLowerCase() || 'webp';
    const timestamp = Date.now();
    const filePath = `posts/${postId}/${timestamp}.${ext}`;

    let activeBucket = STORAGE_BUCKET;
    let { error: uploadError } = await supabase.storage
      .from(activeBucket)
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: true,
      });

    // If bucket not found with lowercase, try uppercase 'Thumbnails' or vice-versa
    if (uploadError && (uploadError.message.includes('not found') || uploadError.message.includes('Bucket'))) {
      const altBucket = activeBucket === 'thumbnails' ? 'Thumbnails' : 'thumbnails';
      const { error: altError } = await supabase.storage
        .from(altBucket)
        .upload(filePath, file, {
          cacheControl: '3600',
          upsert: true,
        });
      if (!altError) {
        uploadError = null;
        activeBucket = altBucket;
      }
    }

    if (uploadError) {
      const isRls =
        uploadError.message?.toLowerCase().includes('row-level security') ||
        uploadError.message?.toLowerCase().includes('violates') ||
        (uploadError as any).statusCode === '403' ||
        (uploadError as any).code === 'AccessDenied';
      if (isRls) {
        return {
          url: null,
          error:
            'Upload blocked by Supabase Storage RLS: No active Supabase Auth session found for nbekele79@gmail.com. Please enable the Email provider in your Supabase Dashboard (under Authentication > Providers > Email) and log in with your credentials.',
        };
      }
      return { url: null, error: uploadError.message };
    }

    const { data } = supabase.storage
      .from(activeBucket)
      .getPublicUrl(filePath);

    return { url: data.publicUrl, error: null };
  } catch (err: any) {
    return { url: null, error: err?.message || 'Storage upload failed' };
  }
}

export async function deletePost(id: string): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase.from('posts').delete().eq('id', id);
    if (error) {
      return { success: false, error: formatSupabaseError(error) };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: formatSupabaseError(err) };
  }
}

/**
 * Subscribe to Supabase Realtime changes on public.posts
 */
export function subscribeToPosts(
  onInsert: (post: Post) => void,
  onUpdate: (post: Post) => void,
  onDelete: (id: string) => void
): RealtimeChannel | null {
  if (!isSupabaseConfigured) return null;

  try {
    const channel = supabase
      .channel('public:posts')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'posts' },
        (payload) => {
          if (payload.new) onInsert(payload.new as Post);
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'posts' },
        (payload) => {
          if (payload.new) onUpdate(payload.new as Post);
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'posts' },
        (payload) => {
          if (payload.old?.id) onDelete(payload.old.id);
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          console.log('Successfully subscribed to Supabase Realtime for posts');
        }
      });

    return channel;
  } catch (err) {
    console.error('Failed to subscribe to realtime changes:', err);
    return null;
  }
}

/**
 * Subscribe to Supabase Realtime changes on public.categories so category updates
 * made from the connected Android app immediately sync to the admin panel.
 */
export function subscribeToCategories(
  onInsert: (cat: Category) => void,
  onUpdate: (cat: Category) => void,
  onDelete: (id: string) => void
): RealtimeChannel | null {
  if (!isSupabaseConfigured) return null;

  try {
    const channel = supabase
      .channel('public:categories')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'categories' },
        (payload) => {
          if (payload.new) onInsert(payload.new as Category);
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'categories' },
        (payload) => {
          if (payload.new) onUpdate(payload.new as Category);
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'categories' },
        (payload) => {
          if (payload.old?.id) onDelete(payload.old.id);
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          console.log('Successfully subscribed to Supabase Realtime for categories');
        }
      });

    return channel;
  } catch (err) {
    console.error('Failed to subscribe to realtime categories:', err);
    return null;
  }
}

/**
 * Creates or updates a category in Supabase, keeping both the Android app and admin panel in sync.
 */
export async function createCategory(name: string): Promise<{ data: Category | null; error: string | null }> {
  try {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const id = `cat-${slug || Date.now()}`;
    const newCategory: Category = {
      id,
      name: name.trim(),
      slug,
      created_at: new Date().toISOString(),
    };

    if (isSupabaseConfigured) {
      const { data, error } = await (supabase.from('categories') as any)
        .upsert(newCategory, { onConflict: 'id' })
        .select()
        .single();

      if (error) {
        return { data: null, error: error.message };
      }
      return { data: (data as Category) || newCategory, error: null };
    }

    return { data: newCategory, error: null };
  } catch (err: any) {
    return { data: null, error: err?.message || 'Failed to create category' };
  }
}

export * from '../types/database';
