import type {
  AiPrompt,
  CategoryItem,
  CreatorProfile,
  GamingArticle,
  HomepageSection,
  NewsArticle,
  ProjectItem,
  PublicBootstrapData,
  SiteSettings,
  SocialLinkItem,
  SupportedLanguage,
} from '../types/renzu';

export interface LanguageOption {
  code: SupportedLanguage;
  shortLabel: string;
  nativeLabel: string;
  dir: 'ltr' | 'rtl';
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en', shortLabel: 'EN', nativeLabel: 'English', dir: 'ltr' },
  { code: 'ar', shortLabel: 'AR', nativeLabel: 'العربية', dir: 'ltr' },
  { code: 'fr', shortLabel: 'FR', nativeLabel: 'Français', dir: 'ltr' },
];

export const LANGUAGE_STORAGE_KEY = 'renzu_language';
export const LANGUAGE_COOKIE_NAME = 'renzu_lang';

export function isSupportedLanguage(value: unknown): value is SupportedLanguage {
  return value === 'en' || value === 'ar' || value === 'fr';
}

export function getLanguageDir(_lang: SupportedLanguage): 'ltr' | 'rtl' {
  return 'ltr';
}

export function formatLocalizedDate(dateInput?: string | Date | null, lang: SupportedLanguage = 'en'): string {
  if (!dateInput) return '';
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return '';
  const locale = lang === 'ar' ? 'ar' : lang === 'fr' ? 'fr-FR' : 'en-US';
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
}

export function parseTranslations(raw?: string | null): {
  ar: Record<string, any>;
  fr: Record<string, any>;
} {
  if (!raw) return { ar: {}, fr: {} };
  try {
    const parsed = JSON.parse(raw);
    return {
      ar: parsed && typeof parsed.ar === 'object' && parsed.ar ? parsed.ar : {},
      fr: parsed && typeof parsed.fr === 'object' && parsed.fr ? parsed.fr : {},
    };
  } catch {
    return { ar: {}, fr: {} };
  }
}

function pickLocalizedString(
  base: string | null | undefined,
  tr: Record<string, any>,
  key: string
): string {
  const candidate = tr[key];
  if (typeof candidate === 'string' && candidate.trim().length > 0) {
    return candidate;
  }
  return base || '';
}

export function localizeSettings(
  settings: SiteSettings | null,
  lang: SupportedLanguage
): SiteSettings | null {
  if (!settings || lang === 'en') return settings;
  const tr = parseTranslations(settings.translationsJson)[lang];
  if (!tr || Object.keys(tr).length === 0) return settings;
  return {
    ...settings,
    siteTitle: pickLocalizedString(settings.siteTitle, tr, 'siteTitle'),
    siteTagline: pickLocalizedString(settings.siteTagline, tr, 'siteTagline'),
    siteDescription: pickLocalizedString(settings.siteDescription, tr, 'siteDescription'),
    footerText: pickLocalizedString(settings.footerText, tr, 'footerText'),
    seoKeywords: pickLocalizedString(settings.seoKeywords, tr, 'seoKeywords'),
    privacyPolicy: pickLocalizedString(settings.privacyPolicy, tr, 'privacyPolicy'),
    termsOfService: pickLocalizedString(settings.termsOfService, tr, 'termsOfService'),
    downloadButtonText: pickLocalizedString(settings.downloadButtonText, tr, 'downloadButtonText'),
  };
}

