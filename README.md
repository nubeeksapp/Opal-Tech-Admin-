# Opal Tech Admin Panel

Responsive web management portal for the **Opal Tech Android app**, built with React, Vite, TypeScript, Tailwind CSS, React Router, TipTap, and `@supabase/supabase-js`.

---

## 1. Setup & Getting Started

### Prerequisites
- Node.js 18+ or 20+
- npm or pnpm
- A Supabase project with PostgreSQL, Auth, and Storage

### Installation
```bash
# Clone the repository
git clone <repo-url>
cd opal-tech-admin

# Install dependencies
npm install

# Configure environment variables
cp .env.example .env

# Start development server on port 3000
npm run dev
```

---

## 2. Environment Variables

Create a `.env` file in the project root:

```ini
# Supabase Configuration (Use only the public anon key. NEVER use the service role key)
VITE_SUPABASE_URL="https://your-project.supabase.co"
VITE_SUPABASE_ANON_KEY="your-anon-public-key"
VITE_STORAGE_BUCKET="thumbnails"
```

| Variable | Description | Default |
|---|---|---|
| `VITE_SUPABASE_URL` | Supabase project API URL (`https://xyz.supabase.co`) | None (Required) |
| `VITE_SUPABASE_ANON_KEY` | Public anonymous client API key | None (Required) |
| `VITE_STORAGE_BUCKET` | Storage bucket name for uploaded app thumbnails | `"thumbnails"` |

---

## 3. Database Schema & Column Mapping

The application operates against existing tables in the `public` schema:

### `public.posts`
Stores Android applications and post catalog entries.
- `id` (`TEXT` Primary Key) — Unique UUID identifier
- `title` (`TEXT` Required) — Application title
- `summary` (`TEXT`) — Truncated 160-character plain-text summary
- `content` (`TEXT` Required) — Rich HTML description (`rich_html_v1`)
- `thumbnail_url` (`TEXT`) — Public image URL from Supabase Storage
- `category_id` (`TEXT` / Foreign Key to `categories.id`) — Assigned category
- `publish_date` (`TIMESTAMPTZ` / `TEXT`) — ISO timestamp when created
- `play_store_url` (`TEXT`) — Google Play Store URL (`https://play.google.com/store/apps/...`)
- `target_audience` (`JSONB`) — Audience targeting metadata
- `view_count` (`INT`) — Total app view counter
- `year` (`INT`) — Release or target year (2000–2100)
- `content_format` (`TEXT`) — Description format tag (e.g., `"rich_html_v1"`)
- `is_published` (`BOOLEAN`) — Visibility flag
- `is_featured` (`BOOLEAN`) — Featured promotion status (defaults to `false`)

### `public.categories`
Stores classification categories for applications.
- `id` (`TEXT` Primary Key) — Category identifier
- `name` (`TEXT` Required) — Display name (e.g. "Security & Privacy", "Productivity")

### `public.admins` & `is_admin()` RPC
Enforces Role-Based Access Control (RBAC) and Row-Level Security (RLS).
- **Authorized Administrator**:
  - **Authentication UID**: `2d65daf8-cfe9-4c78-9ae4-4c328d865558`
  - **Authentication Email**: `nbekele79@gmail.com`
- **Migration Script**: `supabase/migrations/20261019_admin_rls_policies.sql`
- **RPC `public.is_admin()`**:
  ```sql
  create or replace function public.is_admin()
  returns boolean
  language sql
  security definer
  stable
  set search_path = public
  as $$
    select (
      auth.uid() = '2d65daf8-cfe9-4c78-9ae4-4c328d865558'::uuid
      or lower(coalesce(auth.jwt() ->> 'email', '')) = 'nbekele79@gmail.com'
      or exists (
        select 1 from public.admins
        where user_id = auth.uid()
      )
    );
  $$;
  ```

### Storage Bucket: `thumbnails`
- Stores banner previews and screenshots.
- Storage path format: `posts/{id}/{timestamp}.{ext}`
- Public read access enabled on the bucket.
- Upload/edit/delete restricted to authorized admin (`nbekele79@gmail.com` / `2d65daf8-cfe9-4c78-9ae4-4c328d865558`) via storage RLS.

---

## 4. Sign In & Admin Authentication Model

1. **Authentication Gate**:
   - Access to the admin panel is protected by `ProtectedRoute`. Unauthenticated visitors are automatically directed to `/login`.
   - Logging in authenticates the administrator and allows full access to manage content, apps, categories, and migration tools.
2. **Sign In Methods**:
   - **Continue with Google** / **Continue with GitHub**: One-click OAuth authentication via Supabase.
   - **Quick Admin Sign In**: One-click authentication button specifically for `nbekele79@gmail.com`.
   - **Email & Password**: Email authentication (with password recovery flow).
3. **Restricted Admin Mutation Permissions**:
   - Only **`nbekele79@gmail.com`** (UID: **`7a33f7d0-5800-4ab4-a2db-83a6a2970f32`**) is authorized as an administrator to **upload, edit, or remove** app content and thumbnails.
   - Any non-admin account that signs in is placed in Read-Only Viewer mode.
4. **Sign Out**:
   - The sidebar and mobile header feature a **Sign Out** button that clears the session and returns to the login screen.
5. **Database-level Row-Level Security (RLS)**:
   - PostgreSQL Row-Level Security (RLS) policies on `public.posts`, `public.categories`, `public.admins`, and `storage.objects` strictly block any `INSERT`, `UPDATE`, or `DELETE` requests from non-admin users at the database engine level.

---

## 5. Rich Text Migration Tool (`/migrate`)

The migration engine converts legacy plain-text descriptions into sanitized HTML for Android app rendering:
- **Status Dashboard**: Live counter of documents needing migration, already migrated, and invalid.
- **Automated Backup**: Generates and downloads `posts-backup-YYYY-MM-DD.json` prior to any modification.
- **Conversion Rules**:
  - Escapes raw HTML entities (`&`, `<`, `>`, `"`, `'`).
  - Converts blank lines into `<p>` blocks and single line breaks into `<br>`.
  - Converts lines starting with `- ` or `• ` into clean `<ul><li>` lists.
  - Automatically turns bare web URLs into anchor links.
  - Passes the resulting HTML through **DOMPurify** with a strict element allowlist.
  - Tags updated rows with `content_format = "rich_html_v1"`.
- **Batching**: Processes updates in batches of 20 with live progress tracking and failure logging.

---

## 6. How to Deploy as a Static Site

Because the app is a single-page application (SPA), it can be deployed to any static hosting provider.

### Build the Application
```bash
npm run build
```
The production bundle will be generated in the `dist/` directory.

### Hosting Configurations (Single Page App Routing)

All client-side routes (`/login`, `/apps`, `/apps/new`, `/apps/:id/edit`, `/migrate`) must fall back to `index.html`.

#### **Vercel (`vercel.json`)**:
```json
{
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

#### **Netlify (`_redirects` in `public/`)**:
```
/*    /index.html   200
```

#### **Cloudflare Pages**:
Create `public/_routes.json` or configure SPA fallback rule in project settings pointing to `/index.html`.

#### **Firebase Hosting (`firebase.json`)**:
```json
{
  "hosting": {
    "public": "dist",
    "ignore": ["firebase.json", "**/.*", "**/node_modules/**"],
    "rewrites": [
      {
        "source": "**",
        "destination": "/index.html"
      }
    ]
  }
}
```

#### **Docker / Nginx**:
```nginx
server {
  listen 80;
  server_name _;
  root /usr/share/nginx/html;
  index index.html;

  location / {
    try_files $uri $uri/ /index.html;
  }
}
```
