export type SupportedLanguage = 'en' | 'ar' | 'fr';

export type LocalizedTranslations<T extends Record<string, any> = Record<string, any>> = {
  ar?: Partial<T>;
  fr?: Partial<T>;
};

export type SiteMode = 'live' | 'launch' | 'maintenance';

export interface VisiblePagesConfig {
  gaming: boolean;
  aiPrompts: boolean;
  projects: boolean;
  news: boolean;
}

export interface SiteSettings {
  id: number;
  siteTitle: string;
  siteTagline: string;
  siteDescription: string;
  logoText: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor?: string;
  surfaceColor?: string;
  textColor?: string;
  visiblePagesJson?: string;
  siteMode?: SiteMode;
  footerText: string;
  contactEmail: string;
  contactUrl: string | null;
  seoTitle?: string;
  seoKeywords: string;
  seoOgImageUrl?: string;
  seoCanonicalUrl?: string;
  seoTwitterHandle?: string;
  seoRobots?: string;
  privacyPolicy: string;
  termsOfService: string;
  defaultLanguage?: SupportedLanguage;
  downloadButtonText?: string;
  translationsJson?: string;
  updatedAt?: string;
}

export interface HomepageSection {
  id: number;
  sectionKey: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  visible: boolean;
  sortOrder: number;
  configJson: string;
  translationsJson?: string;
}

export interface NewsArticle {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverImage: string | null;
  category: string;
  tags: string;
  author: string;
  status: 'draft' | 'published' | 'archived';
  featured: boolean;
  isSample: boolean;
  readingTimeMinutes: number;
  translationsJson?: string;
  publishedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryItem {
  id: number;
  name: string;
  slug: string;
  sortOrder: number;
  translationsJson?: string;
}

export interface CustomCreatorEntry {
  id: string;
  name: string;
  avatarUrl: string;
  role?: string;
}

export interface AiToolItem {
  id: number;
  slug: string;
  name: string;
  iconUrl: string;
  accentColor: string;
  sortOrder: number;
}

export interface GamingArticle {
  id: number;
  title: string;
  slug: string;
  description: string;
  content: string;
  coverImage: string | null;
  galleryJson: string;
  category: string;
  tags: string;
  author: string;
  externalUrl: string | null;
  downloadUrl: string | null;
  mediaFileId: number | null;
  downloadButtonText?: string;
  ctaLabel: string;
  secondaryCtaLabel: string | null;
  secondaryCtaUrl: string | null;
  customCreatorsJson?: string;
  status: 'draft' | 'published' | 'archived';
  featured: boolean;
  isSample: boolean;
  readingTimeMinutes: number;
  translationsJson?: string;
  publishedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiPrompt {
  id: number;
  title: string;
  slug: string;
  description: string;
  previewImage: string | null;
  promptText: string;
  negativePrompt: string | null;
  recommendedSettings: string | null;
  referenceImagesJson: string;
  category: string;
  modelBadge: string;
  aiToolsJson?: string;
  aiToolUrl: string | null;
  tags: string;
  status: 'draft' | 'published' | 'archived';
  featured: boolean;
  isSample: boolean;
  translationsJson?: string;
  publishedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectItem {
  id: number;
  name: string;
  slug: string;
  shortDescription: string;
  fullDescription: string;
  iconUrl: string | null;
  previewImage: string | null;
  screenshotsJson: string;
  category: string;
  version: string;
  platformBadge: string;
  supportedPlatforms: string;
  fileSize: string;
  featuresJson: string;
  changelog: string | null;
  systemRequirements: string | null;
  downloadUrl: string | null;
  mediaFileId: number | null;
  downloadButtonText?: string;
  githubUrl: string | null;
  showGithub: boolean;
  verified: boolean;
  creatorId: number | null;
  customCreatorsJson?: string;
  websiteUrl: string | null;
  docsUrl: string | null;
  status: 'draft' | 'published' | 'archived';
  featured: boolean;
  isSample: boolean;
  translationsJson?: string;
  releaseDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreatorProfile {
  id: number;
  fullName: string;
  roleTitle: string;
  bio: string;
  avatarUrl: string | null;
  portfolioUrl: string | null;
  socialLinksJson: string;
  sortOrder: number;
  visible: boolean;
  verified: boolean;
  isSample: boolean;
  translationsJson?: string;
}

export interface SocialLinkItem {
  id: number;
  platform: string;
  label: string;
  url: string;
  visible: boolean;
  sortOrder: number;
  translationsJson?: string;
}

export interface ObjectStorageStatus {
  configured: boolean;
  provider: 's3';
  bucket: string | null;
  region: string | null;
  endpointConfigured: boolean;
  publicBaseUrlConfigured: boolean;
  missingVars: string[];
}

export interface MediaFileItem {
  id: number;
  filename: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  folder: string;
  storageProvider?: string;
  objectKey?: string;
  publicUrl?: string;
  createdAt: string;
  url: string;
  downloadUrl: string;
  isImage: boolean;
}

export interface ActivityLogItem {
  id: number;
  action: string;
  entityType: string;
  entityTitle: string;
  actor: string;
  createdAt: string;
}

export interface PublicBootstrapData {
  settings: SiteSettings | null;
  sections: HomepageSection[];
  socialLinks: SocialLinkItem[];
  latestNews: NewsArticle[];
  creators: CreatorProfile[];
  projects?: ProjectItem[];
  aiTools?: AiToolItem[];
}

export interface GlobalSearchResults {
  news: NewsArticle[];
  gaming: GamingArticle[];
  prompts: AiPrompt[];
  projects: ProjectItem[];
}

export interface AdminAccessTokenItem {
  id: number;
  label: string;
  memberName: string;
  isHeadAdmin: boolean;
  tokenHint: string;
  canAccessControl: boolean;
  canAccessPreview: boolean;
  active: boolean;
  lastUsedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface AdminActiveSessionItem {
  sessionId: string;
  actor: string;
  memberName: string;
  isHeadAdmin: boolean;
  tokenId: number | null;
  authMethod: string;
  canAccessControl: boolean;
  canAccessPreview: boolean;
  ipAddress: string;
  userAgent: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface EarlyAccessTokenItem {
  id: number;
  testerName: string;
  note: string;
  tokenHint: string;
  active: boolean;
  expiresAt: string;
  lastUsedAt: string | null;
  usageCount: number;
  createdBy: string;
  createdAt: string;
}

export interface EarlyAccessSessionItem {
  sessionId: string;
  tokenId: number;
  testerName: string;
  tokenHint: string;
  userAgent: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
}