export function localizeSection(
  section: HomepageSection,
  lang: SupportedLanguage
): HomepageSection {
  if (lang === 'en') return section;
  const tr = parseTranslations(section.translationsJson)[lang];
  if (!tr || Object.keys(tr).length === 0) return section;

  let mergedConfigJson = section.configJson;
  if (tr.config && typeof tr.config === 'object') {
    try {
      const baseCfg = JSON.parse(section.configJson || '{}');
      const trCfg = tr.config as Record<string, any>;
      const merged: Record<string, any> = { ...baseCfg };
      for (const [k, v] of Object.entries(trCfg)) {
        if (k === 'cards' && Array.isArray(v) && v.length > 0) {
          const baseCards = Array.isArray(baseCfg.cards) ? baseCfg.cards : [];
          merged.cards = v.map((card: any, idx: number) => ({
            ...(baseCards[idx] || {}),
            ...(card || {}),
          }));
        } else if (typeof v === 'string' && v.trim()) {
          merged[k] = v;
        }
      }
      mergedConfigJson = JSON.stringify(merged);
    } catch {
      // keep base configJson on parse error
    }
  }

  return {
    ...section,
    title: pickLocalizedString(section.title, tr, 'title'),
    subtitle: pickLocalizedString(section.subtitle, tr, 'subtitle'),
    description: pickLocalizedString(section.description, tr, 'description'),
    configJson: mergedConfigJson,
  };
}

export function localizeCategoryName(cat: CategoryItem, lang: SupportedLanguage): string {
  if (lang === 'en') return cat.name;
  const tr = parseTranslations(cat.translationsJson)[lang];
  return pickLocalizedString(cat.name, tr, 'name');
}

export function localizeNewsArticle(article: NewsArticle, lang: SupportedLanguage): NewsArticle {
  if (lang === 'en') return article;
  const tr = parseTranslations(article.translationsJson)[lang];
  if (!tr || Object.keys(tr).length === 0) return article;
  return {
    ...article,
    title: pickLocalizedString(article.title, tr, 'title'),
    excerpt: pickLocalizedString(article.excerpt, tr, 'excerpt'),
    content: pickLocalizedString(article.content, tr, 'content'),
    category: pickLocalizedString(article.category, tr, 'category'),
    tags: pickLocalizedString(article.tags, tr, 'tags'),
  };
}

export function localizeGamingArticle(
  article: GamingArticle,
  lang: SupportedLanguage
): GamingArticle {
  if (lang === 'en') return article;
  const tr = parseTranslations(article.translationsJson)[lang];
  if (!tr || Object.keys(tr).length === 0) return article;
  return {
    ...article,
    title: pickLocalizedString(article.title, tr, 'title'),
    description: pickLocalizedString(article.description, tr, 'description'),
    content: pickLocalizedString(article.content, tr, 'content'),
    category: pickLocalizedString(article.category, tr, 'category'),
    ctaLabel: pickLocalizedString(article.ctaLabel, tr, 'ctaLabel'),
    secondaryCtaLabel: pickLocalizedString(article.secondaryCtaLabel, tr, 'secondaryCtaLabel'),
    downloadButtonText: pickLocalizedString(article.downloadButtonText, tr, 'downloadButtonText'),
    tags: pickLocalizedString(article.tags, tr, 'tags'),
  };
}

export function localizeAiPrompt(prompt: AiPrompt, lang: SupportedLanguage): AiPrompt {
  if (lang === 'en') return prompt;
  const tr = parseTranslations(prompt.translationsJson)[lang];
  if (!tr || Object.keys(tr).length === 0) return prompt;
  return {
    ...prompt,
    title: pickLocalizedString(prompt.title, tr, 'title'),
    description: pickLocalizedString(prompt.description, tr, 'description'),
    promptText: pickLocalizedString(prompt.promptText, tr, 'promptText'),
    negativePrompt: pickLocalizedString(prompt.negativePrompt, tr, 'negativePrompt'),
    recommendedSettings: pickLocalizedString(prompt.recommendedSettings, tr, 'recommendedSettings'),
    category: pickLocalizedString(prompt.category, tr, 'category'),
    tags: pickLocalizedString(prompt.tags, tr, 'tags'),
  };
}

