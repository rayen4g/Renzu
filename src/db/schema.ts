import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// Linked Firebase Auth users (for optional Google Admin verification & audit)
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').default(''),
  role: text('role').notNull().default('member'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Server-side administrator authentication credentials (scrypt hash only, never plaintext)
export const adminConfig = pgTable('admin_config', {
  id: serial('id').primaryKey(),
  configKey: text('config_key').notNull().unique(),
  passcodeHash: text('passcode_hash').notNull(),
  passcodeSalt: text('passcode_salt').notNull(),
  sessionTtlHours: integer('session_ttl_hours').notNull().default(12),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Persistent server-side administrator sessions (paired with HTTP-only signed session cookies)
export const adminSessions = pgTable(
  'admin_sessions',
  {
    id: serial('id').primaryKey(),
    sessionId: text('session_id').notNull().unique(),
    actor: text('actor').notNull(),
    memberName: text('member_name').notNull().default('Admin'),
    isHeadAdmin: boolean('is_head_admin').notNull().default(false),
    tokenId: integer('token_id').references(() => tokens.id, { onDelete: 'set null' }),
    authMethod: text('auth_method').notNull().default('passcode'),
    canAccessControl: boolean('can_access_control').notNull().default(true),
    canAccessPreview: boolean('can_access_preview').notNull().default(true),
    ipAddress: text('ip_address').default(''),
    userAgent: text('user_agent').default(''),
    expiresAt: timestamp('expires_at').notNull(),
    revokedAt: timestamp('revoked_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_admin_sessions_expires_at').on(table.expiresAt),
    index('idx_admin_sessions_token_id').on(table.tokenId),
  ]
);

// Primary Neon PostgreSQL access tokens table controlling access to /renzu-control & /renzu-preview (/renzu-review)
export const tokens = pgTable(
  'tokens',
  {
    id: serial('id').primaryKey(),
    label: text('label').notNull(),
    memberName: text('member_name').notNull().default('Admin'),
    isHeadAdmin: boolean('is_head_admin').notNull().default(false),
    tokenHash: text('token_hash').notNull(),
    tokenSalt: text('token_salt').notNull(),
    tokenHint: text('token_hint').notNull().default(''),
    canAccessControl: boolean('can_access_control').notNull().default(true),
    canAccessPreview: boolean('can_access_preview').notNull().default(true),
    active: boolean('active').notNull().default(true),
    lastUsedAt: timestamp('last_used_at'),
    expiresAt: timestamp('expires_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_tokens_active').on(table.active),
    index('idx_tokens_scope').on(table.active, table.canAccessControl, table.canAccessPreview),
    check('tokens_scope_required', sql`${table.canAccessControl} OR ${table.canAccessPreview}`),
    check('tokens_label_non_empty', sql`length(trim(${table.label})) > 0`),
    check('tokens_member_name_non_empty', sql`length(trim(${table.memberName})) > 0`),
    check('tokens_head_admin_protected', sql`NOT ${table.isHeadAdmin} OR (${table.active} AND ${table.canAccessControl})`),
  ]
);

// Legacy access tokens table kept for seamless migration into `tokens`
export const adminAccessTokens = pgTable(
  'admin_access_tokens',
  {
    id: serial('id').primaryKey(),
    label: text('label').notNull(),
    tokenHash: text('token_hash').notNull(),
    tokenSalt: text('token_salt').notNull(),
    tokenHint: text('token_hint').notNull().default(''),
    active: boolean('active').notNull().default(true),
    lastUsedAt: timestamp('last_used_at'),
    expiresAt: timestamp('expires_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_admin_access_tokens_active').on(table.active)]
);

// Dedicated Early Access user invitation tokens (managed exclusively by Head Admin Rayen)
export const earlyAccessTokens = pgTable(
  'early_access_tokens',
  {
    id: serial('id').primaryKey(),
    testerName: text('tester_name').notNull(),
    note: text('note').notNull().default(''),
    tokenHash: text('token_hash').notNull(),
    tokenSalt: text('token_salt').notNull(),
    tokenHint: text('token_hint').notNull().default(''),
    active: boolean('active').notNull().default(true),
    expiresAt: timestamp('expires_at').notNull(),
    lastUsedAt: timestamp('last_used_at'),
    usageCount: integer('usage_count').notNull().default(0),
    createdBy: text('created_by').notNull().default('Rayen'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_early_access_tokens_active').on(table.active),
    index('idx_early_access_tokens_expires').on(table.expiresAt),
    check('early_access_tokens_tester_name_non_empty', sql`length(trim(${table.testerName})) > 0`),
    check('early_access_tokens_usage_non_negative', sql`${table.usageCount} >= 0`),
  ]
);

// Persistent server-side Early Access tester sessions (completely isolated from admin sessions)
export const earlyAccessSessions = pgTable(
  'early_access_sessions',
  {
    id: serial('id').primaryKey(),
    sessionId: text('session_id').notNull().unique(),
    tokenId: integer('token_id')
      .notNull()
      .references(() => earlyAccessTokens.id, { onDelete: 'cascade' }),
    testerName: text('tester_name').notNull(),
    ipHash: text('ip_hash').notNull().default(''),
    userAgent: text('user_agent').notNull().default(''),
    expiresAt: timestamp('expires_at').notNull(),
    revokedAt: timestamp('revoked_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_early_access_sessions_token_id').on(table.tokenId),
    index('idx_early_access_sessions_expires_at').on(table.expiresAt),
  ]
);

// Global site configuration
export const siteSettings = pgTable('site_settings', {
  id: serial('id').primaryKey(),
  siteTitle: text('site_title').notNull().default('RENZU'),
  siteTagline: text('site_tagline').notNull().default('Gaming. Creativity. Technology.'),
  siteDescription: text('site_description')
    .notNull()
    .default(
      'Discover gaming content, explore the latest updates, experiment with AI prompts, and discover creative digital projects.'
    ),
  logoText: text('logo_text').notNull().default('RENZU'),
  logoUrl: text('logo_url').default(''),
  faviconUrl: text('favicon_url').default(''),
  primaryColor: text('primary_color').notNull().default('#FF2020'),
  secondaryColor: text('secondary_color').notNull().default('#8B0000'),
  backgroundColor: text('background_color').notNull().default('#050505'),
  surfaceColor: text('surface_color').notNull().default('#0B0B0D'),
  textColor: text('text_color').notNull().default('#FFFFFF'),
  visiblePagesJson: text('visible_pages_json')
    .notNull()
    .default('{"gaming":true,"aiPrompts":true,"projects":true,"news":true}'),
  siteMode: text('site_mode').notNull().default('live'),
  footerText: text('footer_text').notNull().default('© 2026 RENZU. All Rights Reserved.'),
  contactEmail: text('contact_email').notNull().default('contact@renzu.example'),
  contactUrl: text('contact_url').default(''),
  seoTitle: text('seo_title').notNull().default('RENZU — Gaming, Creativity & Technology'),
  seoKeywords: text('seo_keywords')
    .notNull()
    .default('RENZU, gaming news, AI prompts, creative technology, digital projects'),
  seoOgImageUrl: text('seo_og_image_url').notNull().default(''),
  seoCanonicalUrl: text('seo_canonical_url').notNull().default(''),
  seoTwitterHandle: text('seo_twitter_handle').notNull().default(''),
  seoRobots: text('seo_robots').notNull().default('index, follow'),
  privacyPolicy: text('privacy_policy')
    .notNull()
    .default(
      'RENZU respects visitor privacy. We store only essential operational records and never sell personal data to third parties.'
    ),
  termsOfService: text('terms_of_service')
    .notNull()
    .default(
      'All content published on RENZU is provided for informational and creative use. External links direct to their respective official publishers.'
    ),
  defaultLanguage: text('default_language').notNull().default('en'),
  downloadButtonText: text('download_button_text').notNull().default('DOWNLOAD NOW'),
  translationsJson: text('translations_json').notNull().default('{}'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Editable and reorderable homepage sections
export const homepageSections = pgTable(
  'homepage_sections',
  {
    id: serial('id').primaryKey(),
    sectionKey: text('section_key').notNull().unique(), // hero, about, news, creators, social
    title: text('title').notNull(),
    subtitle: text('subtitle').default(''),
    description: text('description').default(''),
    visible: boolean('visible').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    configJson: text('config_json').notNull().default('{}'),
    translationsJson: text('translations_json').notNull().default('{}'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_homepage_sections_order').on(table.sortOrder)]
);

// News categories
export const newsCategories = pgTable('news_categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  sortOrder: integer('sort_order').notNull().default(0),
  translationsJson: text('translations_json').notNull().default('{}'),
});

// News & editorial articles
export const newsArticles = pgTable(
  'news_articles',
  {
    id: serial('id').primaryKey(),
    title: text('title').notNull(),
    slug: text('slug').notNull().unique(),
    excerpt: text('excerpt').notNull(),
    content: text('content').notNull(),
    coverImage: text('cover_image').default(''),
    category: text('category').notNull().default('Gaming News'),
    tags: text('tags').notNull().default(''),
    author: text('author').notNull().default('RENZU Editorial'),
    status: text('status').notNull().default('published'), // draft | published | archived
    featured: boolean('featured').notNull().default(false),
    isSample: boolean('is_sample').notNull().default(false),
    readingTimeMinutes: integer('reading_time_minutes').notNull().default(4),
    translationsJson: text('translations_json').notNull().default('{}'),
    publishedAt: timestamp('published_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_news_status_published').on(table.status, table.publishedAt),
    index('idx_news_category').on(table.category),
  ]
);

// Gaming categories
export const gamingCategories = pgTable('gaming_categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  sortOrder: integer('sort_order').notNull().default(0),
  translationsJson: text('translations_json').notNull().default('{}'),
});

// Gaming zone articles
export const gamingArticles = pgTable(
  'gaming_articles',
  {
    id: serial('id').primaryKey(),
    title: text('title').notNull(),
    slug: text('slug').notNull().unique(),
    description: text('description').notNull(),
    content: text('content').notNull(),
    coverImage: text('cover_image').default(''),
    galleryJson: text('gallery_json').notNull().default('[]'),
    category: text('category').notNull().default('Gaming News'),
    tags: text('tags').notNull().default(''),
    author: text('author').notNull().default('RENZU Gaming Desk'),
    externalUrl: text('external_url').default(''),
    downloadUrl: text('download_url').default(''),
    mediaFileId: integer('media_file_id').references(() => mediaFiles.id, { onDelete: 'set null' }),
    downloadButtonText: text('download_button_text').notNull().default(''),
    ctaLabel: text('cta_label').notNull().default('VISIT OFFICIAL WEBSITE'),
    secondaryCtaLabel: text('secondary_cta_label').default(''),
    secondaryCtaUrl: text('secondary_cta_url').default(''),
    customCreatorsJson: text('custom_creators_json').notNull().default('[]'),
    status: text('status').notNull().default('published'),
    featured: boolean('featured').notNull().default(false),
    isSample: boolean('is_sample').notNull().default(false),
    readingTimeMinutes: integer('reading_time_minutes').notNull().default(5),
    translationsJson: text('translations_json').notNull().default('{}'),
    publishedAt: timestamp('published_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_gaming_status_published').on(table.status, table.publishedAt),
    index('idx_gaming_category').on(table.category),
  ]
);

// AI Prompt categories
export const aiCategories = pgTable('ai_categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  sortOrder: integer('sort_order').notNull().default(0),
  translationsJson: text('translations_json').notNull().default('{}'),
});

// Manually manageable AI Tools catalog (icons hosted on Cloudflare R2 or built-in vector fallback)
export const aiTools = pgTable(
  'ai_tools',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    iconUrl: text('icon_url').notNull().default(''),
    accentColor: text('accent_color').notNull().default('#FF2020'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_ai_tools_order').on(table.sortOrder),
    check('ai_tools_name_non_empty', sql`length(trim(${table.name})) > 0`),
    check('ai_tools_slug_non_empty', sql`length(trim(${table.slug})) > 0`),
  ]
);

// AI Prompt library entries
export const aiPrompts = pgTable(
  'ai_prompts',
  {
    id: serial('id').primaryKey(),
    title: text('title').notNull(),
    slug: text('slug').notNull().unique(),
    description: text('description').notNull(),
    previewImage: text('preview_image').default(''),
    promptText: text('prompt_text').notNull(),
    negativePrompt: text('negative_prompt').default(''),
    recommendedSettings: text('recommended_settings').default(''),
    referenceImagesJson: text('reference_images_json').notNull().default('[]'),
    category: text('category').notNull().default('AI Photography'),
    modelBadge: text('model_badge').notNull().default('GEMINI'),
    aiToolsJson: text('ai_tools_json').notNull().default('[]'),
    aiToolUrl: text('ai_tool_url').default(''),
    tags: text('tags').notNull().default(''),
    status: text('status').notNull().default('published'),
    featured: boolean('featured').notNull().default(false),
    isSample: boolean('is_sample').notNull().default(false),
    translationsJson: text('translations_json').notNull().default('{}'),
    publishedAt: timestamp('published_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_prompts_status_published').on(table.status, table.publishedAt),
    index('idx_prompts_category').on(table.category),
    index('idx_prompts_model').on(table.modelBadge),
  ]
);

// Project categories
export const projectCategories = pgTable('project_categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  sortOrder: integer('sort_order').notNull().default(0),
  translationsJson: text('translations_json').notNull().default('{}'),
});

// Media & downloadable file metadata in PostgreSQL (binary objects live in S3/R2 object storage)
export const mediaFiles = pgTable(
  'media_files',
  {
    id: serial('id').primaryKey(),
    filename: text('filename').notNull(),
    originalName: text('original_name').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    folder: text('folder').notNull().default('general'),
    storageProvider: text('storage_provider').notNull().default('legacy_db'), // s3 | external | legacy_db
    objectKey: text('object_key').notNull().default(''),
    publicUrl: text('public_url').notNull().default(''),
    dataBase64: text('data_base64').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_media_folder_created').on(table.folder, table.createdAt)]
);

// Projects & software showcase
export const projects = pgTable(
  'projects',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    shortDescription: text('short_description').notNull(),
    fullDescription: text('full_description').notNull(),
    iconUrl: text('icon_url').default(''),
    previewImage: text('preview_image').default(''),
    screenshotsJson: text('screenshots_json').notNull().default('[]'),
    category: text('category').notNull().default('Web Applications'),
    version: text('version').notNull().default('1.0.0'),
    platformBadge: text('platform_badge').notNull().default('WEB'),
    supportedPlatforms: text('supported_platforms').notNull().default('Web, Windows, macOS'),
    fileSize: text('file_size').notNull().default('N/A'),
    featuresJson: text('features_json').notNull().default('[]'),
    changelog: text('changelog').default(''),
    systemRequirements: text('system_requirements').default(''),
    downloadUrl: text('download_url').default(''),
    mediaFileId: integer('media_file_id').references(() => mediaFiles.id, { onDelete: 'set null' }),
    downloadButtonText: text('download_button_text').notNull().default(''),
    githubUrl: text('github_url').default(''),
    showGithub: boolean('show_github').notNull().default(true),
    verified: boolean('verified').notNull().default(true),
    creatorId: integer('creator_id').references(() => creators.id, { onDelete: 'set null' }),
    customCreatorsJson: text('custom_creators_json').notNull().default('[]'),
    websiteUrl: text('website_url').default(''),
    docsUrl: text('docs_url').default(''),
    status: text('status').notNull().default('published'),
    featured: boolean('featured').notNull().default(false),
    isSample: boolean('is_sample').notNull().default(false),
    translationsJson: text('translations_json').notNull().default('{}'),
    releaseDate: timestamp('release_date').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_projects_status_release').on(table.status, table.releaseDate),
    index('idx_projects_category').on(table.category),
  ]
);

// Creators / Team profiles
export const creators = pgTable(
  'creators',
  {
    id: serial('id').primaryKey(),
    fullName: text('full_name').notNull(),
    roleTitle: text('role_title').notNull(),
    bio: text('bio').notNull(),
    avatarUrl: text('avatar_url').default(''),
    portfolioUrl: text('portfolio_url').default(''),
    socialLinksJson: text('social_links_json').notNull().default('{}'),
    sortOrder: integer('sort_order').notNull().default(0),
    visible: boolean('visible').notNull().default(true),
    verified: boolean('verified').notNull().default(true),
    isSample: boolean('is_sample').notNull().default(false),
    translationsJson: text('translations_json').notNull().default('{}'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_creators_visible_order').on(table.visible, table.sortOrder)]
);

// Social media links
export const socialLinks = pgTable('social_links', {
  id: serial('id').primaryKey(),
  platform: text('platform').notNull().unique(), // facebook, instagram, x, youtube, discord
  label: text('label').notNull(),
  url: text('url').notNull().default(''),
  visible: boolean('visible').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  translationsJson: text('translations_json').notNull().default('{}'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Admin activity audit log
export const activityLogs = pgTable(
  'activity_logs',
  {
    id: serial('id').primaryKey(),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityTitle: text('entity_title').notNull(),
    actor: text('actor').notNull().default('Administrator'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_activity_logs_created').on(table.createdAt)]
);
