-- ==============================================================================
-- Opal Tech: Admin Access and Supabase Row-Level Security (RLS) Configuration
--
-- Authorized Admin:
--   UID: 7a33f7d0-5800-4ab4-a2db-83a6a2970f32
--   Email: nbekele79@gmail.com
--
-- Security Rules Enforced:
--   1. Only the specified admin can add, upload, edit, or delete content.
--   2. All other users (authenticated or unauthenticated) have read-only access.
--   3. Enforced strictly at the database level via Postgres RLS and storage RLS.
-- ==============================================================================

-- 1. Ensure public.admins table exists
CREATE TABLE IF NOT EXISTS public.admins (
  user_id UUID PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Safely add email column if it does not exist (fixes ERROR: 42703 column "email" does not exist)
ALTER TABLE public.admins ADD COLUMN IF NOT EXISTS email TEXT;

-- Enable RLS on public.admins
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;

-- 2. Insert the authorized admin users into public.admins
INSERT INTO public.admins (user_id, email)
VALUES
  ('2d65daf8-cfe9-4c78-9ae4-4c328d865558'::uuid, 'nbekele79@gmail.com'),
  ('7a33f7d0-5800-4ab4-a2db-83a6a2970f32'::uuid, 'nbekele79@gmail.com')
ON CONFLICT (user_id) DO UPDATE SET email = EXCLUDED.email;

-- 3. Define / Replace public.is_admin() function
-- Accurately verifies whether the caller is the authorized admin:
-- Checks auth.uid() against authorized admin UIDs ('2d65daf8-cfe9-4c78-9ae4-4c328d865558'),
-- or auth.jwt() email against 'nbekele79@gmail.com' or the admin identifier,
-- or existence of auth.uid() in public.admins.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT (
    auth.uid() IN (
      '2d65daf8-cfe9-4c78-9ae4-4c328d865558'::uuid,
      '7a33f7d0-5800-4ab4-a2db-83a6a2970f32'::uuid
    )
    OR LOWER(COALESCE(auth.jwt() ->> 'email', '')) IN (
      'nbekele79@gmail.com',
      '2d65daf8-cfe9-4c78-9ae4-4c328d865558'
    )
    OR EXISTS (
      SELECT 1 FROM public.admins
      WHERE user_id = auth.uid()
    )
  );
$$;

-- Grant execute on is_admin() to anon and authenticated roles
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

-- 4. Configure RLS Policies on public.admins
DROP POLICY IF EXISTS "Allow public read admins" ON public.admins;
CREATE POLICY "Allow public read admins"
ON public.admins
FOR SELECT
USING (true);

DROP POLICY IF EXISTS "Only authorized admin can modify admins" ON public.admins;
CREATE POLICY "Only authorized admin can modify admins"
ON public.admins
FOR ALL
USING (public.is_admin())
WITH CHECK (public.is_admin());

-- 5. Configure RLS on public.posts
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;

-- Policy 1: READ - Public and all authenticated users have read-only access
DROP POLICY IF EXISTS "Public can view posts" ON public.posts;
DROP POLICY IF EXISTS "Allow public read access to posts" ON public.posts;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.posts;
CREATE POLICY "Allow public read access to posts"
ON public.posts
FOR SELECT
USING (true);

-- Policy 2: INSERT - Only authorized admin can add new posts/content
DROP POLICY IF EXISTS "Admins can insert posts" ON public.posts;
DROP POLICY IF EXISTS "Only authorized admin can insert posts" ON public.posts;
CREATE POLICY "Only authorized admin can insert posts"
ON public.posts
FOR INSERT
WITH CHECK (public.is_admin());

-- Policy 3: UPDATE - Only authorized admin can edit existing posts/content
DROP POLICY IF EXISTS "Admins can update posts" ON public.posts;
DROP POLICY IF EXISTS "Only authorized admin can update posts" ON public.posts;
CREATE POLICY "Only authorized admin can update posts"
ON public.posts
FOR UPDATE
USING (public.is_admin())
WITH CHECK (public.is_admin());

-- Policy 4: DELETE - Only authorized admin can delete posts/content
DROP POLICY IF EXISTS "Admins can delete posts" ON public.posts;
DROP POLICY IF EXISTS "Only authorized admin can delete posts" ON public.posts;
CREATE POLICY "Only authorized admin can delete posts"
ON public.posts
FOR DELETE
USING (public.is_admin());

-- 6. Configure RLS on public.categories
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

-- Policy 1: READ - Public and all users have read-only access to categories
DROP POLICY IF EXISTS "Allow public read access to categories" ON public.categories;
CREATE POLICY "Allow public read access to categories"
ON public.categories
FOR SELECT
USING (true);

-- Policy 2: MUTATION - Only authorized admin can add/edit/delete categories
DROP POLICY IF EXISTS "Only authorized admin can manage categories" ON public.categories;
CREATE POLICY "Only authorized admin can manage categories"
ON public.categories
FOR ALL
USING (public.is_admin())
WITH CHECK (public.is_admin());

-- Seed default categories to satisfy foreign key constraint "posts_category_id_fkey"
INSERT INTO public.categories (id, name)
VALUES
  ('cat-security', 'Security & Privacy'),
  ('cat-productivity', 'Productivity'),
  ('cat-utilities', 'Utilities & Tools'),
  ('cat-media', 'Media & Video'),
  ('cat-finance', 'Finance & Crypto'),
  ('cat-customization', 'Customization'),
  ('cat-techtips', 'Tech Tips')
ON CONFLICT (id) DO NOTHING;

-- 7. Configure Storage RLS on storage.objects for the 'thumbnails' bucket
-- Public read access: anyone can view thumbnails
DROP POLICY IF EXISTS "Allow public read thumbnails" ON storage.objects;
CREATE POLICY "Allow public read thumbnails"
ON storage.objects
FOR SELECT
USING (bucket_id IN ('thumbnails', 'Thumbnails'));

-- Admin upload: Only authorized admin can upload thumbnails
DROP POLICY IF EXISTS "Only authorized admin can upload thumbnails" ON storage.objects;
CREATE POLICY "Only authorized admin can upload thumbnails"
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id IN ('thumbnails', 'Thumbnails')
  AND public.is_admin()
);

-- Admin update: Only authorized admin can update thumbnails
DROP POLICY IF EXISTS "Only authorized admin can update thumbnails" ON storage.objects;
CREATE POLICY "Only authorized admin can update thumbnails"
ON storage.objects
FOR UPDATE
USING (
  bucket_id IN ('thumbnails', 'Thumbnails')
  AND public.is_admin()
)
WITH CHECK (
  bucket_id IN ('thumbnails', 'Thumbnails')
  AND public.is_admin()
);

-- Admin delete: Only authorized admin can remove thumbnails
DROP POLICY IF EXISTS "Only authorized admin can delete thumbnails" ON storage.objects;
CREATE POLICY "Only authorized admin can delete thumbnails"
ON storage.objects
FOR DELETE
USING (
  bucket_id IN ('thumbnails', 'Thumbnails')
  AND public.is_admin()
);