export function localizeProject(project: ProjectItem, lang: SupportedLanguage): ProjectItem {
  if (lang === 'en') return project;
  const tr = parseTranslations(project.translationsJson)[lang];
  if (!tr || Object.keys(tr).length === 0) return project;

  let localizedFeaturesJson = project.featuresJson;
  if (Array.isArray(tr.features) && tr.features.length > 0) {
    localizedFeaturesJson = JSON.stringify(tr.features);
  }

  return {
    ...project,
    name: pickLocalizedString(project.name, tr, 'name'),
    shortDescription: pickLocalizedString(project.shortDescription, tr, 'shortDescription'),
    fullDescription: pickLocalizedString(project.fullDescription, tr, 'fullDescription'),
    category: pickLocalizedString(project.category, tr, 'category'),
    featuresJson: localizedFeaturesJson,
    changelog: pickLocalizedString(project.changelog, tr, 'changelog'),
    systemRequirements: pickLocalizedString(project.systemRequirements, tr, 'systemRequirements'),
    downloadButtonText: pickLocalizedString(project.downloadButtonText, tr, 'downloadButtonText'),
  };
}

export function resolveDownloadButtonText(
  itemButtonText: string | null | undefined,
  globalButtonText: string | null | undefined,
  fallbackText: string,
  lang: SupportedLanguage
): string {
  const customItem = (itemButtonText || '').trim();
  if (customItem) return customItem;

  const customGlobal = (globalButtonText || '').trim();
  if (customGlobal) {
    if (lang === 'en' || customGlobal.toUpperCase() !== 'DOWNLOAD NOW') {
      return customGlobal;
    }
  }
  return fallbackText;
}

export function localizeCreator(creator: CreatorProfile, lang: SupportedLanguage): CreatorProfile {
  if (lang === 'en') return creator;
  const tr = parseTranslations(creator.translationsJson)[lang];
  if (!tr || Object.keys(tr).length === 0) return creator;
  return {
    ...creator,
    fullName: pickLocalizedString(creator.fullName, tr, 'fullName'),
    roleTitle: pickLocalizedString(creator.roleTitle, tr, 'roleTitle'),
    bio: pickLocalizedString(creator.bio, tr, 'bio'),
  };
}

export function localizeSocialLink(link: SocialLinkItem, lang: SupportedLanguage): SocialLinkItem {
  if (lang === 'en') return link;
  const tr = parseTranslations(link.translationsJson)[lang];
  if (!tr || Object.keys(tr).length === 0) return link;
  return {
    ...link,
    label: pickLocalizedString(link.label, tr, 'label'),
  };
}

export function localizeBootstrapData(
  data: PublicBootstrapData | null,
  lang: SupportedLanguage
): PublicBootstrapData | null {
  if (!data || lang === 'en') return data;
  return {
    settings: localizeSettings(data.settings, lang),
    sections: data.sections.map((s) => localizeSection(s, lang)),
    socialLinks: data.socialLinks.map((sl) => localizeSocialLink(sl, lang)),
    latestNews: data.latestNews.map((n) => localizeNewsArticle(n, lang)),
    creators: data.creators.map((c) => localizeCreator(c, lang)),
    projects: (data.projects || []).map((p) => localizeProject(p, lang)),
    aiTools: data.aiTools || [],
  };
}

