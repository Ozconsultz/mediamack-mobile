export interface WPImageSizes {
  source_url: string;
  width?: number;
  height?: number;
}

export interface WPMedia {
  id: number;
  date: string;
  slug: string;
  source_url: string;
  alt_text: string;
  caption?: { rendered: string };
  mime_type: string;
  media_details?: {
    width?: number;
    height?: number;
    sizes?: Record<string, WPImageSizes>;
  };
}

export interface WPAuthor {
  id: number;
  name: string;
  url?: string;
  avatar_urls?: Record<string, string>;
}

export interface WPTerm {
  id: number;
  name: string;
  slug: string;
  count?: number;
  description?: { rendered: string };
}

export interface WPPost {
  id: number;
  date: string;
  modified: string;
  slug: string;
  link: string;
  title: { rendered: string };
  content: { rendered: string; protected?: boolean };
  excerpt: { rendered: string };
  author: number | WPAuthor;
  featured_media: number;
  categories: number[];
  tags: number[];
  comment_status?: string;
  _embedded?: {
    'wp:featuredmedia'?: WPMedia[];
    'wp:author'?: WPAuthor[];
    'wp:term'?: WPTerm[][];
  };
  yoast_head_json?: {
    description?: string;
    og_image?: Array<{ url: string; width?: number; height?: number }>;
  };
}

export interface WPComment {
  id: number;
  post: number;
  parent: number;
  date: string;
  author_name: string;
  author_avatar_urls?: Record<string, string>;
  content: { rendered: string };
  status: string;
}

export interface ReviewCriterion {
  key: string;
  label: string;
  score: number;
  weight?: number;
}

export interface Review {
  id: number;
  target_post_id: number;
  entity_type: string;
  user_id: number;
  author_name?: string;
  author_avatar?: string;
  rating: number;
  review_title: string;
  review_body: string;
  status: string;
  created_at: string;
  helpful_count?: number;
  media_ids?: number[];
  media?: Array<{ id: number; url: string }>;
  pros?: string[];
  cons?: string[];
  location?: string;
  verified_purchase?: boolean;
  permalink?: string;
  criteria?: ReviewCriterion[];
}

export interface ReviewAggregate {
  count?: number;
  average?: number;
  sum?: number;
  [key: string]: unknown;
}

export interface ReviewDisplay {
  rating?: number;
  max?: number;
  label?: string;
  [key: string]: unknown;
}

export interface ReviewSummary {
  post_id: number;
  aggregate: ReviewAggregate;
  display: ReviewDisplay;
}

export interface ReviewDraft {
  targetPostId: number;
  entityType?: string;
  rating: number;
  title: string;
  body: string;
  mediaIds?: number[];
  pros?: string[];
  cons?: string[];
}

export interface ReviewRequest {
  id: number;
  schema: string;
  title: string;
  status: string;
  votes?: number;
  created_at?: string;
  [key: string]: unknown;
}

export interface AppUser {
  id: number;
  username: string;
  email: string;
  displayName: string;
  avatar?: string;
  roles?: string[];
  /** Raw WordPress capabilities, populated for Application Password sessions. */
  capabilities?: Record<string, boolean>;
}

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: AppUser;
}

export interface AppConfig {
  name: string;
  description: string;
  url: string;
  categories: WPTerm[];
  [key: string]: unknown;
}

export interface GithubRelease {
  version: string;
  notes: string;
  apkUrl?: string;
  apkSize?: number;
  htmlUrl: string;
  publishedAt: string;
}
