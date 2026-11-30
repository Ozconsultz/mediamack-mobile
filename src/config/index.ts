import * as Application from 'expo-application';
import Constants from 'expo-constants';

type Extra = {
  apiBaseUrl?: string;
  githubRepo?: string;
  eas?: { projectId?: string };
  /** Tawk.to live chat room used by the in-app support widget. */
  tawkToChatId?: string;
};

const extra = (Constants.expoConfig?.extra ?? {}) as Extra;

/** Public WordPress site that powers the app. */
export const SITE_URL = (extra.apiBaseUrl ?? 'https://mediamack.gistwheel.com').replace(/\/$/, '');

/** WordPress REST API root. */
export const API_ROOT = `${SITE_URL}/wp-json`;

/** GitHub repository used for source and signed APK releases. */
export const GITHUB_REPO = extra.githubRepo ?? 'Ozconsultz/mediamack-mobile';

/** EAS project id (set after `eas init`). */
export const EAS_PROJECT_ID = extra.eas?.projectId ?? '';

/** Tawk.to live chat room identifier (set per environment via EAS extra). */
export const TAWK_TO_CHAT_ID = extra.tawkToChatId ?? process.env.TAWK_TO_CHAT_ID ?? '';

/** Prefer the installed native versionName; fall back to the Expo config in Expo Go/web. */
export const APP_VERSION =
  Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '1.0.0';
export const APP_NAME = Constants.expoConfig?.name ?? 'Mediamack';

export const QUERY_KEYS = {
  posts: 'posts',
  post: 'post',
  categories: 'categories',
  reviews: 'reviews',
  reviewFeed: 'review-feed',
  editorialReviews: 'editorial-reviews',
  reviewDetail: 'review-detail',
  reviewSummary: 'review-summary',
  users: 'users',
  search: 'search',
  requests: 'requests',
  bookmarks: 'bookmarks',
  gistwheelFeed: 'gistwheel-feed',
  gistwheelArticles: 'gistwheel-articles',
  gistwheelSpaces: 'gistwheel-spaces',
  gistwheelComposerSpaces: 'gistwheel-composer-spaces',
  gistwheelSpaceTopics: 'gistwheel-space-topics',
  gistwheelTopic: 'gistwheel-topic',
  gistwheelTopicReplies: 'gistwheel-topic-replies',
  communityLeaders: 'community-leaders',
  reviewForm: 'review-form',
  reviewRequestFields: 'review-request-fields',
  viewerState: 'review-viewer-state',
} as const;
