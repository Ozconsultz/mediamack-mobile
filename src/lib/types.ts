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

/** Review schema category exposed by the companion plugin (case-sensitive key). */
export interface HomeSchemaCategory {
  id: string;
  name: string;
  slug: string;
  count?: number;
}

export interface CommunityLeader {
  userId: number;
  name: string;
  url: string;
  avatar?: string;
}

export interface ReviewerLeader extends CommunityLeader {
  reviews: number;
  average: number;
  helpful: number;
  verified?: boolean;
  badges?: Array<{ label?: string; description?: string; icon?: string }>;
}

export interface RequesterLeader extends CommunityLeader {
  requests: number;
  fulfilled: number;
}

export interface CommunityLeaders {
  reviewers: ReviewerLeader[];
  requesters: RequesterLeader[];
}

/** Public homepage activity row from the companion plugin. */
export interface CommunityActivityItem {
  id: string;
  type: 'review' | 'request' | 'registration' | 'comment';
  actor: { id: number; name: string; url: string };
  action: string;
  title: string;
  url: string;
  cta: string;
  created_at: string;
  timestamp: number;
}

export interface CommunityActivity {
  available: boolean;
  items: CommunityActivityItem[];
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
  max?: number;
  weight?: number;
}

export interface ReviewEditorialBreakdownItem {
  label: string;
  value: number;
  max?: number;
}

export interface ReviewProsCons {
  pros: string[];
  cons: string[];
  labels?: { pros?: string; cons?: string };
}

export interface ReviewLinkItem {
  text: string;
  url: string;
  nofollow?: boolean;
}

export interface ReviewAtAGlanceItem {
  name?: string;
  label: string;
  type?: string;
  value: string;
  source?: string;
  jsonld?: boolean;
}

export interface ReviewFaqItem {
  question: string;
  answer: string;
}

export interface ReviewCommunityScore {
  score?: number;
  max?: number;
  count?: number;
  votes?: number;
}

export interface ReviewAuthorVerificationMethod {
  key?: string;
  label: string;
  at?: string;
  status?: string;
}

export interface ReviewAuthorVerification {
  verified?: boolean;
  methods?: ReviewAuthorVerificationMethod[];
  provenance?: ReviewAuthorVerificationMethod[];
}

export interface ReviewRequestedBy {
  id?: number | string;
  title?: string;
  status?: string;
  votes?: number;
  createdAt?: string;
  updatedAt?: string;
  reviewUrl?: string;
  name?: string;
  url?: string;
  userId?: number;
  guest?: boolean;
}

export interface ReviewViewerState {
  following?: boolean;
  canFollow?: boolean;
  canReport?: boolean;
  hasReported?: boolean;
  reports?: number;
}

export interface ReviewFormCriterion {
  key: string;
  label: string;
  max?: number;
}

export interface ReviewFormFields {
  title?: boolean;
  body?: boolean;
  pros?: boolean;
  cons?: boolean;
  location?: boolean;
  proofUrl?: boolean;
  media?: boolean;
  coords?: boolean;
}

export interface ReviewForm {
  criteria?: ReviewFormCriterion[];
  fields?: ReviewFormFields;
}

export interface ReviewEditorial {
  score?: number;
  max?: number;
  type?: string;
  ratingType?: string;
  hasReview?: boolean;
  summary?: string;
  verdict?: string;
  breakdown?: ReviewEditorialBreakdownItem[];
  prosCons?: ReviewProsCons;
  links?: ReviewLinkItem[];
}

export interface ReviewTargetPost {
  id: number;
  slug?: string;
  title?: string;
  excerpt?: string;
  contentHtml?: string;
  permalink?: string;
  date?: string;
  imageUrl?: string;
  categories?: string[];
  [key: string]: unknown;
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
  updated_at?: string;
  helpful_count?: number;
  media_ids?: number[];
  media?: Array<{ id: number; url: string }>;
  pros?: string[];
  cons?: string[];
  location?: string;
  latitude?: number | null;
  longitude?: number | null;
  proof_url?: string | null;
  verified_purchase?: boolean;
  source?: string;
  source_id?: string | null;
  trust_level?: string | null;
  permalink?: string;
  criteria?: ReviewCriterion[];
  criteria_scores?: Record<string, { label?: string; score: number; weight?: number; max?: number }>;
  targetPost?: ReviewTargetPost;
  editorial?: ReviewEditorial;
  atAGlance?: ReviewAtAGlanceItem[];
  faq?: ReviewFaqItem[];
  community?: ReviewCommunityScore;
  authorVerification?: ReviewAuthorVerification;
  requestedBy?: ReviewRequestedBy | null;
  viewerState?: ReviewViewerState;
  reviewForm?: ReviewForm;
}

export interface EditorialReviewItem {
  kind: 'editorial';
  id: string;
  targetPostId: number;
  slug?: string;
  title: string;
  excerpt?: string;
  contentHtml?: string;
  permalink?: string;
  date?: string;
  imageUrl?: string;
  authorName?: string;
  categories?: string[];
  aggregate?: ReviewAggregate;
  rating?: number;
  editorialScore?: number;
  editorialMax?: number;
  editorialSummary?: string;
  editorialBreakdown?: ReviewEditorialBreakdownItem[];
  atAGlance?: ReviewAtAGlanceItem[];
  communityScore?: ReviewCommunityScore;
  authorVerification?: ReviewAuthorVerification;
  requestedBy?: ReviewRequestedBy | null;
  viewerState?: ReviewViewerState;
}

export interface CommunityReviewItem extends Review {
  kind: 'community';
}

export type AppReviewFeedItem = EditorialReviewItem | CommunityReviewItem;

export interface ReviewAggregate {
  count?: number;
  average?: number;
  sum?: number;
  max?: number;
  rating_sum?: number;
  normalized?: number;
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
  editorial?: ReviewEditorial;
  atAGlance?: ReviewAtAGlanceItem[];
  faq?: ReviewFaqItem[];
  reviewLinks?: ReviewLinkItem[];
  links?: ReviewLinkItem[];
  authorVerification?: ReviewAuthorVerification;
  communityScore?: ReviewCommunityScore;
  [key: string]: unknown;
}

export interface ReviewDraftCriterion {
  key: string;
  score: number;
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
  criteria?: ReviewDraftCriterion[];
  location?: string;
  proofUrl?: string;
  latitude?: number | null;
  longitude?: number | null;
}

export interface ReviewReportPayload {
  targetType: 'post' | 'review' | 'request';
  targetId: number;
  reason: 'spam' | 'inaccurate' | 'harassment' | 'impersonation' | 'other';
  detail?: string;
}

export interface ReviewReportRecord {
  id?: number | string;
  targetType?: string;
  targetId?: number;
  reason?: string;
  detail?: string;
  status?: string;
  createdAt?: string;
  [key: string]: unknown;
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
  schemaCategories?: HomeSchemaCategory[];
  schemaCards?: HomeSchemaCategory[];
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
