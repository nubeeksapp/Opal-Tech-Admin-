export interface Post {
  id: string; // TEXT primary key
  title: string;
  summary: string | null;
  content: string | null;
  thumbnail_url: string | null;
  category_id: string | null; // foreign key to categories.id ('opal_tech', 'tech_tips', 'online_jobs', 'app_review')
  publish_date: string | null;
  play_store_url: string | null;
  target_audience: any | null; // Array of strings (List<String>) for "Who It's For"
  key_features?: string[] | null;
  view_count: number | null;
  views_count?: number | null;
  year: number | null;
  content_format: string | null;
  is_published: boolean;
  is_featured: boolean;
  prompt?: string | null;
  generate_prompt?: string | null;
  generate_prompt_enabled?: boolean | null;
  scene_count?: number | null;
  scenes?: any[] | null;
  created_at?: string;
  updated_at?: string;
}

export interface Category {
  id: string;
  name: string;
  slug?: string;
  description?: string;
  created_at?: string;
  [key: string]: any;
}

export interface Admin {
  user_id: string;
  created_at?: string;
}

export interface Database {
  public: {
    Tables: {
      posts: {
        Row: Post;
        Insert: Partial<Post> & { id: string; title: string };
        Update: Partial<Post>;
      };
      categories: {
        Row: Category;
        Insert: Partial<Category> & { id: string; name: string };
        Update: Partial<Category>;
      };
      admins: {
        Row: Admin;
        Insert: Admin;
        Update: Partial<Admin>;
      };
    };
    Functions: {
      is_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
    };
  };
}