export const UI_COPY = {
  en: {
    nav: {
      home: 'HOME',
      news: 'NEWS',
      gaming: 'GAMING',
      aiPrompts: 'AI PROMPTS',
      projects: 'PROJECTS',
      search: 'Search',
      language: 'Language',
      openMenu: 'Open navigation menu',
      closeMenu: 'Close navigation menu',
    },
    home: {
      unableToLoad: 'Unable to Load RENZU',
      retryConnection: 'Retry Connection',
      scroll: 'SCROLL',
      platformArchitecture: 'PLATFORM ARCHITECTURE',
      gamingZone: 'Gaming Zone',
      aiPromptLibrary: 'AI Prompt Library',
      latestEditorial: 'LATEST EDITORIAL',
      viewAllNews: 'VIEW ALL NEWS',
      readArticle: 'READ ARTICLE',
      noNewsYet: 'No published news articles yet.',
      theTeam: 'THE TEAM',
      teamMember: 'Team Member',
      teamMembers: 'Team Members',
      noCreatorsYet: 'Team profiles can be added and reordered in the Creators section of RENZU Control.',
      teamProjects: 'PROJECTS',
      verified: 'Verified',
      builtBy: 'Created by',
      visitPortfolio: 'Portfolio',
      connect: 'CONNECT',
      followChannel: 'FOLLOW CHANNEL',
      minRead: 'min read',
    },
    footer: {
      platform: 'PLATFORM',
      resources: 'RESOURCES',
      home: 'Home',
      news: 'News & Updates',
      gaming: 'Gaming Zone',
      aiPrompts: 'AI Prompts',
      projects: 'Projects & Apps',
      privacy: 'Privacy Policy',
      terms: 'Terms of Service',
      contact: 'Contact',
      backToTop: 'Back to top',
      close: 'Close',
      maintenancePreview: 'Status / Maintenance',
    },
    search: {
      placeholder: 'Search news, gaming, AI prompts, projects...',
      searching: 'Searching RENZU...',
      typeToSearch: 'Type at least 2 characters to search across RENZU.',
      noResults: 'No matching results found.',
      news: 'News Articles',
      gaming: 'Gaming Zone',
      prompts: 'AI Prompts',
      projects: 'Projects & Software',
      close: 'Close search',
    },
    pages: {
      all: 'All',
      allModels: 'ALL MODELS',
      featured: 'FEATURED',
      readMore: 'READ MORE',
      openDetails: 'VIEW DETAILS',
      backTo: 'Back to',
      relatedArticles: 'Related Articles',
      relatedPosts: 'More in Gaming',
      relatedPrompts: 'Related Prompts',
      relatedProjects: 'More Projects',
      noItems: 'No published items match your filter.',
      resetFilters: 'Reset Filters',
      newsKicker: 'EDITORIAL FEED',
      newsTitle: 'News & Updates',
      newsSubtitle: 'Latest reports covering gaming technology, AI tools, hardware, and RENZU platform releases.',
      newsSearchPlaceholder: 'Search news articles...',
      gamingKicker: 'RENZU GAMING ZONE',
      gamingTitle: 'Gaming News, Guides & Releases',
      gamingSubtitle: 'Major releases, tactical guides, performance optimization, and hardware benchmarks.',
      gamingSearchPlaceholder: 'Search gaming articles, guides, updates...',
      promptsKicker: 'AI PROMPT STUDIO',
      promptsTitle: 'Curated AI Prompts',
      promptsSubtitle: 'Studio-tested prompts ready to copy with recommended settings and negative prompts.',
      promptsSearchPlaceholder: 'Search prompts, styles, models...',
      copyPrompt: 'COPY PROMPT',
      copied: 'COPIED',
      promptText: 'PROMPT',
      negativePrompt: 'NEGATIVE PROMPT',
      recommendedSettings: 'RECOMMENDED SETTINGS',
      openAiTool: 'OPEN AI TOOL',
      projectsKicker: 'SOFTWARE & TOOLS',
      projectsTitle: 'Projects & Applications',
      projectsSubtitle: 'Downloadable software, web applications, gaming utilities, and creative kits.',
      projectsSearchPlaceholder: 'Search projects, tools, platforms...',
      downloadNow: 'DOWNLOAD NOW',
      visitWebsite: 'VISIT WEBSITE',
      viewGithub: 'GITHUB',
      documentation: 'DOCS',
      keyFeatures: 'Key Features',
      changelog: 'Changelog',
      systemRequirements: 'System Requirements',
      version: 'Version',
      platform: 'Platform',
      fileSize: 'File Size',
      released: 'Released',
      screenshots: 'Screenshots',
      notFoundTitle: 'Page Not Found',
      notFoundText: 'The page you are looking for does not exist or has been moved.',
      returnHome: 'Return Home',
      share: 'Share Link',
      linkCopied: 'Link copied to clipboard.',
    },
    maintenance: {
      kicker: 'Scheduled Platform Update',
      heading: 'We’re Upgrading the Platform',
      lead: 'RENZU is currently undergoing a planned update to refine performance and roll out new improvements. Everything will be back online shortly.',
      refreshStatus: 'Refresh Status',
      returnHome: 'Return Home',
      platformLabel: 'Platform',
      patience: 'Thank you for your patience while we deploy this update.',
    },
    preloader: {
      loading: 'Loading RENZU',
    },
    launch: {
      kicker: 'Official Platform Launch',
      heading: 'A New Era of Gaming, Creativity & Tech Begins Soon',
      lead: 'We are putting the final touches on RENZU. Join our official channels below to get notified the moment the doors open.',
      targetLabel: 'Launch Schedule',
      targetDateDisplay: '23 January 2027 · 21:00 GMT+1',
      days: 'Days',
      hours: 'Hours',
      minutes: 'Minutes',
      seconds: 'Seconds',
      liveTitle: 'RENZU Is Officially Live',
      liveLead: 'The countdown has ended. Welcome to the RENZU platform.',
      enterPlatform: 'Enter RENZU',
      followHeading: 'Follow RENZU Official Channels',
      platformLabel: 'Platform Launch',
      stayConnected: 'Stay connected for launch updates and exclusive drops.',
    },
  },
  ar: {
    nav: {
      home: 'الرئيسية',
      news: 'الأخبار',
      gaming: 'الألعاب',
      aiPrompts: 'أوامر الذكاء',
      projects: 'المشاريع',
      search: 'بحث',
      language: 'اللغة',
      openMenu: 'فتح قائمة التنقل',
      closeMenu: 'إغلاق قائمة التنقل',
    },
    home: {
      unableToLoad: 'تعذر تحميل منصة RENZU',
      retryConnection: 'إعادة المحاولة',
      scroll: 'تصفح للأسفل',
      platformArchitecture: 'بنية المنصة',
      gamingZone: 'منطقة الألعاب',
      aiPromptLibrary: 'مكتبة أوامر الذكاء',
      latestEditorial: 'أحدث المقالات',
      viewAllNews: 'عرض جميع الأخبار',
      readArticle: 'اقرأ المقال',
      noNewsYet: 'لا توجد مقالات منشورة حالياً.',
      theTeam: 'فريق العمل',
      teamMember: 'عضو في الفريق',
      teamMembers: 'أعضاء الفريق',
      noCreatorsYet: 'يمكن إضافة وترتيب ملفات الفريق من قسم المبدعين في لوحة تحكم RENZU.',
      teamProjects: 'المشاريع',
      verified: 'موثق',
      builtBy: 'من تطوير',
      visitPortfolio: 'معرض الأعمال',
      connect: 'تواصل معنا',
      followChannel: 'تابع القناة',
      minRead: 'دقائق قراءة',
    },
    footer: {
      platform: 'المنصة',
      resources: 'الروابط',
      home: 'الرئيسية',
      news: 'الأخبار والتحديثات',
      gaming: 'منطقة الألعاب',
      aiPrompts: 'أوامر الذكاء الاصطناعي',
      projects: 'المشاريع والتطبيقات',
      privacy: 'سياسة الخصوصية',
      terms: 'شروط الاستخدام',
      contact: 'تواصل معنا',
      backToTop: 'العودة للأعلى',
      close: 'إغلاق',
      maintenancePreview: 'صفحة الصيانة',
    },
    search: {
      placeholder: 'ابحث في الأخبار، الألعاب، أوامر الذكاء، المشاريع...',
      searching: 'جارٍ البحث في RENZU...',
      typeToSearch: 'اكتب حرفين على الأقل للبحث في كامل منصة RENZU.',
      noResults: 'لم يتم العثور على نتائج مطابقة.',
      news: 'الأخبار والمقالات',
      gaming: 'منطقة الألعاب',
      prompts: 'أوامر الذكاء الاصطناعي',
      projects: 'المشاريع والبرامج',
      close: 'إغلاق البحث',
    },
    pages: {
      all: 'الكل',
      allModels: 'كل النماذج',
      featured: 'مميز',
      readMore: 'اقرأ المزيد',
      openDetails: 'عرض التفاصيل',
      backTo: 'العودة إلى',
      relatedArticles: 'مقالات ذات صلة',
      relatedPosts: 'المزيد في الألعاب',
      relatedPrompts: 'أوامر مشابهة',
      relatedProjects: 'مشاريع أخرى',
      noItems: 'لا توجد عناصر منشورة تطابق البحث الحالي.',
      resetFilters: 'إعادة ضبط الفلاتر',
      newsKicker: 'النشرة التحريرية',
      newsTitle: 'الأخبار والتحديثات',
      newsSubtitle: 'أحدث التقارير حول تقنيات الألعاب والذكاء الاصطناعي والعتاد وتحديثات منصة RENZU.',
      newsSearchPlaceholder: 'ابحث في المقالات والأخبار...',
      gamingKicker: 'منطقة الألعاب — RENZU',
      gamingTitle: 'أخبار الألعاب والأدلة والإصدارات',
      gamingSubtitle: 'أبرز الإصدارات الجديدة، الأدلة التكتيكية، تحسين الأداء، واختبارات العتاد.',
      gamingSearchPlaceholder: 'ابحث في مقالات الألعاب والتحديثات...',
      promptsKicker: 'استوديو أوامر الذكاء الاصطناعي',
      promptsTitle: 'مكتبة أوامر الذكاء الاصطناعي',
      promptsSubtitle: 'أوامر مجرّبة وجاهزة للنسخ مع الإعدادات الموصى بها والأوامر السلبية.',
      promptsSearchPlaceholder: 'ابحث في الأوامر والنماذج والأنماط...',
      copyPrompt: 'نسخ الأمر',
      copied: 'تم النسخ',
      promptText: 'نص الأمر',
      negativePrompt: 'الأمر السلبي',
      recommendedSettings: 'الإعدادات الموصى بها',
      openAiTool: 'فتح أداة الذكاء الاصطناعي',
      projectsKicker: 'البرامج والأدوات',
      projectsTitle: 'المشاريع والتطبيقات الرقمية',
      projectsSubtitle: 'برامج قابلة للتحميل، تطبيقات ويب، أدوات ألعاب، وحقائب إبداعية.',
      projectsSearchPlaceholder: 'ابحث في المشاريع والأدوات والمنصات...',
      downloadNow: 'تحميل الآن',
      visitWebsite: 'زيارة الموقع',
      viewGithub: 'جيت هاب',
      documentation: 'التوثيق',
      keyFeatures: 'أبرز المميزات',
      changelog: 'سجل التحديثات',
      systemRequirements: 'متطلبات التشغيل',
      version: 'الإصدار',
      platform: 'المنصة',
      fileSize: 'حجم الملف',
      released: 'تاريخ الإصدار',
      screenshots: 'لقطات الشاشة',
      notFoundTitle: 'الصفحة غير موجودة',
      notFoundText: 'الصفحة التي تبحث عنها غير موجودة أو تم نقلها.',
      returnHome: 'العودة للرئيسية',
      share: 'مشاركة الرابط',
      linkCopied: 'تم نسخ الرابط بنجاح.',
    },
    maintenance: {
      kicker: 'تحديث مجدول للمنصة',
      heading: 'نقوم بتطوير وتحديث المنصة حالياً',
      lead: 'تخضع منصة RENZU حالياً لتحديث مجدول لتحسين الأداء وإطلاق مزايا جديدة. سنعود للعمل قريباً.',
      refreshStatus: 'تحديث الحالة',
      returnHome: 'العودة للرئيسية',
      platformLabel: 'منصة',
      patience: 'شكراً لصبركم أثناء نشر هذا التحديث.',
    },
    preloader: {
      loading: 'جارٍ تحميل RENZU',
    },
    launch: {
      kicker: 'الإطلاق الرسمي للمنصة',
      heading: 'حقبة جديدة من الألعاب والإبداع والتكنولوجيا تبدأ قريباً',
      lead: 'نضع اللمسات الأخيرة على منصة RENZU. تابع قنواتنا الرسمية أدناه لتكون أول من يعلم لحظة الإطلاق.',
      targetLabel: 'موعد الإطلاق',
      targetDateDisplay: '23 يناير 2027 · 21:00 GMT+1',
      days: 'أيام',
      hours: 'ساعات',
      minutes: 'دقائق',
      seconds: 'ثوانٍ',
      liveTitle: 'منصة RENZU انطلقت رسمياً',
      liveLead: 'انتهى العد التنازلي. مرحباً بكم في منصة RENZU.',
      enterPlatform: 'دخول المنصة',
      followHeading: 'تابع قنوات RENZU الرسمية',
      platformLabel: 'إطلاق المنصة',
      stayConnected: 'ابقَ على تواصل لمتابعة أخبار الإطلاق والإصدارات الحصرية.',
    },
  },
  fr: {
    nav: {
      home: 'ACCUEIL',
      news: 'ACTUALITÉS',
      gaming: 'GAMING',
      aiPrompts: 'PROMPTS IA',
      projects: 'PROJETS',
      search: 'Rechercher',
      language: 'Langue',
      openMenu: 'Ouvrir le menu',
      closeMenu: 'Fermer le menu',
    },
    home: {
      unableToLoad: 'Impossible de charger RENZU',
      retryConnection: 'Réessayer',
      scroll: 'DÉFILER',
      platformArchitecture: 'ARCHITECTURE DE LA PLATEFORME',
      gamingZone: 'Zone Gaming',
      aiPromptLibrary: 'Bibliothèque Prompts IA',
      latestEditorial: 'DERNIERS ARTICLES',
      viewAllNews: 'VOIR TOUTES LES ACTUALITÉS',
      readArticle: 'LIRE L’ARTICLE',
      noNewsYet: 'Aucun article publié pour le moment.',
      theTeam: 'L’ÉQUIPE',
      teamMember: 'Membre de l’équipe',
      teamMembers: 'Membres de l’équipe',
      noCreatorsYet: 'Les profils de l’équipe peuvent être ajoutés et réorganisés dans la section Créateurs de RENZU Control.',
      teamProjects: 'PROJETS',
      verified: 'Vérifié',
      builtBy: 'Créé par',
      visitPortfolio: 'Portfolio',
      connect: 'COMMUNAUTÉ',
      followChannel: 'SUIVRE LA CHAÎNE',
      minRead: 'min de lecture',
    },
    footer: {
      platform: 'PLATEFORME',
      resources: 'RESSOURCES',
      home: 'Accueil',
      news: 'Actualités',
      gaming: 'Zone Gaming',
      aiPrompts: 'Prompts IA',
      projects: 'Projets & Apps',
      privacy: 'Confidentialité',
      terms: 'Conditions d’utilisation',
      contact: 'Contact',
      backToTop: 'Haut de page',
      close: 'Fermer',
      maintenancePreview: 'Statut / Maintenance',
    },
    search: {
      placeholder: 'Rechercher actualités, gaming, prompts IA, projets...',
      searching: 'Recherche sur RENZU...',
      typeToSearch: 'Saisissez au moins 2 caractères pour rechercher sur RENZU.',
      noResults: 'Aucun résultat trouvé.',
      news: 'Actualités',
      gaming: 'Zone Gaming',
      prompts: 'Prompts IA',
      projects: 'Projets & Logiciels',
      close: 'Fermer la recherche',
    },
    pages: {
      all: 'Tout',
      allModels: 'TOUS LES MODÈLES',
      featured: 'À LA UNE',
      readMore: 'LIRE PLUS',
      openDetails: 'VOIR LES DÉTAILS',
      backTo: 'Retour à',
      relatedArticles: 'Articles similaires',
      relatedPosts: 'Plus dans Gaming',
      relatedPrompts: 'Prompts similaires',
      relatedProjects: 'Autres projets',
      noItems: 'Aucun contenu publié ne correspond à ce filtre.',
      resetFilters: 'Réinitialiser les filtres',
      newsKicker: 'FIL ÉDITORIAL',
      newsTitle: 'Actualités & Mises à jour',
      newsSubtitle: 'Derniers dossiers sur les technologies gaming, les outils IA, le matériel et RENZU.',
      newsSearchPlaceholder: 'Rechercher des articles...',
      gamingKicker: 'ZONE GAMING RENZU',
      gamingTitle: 'Actus Gaming, Guides & Sorties',
      gamingSubtitle: 'Sorties majeures, guides tactiques, optimisation des performances et benchmarks.',
      gamingSearchPlaceholder: 'Rechercher articles gaming, guides, patchs...',
      promptsKicker: 'STUDIO DE PROMPTS IA',
      promptsTitle: 'Prompts IA Sélectionnés',
      promptsSubtitle: 'Prompts testés prêts à copier avec réglages recommandés et prompts négatifs.',
      promptsSearchPlaceholder: 'Rechercher prompts, styles, modèles...',
      copyPrompt: 'COPIER LE PROMPT',
      copied: 'COPIÉ',
      promptText: 'PROMPT',
      negativePrompt: 'PROMPT NÉGATIF',
      recommendedSettings: 'RÉGLAGES RECOMMANDÉS',
      openAiTool: 'OUVRIR L’OUTIL IA',
      projectsKicker: 'LOGICIELS & OUTILS',
      projectsTitle: 'Projets & Applications',
      projectsSubtitle: 'Logiciels téléchargeables, applications web, utilitaires gaming et kits créatifs.',
      projectsSearchPlaceholder: 'Rechercher projets, outils, plateformes...',
      downloadNow: 'TÉLÉCHARGER',
      visitWebsite: 'SITE OFFICIEL',
      viewGithub: 'GITHUB',
      documentation: 'DOCS',
      keyFeatures: 'Fonctionnalités clés',
      changelog: 'Notes de version',
      systemRequirements: 'Configuration requise',
      version: 'Version',
      platform: 'Plateforme',
      fileSize: 'Taille',
      released: 'Publication',
      screenshots: 'Captures d’écran',
      notFoundTitle: 'Page introuvable',
      notFoundText: 'La page demandée n’existe pas ou a été déplacée.',
      returnHome: 'Retour à l’accueil',
      share: 'Partager le lien',
      linkCopied: 'Lien copié dans le presse-papiers.',
    },
    maintenance: {
      kicker: 'Mise à jour planifiée',
      heading: 'Mise à niveau de la plateforme en cours',
      lead: 'RENZU fait actuellement l’objet d’une mise à jour planifiée pour améliorer les performances et déployer de nouvelles fonctionnalités. Nous serons de retour très bientôt.',
      refreshStatus: 'Actualiser le statut',
      returnHome: 'Retour à l’accueil',
      platformLabel: 'Plateforme',
      patience: 'Merci pour votre patience pendant le déploiement de cette mise à jour.',
    },
    preloader: {
      loading: 'Chargement de RENZU',
    },
    launch: {
      kicker: 'Lancement Officiel de la Plateforme',
      heading: 'Une Nouvelle Ère Gaming, Créativité & Tech Arrive Bientôt',
      lead: 'Nous finalisons les derniers détails de RENZU. Rejoignez nos chaînes officielles ci-dessous pour ne rien manquer le jour du lancement.',
      targetLabel: 'Date de Lancement',
      targetDateDisplay: '23 Janvier 2027 · 21:00 GMT+1',
      days: 'Jours',
      hours: 'Heures',
      minutes: 'Minutes',
      seconds: 'Secondes',
      liveTitle: 'RENZU Est Officiellement En Ligne',
      liveLead: 'Le compte à rebours est terminé. Bienvenue sur la plateforme RENZU.',
      enterPlatform: 'Accéder à RENZU',
      followHeading: 'Suivez les Chaînes Officielles RENZU',
      platformLabel: 'Lancement Plateforme',
      stayConnected: 'Restez connecté pour les annonces et sorties exclusives.',
    },
  },
} as const;

export type UiCopy = (typeof UI_COPY)[SupportedLanguage];
