import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { eq } from 'drizzle-orm';
import { validateRuntimeEnv } from './config.ts';
import { closePool, db } from './index.ts';
import {
  aiCategories,
  aiPrompts,
  creators,
  gamingArticles,
  gamingCategories,
  homepageSections,
  newsArticles,
  newsCategories,
  projectCategories,
  projects,
  siteSettings,
  socialLinks,
} from './schema.ts';
import { estimateReadingTime, sanitizeSafeUrl, slugify } from '../lib/security.ts';

/**
 * Safe, idempotent JSON-to-PostgreSQL content importer.
 * Usage: npm run db:import-json -- ./path/to/legacy-renzu-export.json
 *
 * Preserves slugs, images, URLs, categories, publication status, and timestamps
 * while preventing duplicate inserts via upsert/onConflict rules.
 */
async function importJsonBackup(inputPath: string) {
  const resolved = path.resolve(process.cwd(), inputPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`JSON file not found at: ${resolved}`);
  }

  const raw = fs.readFileSync(resolved, 'utf8');
  const data = JSON.parse(raw) as Record<string, any>;
  const summary: Record<string, number> = {};

  await db.transaction(async (tx) => {
    // 1. Site Settings
    if (data.settings && typeof data.settings === 'object') {
      const s = data.settings;
      const existing = await tx.select().from(siteSettings).limit(1);
      const payload = {
        siteTitle: String(s.siteTitle || 'RENZU').slice(0, 100),
        siteTagline: String(s.siteTagline || '').slice(0, 200),
        siteDescription: String(s.siteDescription || '').slice(0, 500),
        logoText: String(s.logoText || 'RENZU').slice(0, 40),
        logoUrl: sanitizeSafeUrl(s.logoUrl),
        faviconUrl: sanitizeSafeUrl(s.faviconUrl),
        primaryColor: /^#[0-9a-fA-F]{6}$/.test(s.primaryColor || '') ? s.primaryColor : '#FF2020',
        secondaryColor: /^#[0-9a-fA-F]{6}$/.test(s.secondaryColor || '') ? s.secondaryColor : '#8B0000',
        footerText: String(s.footerText || '© 2026 RENZU. All Rights Reserved.').slice(0, 200),
        contactEmail: String(s.contactEmail || '').slice(0, 150),
        contactUrl: sanitizeSafeUrl(s.contactUrl),
        seoKeywords: String(s.seoKeywords || '').slice(0, 400),
        privacyPolicy: String(s.privacyPolicy || '').slice(0, 8000),
        termsOfService: String(s.termsOfService || '').slice(0, 8000),
        updatedAt: new Date(),
      };
      if (existing[0]) {
        await tx.update(siteSettings).set(payload).where(eq(siteSettings.id, existing[0].id));
      } else {
        await tx.insert(siteSettings).values(payload);
      }
      summary.site_settings = 1;
    }

    // 2. Homepage Sections
    if (Array.isArray(data.sections)) {
      let count = 0;
      for (let i = 0; i < data.sections.length; i++) {
        const sec = data.sections[i];
        if (!sec?.sectionKey) continue;
        const configJson =
          typeof sec.configJson === 'string'
            ? sec.configJson
            : JSON.stringify(sec.config || {});
        await tx
          .insert(homepageSections)
          .values({
            sectionKey: String(sec.sectionKey),
            title: String(sec.title || ''),
            subtitle: String(sec.subtitle || ''),
            description: String(sec.description || ''),
            visible: sec.visible !== false,
            sortOrder: Number.isFinite(Number(sec.sortOrder)) ? Number(sec.sortOrder) : i,
            configJson,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: homepageSections.sectionKey,
            set: {
              title: String(sec.title || ''),
              subtitle: String(sec.subtitle || ''),
              description: String(sec.description || ''),
              visible: sec.visible !== false,
              sortOrder: Number.isFinite(Number(sec.sortOrder)) ? Number(sec.sortOrder) : i,
              configJson,
              updatedAt: new Date(),
            },
          });
        count++;
      }
      summary.homepage_sections = count;
    }

    // 3. Categories
    const importCats = async (list: unknown, table: any, key: string) => {
      if (!Array.isArray(list)) return;
      let count = 0;
      for (let i = 0; i < list.length; i++) {
        const entry = list[i];
        const name = typeof entry === 'string' ? entry.trim() : String(entry?.name || '').trim();
        if (!name) continue;
        await tx
          .insert(table)
          .values({
            name,
            slug: slugify(typeof entry === 'object' && entry?.slug ? entry.slug : name),
            sortOrder: typeof entry === 'object' && Number.isFinite(Number(entry.sortOrder)) ? Number(entry.sortOrder) : i,
          })
          .onConflictDoNothing();
        count++;
      }
      summary[key] = count;
    };

    await importCats(data.newsCategories, newsCategories, 'news_categories');
    await importCats(data.gamingCategories, gamingCategories, 'gaming_categories');
    await importCats(data.aiCategories, aiCategories, 'ai_categories');
    await importCats(data.projectCategories, projectCategories, 'project_categories');

    // 4. News Articles
    if (Array.isArray(data.news)) {
      let count = 0;
      for (const item of data.news) {
        const title = String(item?.title || '').trim();
        if (!title) continue;
        const slug = slugify(String(item.slug || title));
        const content = String(item.content || item.excerpt || '');
        await tx
          .insert(newsArticles)
          .values({
            title,
            slug,
            excerpt: String(item.excerpt || content.slice(0, 180)),
            content,
            coverImage: sanitizeSafeUrl(item.coverImage),
            category: String(item.category || 'Gaming News'),
            tags: String(item.tags || ''),
            author: String(item.author || 'RENZU Editorial'),
            status: item.status === 'draft' || item.status === 'archived' ? item.status : 'published',
            featured: Boolean(item.featured),
            isSample: Boolean(item.isSample),
            readingTimeMinutes: Number(item.readingTimeMinutes) || estimateReadingTime(content),
            publishedAt: item.publishedAt ? new Date(item.publishedAt) : new Date(),
          })
          .onConflictDoNothing();
        count++;
      }
      summary.news_articles = count;
    }

    // 5. Gaming Articles
    if (Array.isArray(data.gaming)) {
      let count = 0;
      for (const item of data.gaming) {
        const title = String(item?.title || '').trim();
        if (!title) continue;
        const slug = slugify(String(item.slug || title));
        const content = String(item.content || item.description || '');
        await tx
          .insert(gamingArticles)
          .values({
            title,
            slug,
            description: String(item.description || ''),
            content,
            coverImage: sanitizeSafeUrl(item.coverImage),
            galleryJson: typeof item.galleryJson === 'string' ? item.galleryJson : JSON.stringify(item.gallery || []),
            category: String(item.category || 'Gaming News'),
            tags: String(item.tags || ''),
            author: String(item.author || 'RENZU Gaming Desk'),
            externalUrl: sanitizeSafeUrl(item.externalUrl),
            downloadUrl: sanitizeSafeUrl(item.downloadUrl),
            ctaLabel: String(item.ctaLabel || 'VISIT OFFICIAL WEBSITE').slice(0, 40),
            secondaryCtaLabel: String(item.secondaryCtaLabel || '').slice(0, 40),
            secondaryCtaUrl: sanitizeSafeUrl(item.secondaryCtaUrl),
            status: item.status === 'draft' || item.status === 'archived' ? item.status : 'published',
            featured: Boolean(item.featured),
            isSample: Boolean(item.isSample),
            readingTimeMinutes: Number(item.readingTimeMinutes) || estimateReadingTime(content),
            publishedAt: item.publishedAt ? new Date(item.publishedAt) : new Date(),
          })
          .onConflictDoNothing();
        count++;
      }
      summary.gaming_articles = count;
    }

    // 6. AI Prompts
    if (Array.isArray(data.prompts)) {
      let count = 0;
      for (const item of data.prompts) {
        const title = String(item?.title || '').trim();
        const promptText = String(item?.promptText || '').trim();
        if (!title || !promptText) continue;
        const slug = slugify(String(item.slug || title));
        await tx
          .insert(aiPrompts)
          .values({
            title,
            slug,
            description: String(item.description || ''),
            previewImage: sanitizeSafeUrl(item.previewImage),
            promptText,
            negativePrompt: String(item.negativePrompt || ''),
            recommendedSettings: String(item.recommendedSettings || ''),
            referenceImagesJson:
              typeof item.referenceImagesJson === 'string'
                ? item.referenceImagesJson
                : JSON.stringify(item.referenceImages || []),
            category: String(item.category || 'AI Photography'),
            modelBadge: String(item.modelBadge || 'GEMINI').toUpperCase().slice(0, 32),
            aiToolUrl: sanitizeSafeUrl(item.aiToolUrl),
            tags: String(item.tags || ''),
            status: item.status === 'draft' || item.status === 'archived' ? item.status : 'published',
            featured: Boolean(item.featured),
            isSample: Boolean(item.isSample),
            publishedAt: item.publishedAt ? new Date(item.publishedAt) : new Date(),
          })
          .onConflictDoNothing();
        count++;
      }
      summary.ai_prompts = count;
    }

    // 7. Projects
    if (Array.isArray(data.projects)) {
      let count = 0;
      for (const item of data.projects) {
        const name = String(item?.name || '').trim();
        if (!name) continue;
        const slug = slugify(String(item.slug || name));
        await tx
          .insert(projects)
          .values({
            name,
            slug,
            shortDescription: String(item.shortDescription || ''),
            fullDescription: String(item.fullDescription || ''),
            iconUrl: sanitizeSafeUrl(item.iconUrl),
            previewImage: sanitizeSafeUrl(item.previewImage),
            screenshotsJson:
              typeof item.screenshotsJson === 'string'
                ? item.screenshotsJson
                : JSON.stringify(item.screenshots || []),
            category: String(item.category || 'Web Applications'),
            version: String(item.version || '1.0.0').slice(0, 32),
            platformBadge: String(item.platformBadge || 'WEB').toUpperCase().slice(0, 32),
            supportedPlatforms: String(item.supportedPlatforms || 'Web'),
            fileSize: String(item.fileSize || 'N/A').slice(0, 40),
            featuresJson:
              typeof item.featuresJson === 'string'
                ? item.featuresJson
                : JSON.stringify(item.features || []),
            changelog: String(item.changelog || ''),
            systemRequirements: String(item.systemRequirements || ''),
            downloadUrl: sanitizeSafeUrl(item.downloadUrl),
            githubUrl: sanitizeSafeUrl(item.githubUrl),
            websiteUrl: sanitizeSafeUrl(item.websiteUrl),
            docsUrl: sanitizeSafeUrl(item.docsUrl),
            status: item.status === 'draft' || item.status === 'archived' ? item.status : 'published',
            featured: Boolean(item.featured),
            isSample: Boolean(item.isSample),
            releaseDate: item.releaseDate ? new Date(item.releaseDate) : new Date(),
          })
          .onConflictDoNothing();
        count++;
      }
      summary.projects = count;
    }

    // 8. Creators
    if (Array.isArray(data.creators)) {
      const existingCreators = await tx.select({ fullName: creators.fullName }).from(creators);
      const existingNames = new Set(existingCreators.map((c) => c.fullName.toLowerCase()));
      let count = 0;
      for (let i = 0; i < data.creators.length; i++) {
        const item = data.creators[i];
        const fullName = String(item?.fullName || '').trim();
        if (!fullName || existingNames.has(fullName.toLowerCase())) continue;
        await tx.insert(creators).values({
          fullName,
          roleTitle: String(item.roleTitle || 'Creator'),
          bio: String(item.bio || ''),
          avatarUrl: sanitizeSafeUrl(item.avatarUrl),
          portfolioUrl: sanitizeSafeUrl(item.portfolioUrl),
          socialLinksJson:
            typeof item.socialLinksJson === 'string'
              ? item.socialLinksJson
              : JSON.stringify(item.socialLinks || {}),
          sortOrder: Number.isFinite(Number(item.sortOrder)) ? Number(item.sortOrder) : i,
          visible: item.visible !== false,
          isSample: Boolean(item.isSample),
        });
        existingNames.add(fullName.toLowerCase());
        count++;
      }
      summary.creators = count;
    }

    // 9. Social Links
    if (Array.isArray(data.socialLinks)) {
      let count = 0;
      for (let i = 0; i < data.socialLinks.length; i++) {
        const l = data.socialLinks[i];
        if (!l?.platform) continue;
        await tx
          .insert(socialLinks)
          .values({
            platform: String(l.platform).toLowerCase(),
            label: String(l.label || l.platform),
            url: sanitizeSafeUrl(l.url),
            visible: l.visible !== false,
            sortOrder: i,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: socialLinks.platform,
            set: {
              label: String(l.label || l.platform),
              url: sanitizeSafeUrl(l.url),
              visible: l.visible !== false,
              sortOrder: i,
              updatedAt: new Date(),
            },
          });
        count++;
      }
      summary.social_links = count;
    }
  });

  return summary;
}

async function main() {
  const fileArg = process.argv[2];
  if (!fileArg) {
    console.error('Usage: npm run db:import-json -- <path-to-renzu-content.json>');
    process.exitCode = 1;
    return;
  }
  const dbConfig = validateRuntimeEnv();
  const hostDisplay = dbConfig.host.startsWith('/') ? 'Unix socket' : dbConfig.host;
  console.log(`[RENZU Import] Target PostgreSQL: ${hostDisplay}/${dbConfig.database} (${dbConfig.provider})`);
  const summary = await importJsonBackup(fileArg);
  console.log('[RENZU Import] Completed transaction successfully:', summary);
}

main()
  .catch((err) => {
    console.error('[RENZU Import] Failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
