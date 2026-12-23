import { eq } from 'drizzle-orm';
import { db, pool } from './index.ts';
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

let i18nEnsured = false;

const BASE_TABLE_DDL_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id serial PRIMARY KEY,
    uid text NOT NULL UNIQUE,
    email text NOT NULL,
    display_name text DEFAULT '',
    role text NOT NULL DEFAULT 'member',
    created_at timestamp NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS admin_config (
    id serial PRIMARY KEY,
    config_key text NOT NULL UNIQUE,
    passcode_hash text NOT NULL,
    passcode_salt text NOT NULL,
    session_ttl_hours integer NOT NULL DEFAULT 12,
    updated_at timestamp NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS tokens (
    id serial PRIMARY KEY,
    label text NOT NULL,
    member_name text NOT NULL DEFAULT 'Admin',
    is_head_admin boolean NOT NULL DEFAULT false,
    token_hash text NOT NULL,
    token_salt text NOT NULL,
    token_hint text NOT NULL DEFAULT '',
    can_access_control boolean NOT NULL DEFAULT true,
    can_access_preview boolean NOT NULL DEFAULT true,
    active boolean NOT NULL DEFAULT true,
    last_used_at timestamp,
    expires_at timestamp,
    created_at timestamp NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS admin_sessions (
    id serial PRIMARY KEY,
    session_id text NOT NULL UNIQUE,
    actor text NOT NULL,
    member_name text NOT NULL DEFAULT 'Admin',
    is_head_admin boolean NOT NULL DEFAULT false,
    token_id integer REFERENCES tokens(id) ON DELETE SET NULL,
    auth_method text NOT NULL DEFAULT 'passcode',
    can_access_control boolean NOT NULL DEFAULT true,
    can_access_preview boolean NOT NULL DEFAULT true,
    ip_address text DEFAULT '',
    user_agent text DEFAULT '',
    expires_at timestamp NOT NULL,
    revoked_at timestamp,
    created_at timestamp NOT NULL DEFAULT now(),
    last_seen_at timestamp NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS admin_access_tokens (
    id serial PRIMARY KEY,
    label text NOT NULL,
    token_hash text NOT NULL,
    token_salt text NOT NULL,
    token_hint text NOT NULL DEFAULT '',
    active boolean NOT NULL DEFAULT true,
    last_used_at timestamp,
    expires_at timestamp,
    created_at timestamp NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS early_access_tokens (
    id serial PRIMARY KEY,
    tester_name text NOT NULL,
    note text NOT NULL DEFAULT '',
    token_hash text NOT NULL,
    token_salt text NOT NULL,
    token_hint text NOT NULL DEFAULT '',
    active boolean NOT NULL DEFAULT true,
    expires_at timestamp NOT NULL,
    last_used_at timestamp,
    usage_count integer NOT NULL DEFAULT 0,
    created_by text NOT NULL DEFAULT 'Rayen',
    created_at timestamp NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS early_access_sessions (
    id serial PRIMARY KEY,
    session_id text NOT NULL UNIQUE,
    token_id integer NOT NULL REFERENCES early_access_tokens(id) ON DELETE CASCADE,
    tester_name text NOT NULL,
    ip_hash text NOT NULL DEFAULT '',
    user_agent text NOT NULL DEFAULT '',
    expires_at timestamp NOT NULL,
    revoked_at timestamp,
    created_at timestamp NOT NULL DEFAULT now(),
    last_seen_at timestamp NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS site_settings (
    id serial PRIMARY KEY,
    site_title text NOT NULL DEFAULT 'RENZU',
    site_tagline text NOT NULL DEFAULT 'Gaming. Creativity. Technology.',
    site_description text NOT NULL DEFAULT 'Discover gaming content, explore the latest updates, experiment with AI prompts, and discover creative digital projects.',
    logo_text text NOT NULL DEFAULT 'RENZU',
    logo_url text DEFAULT '',
    favicon_url text DEFAULT '',
    primary_color text NOT NULL DEFAULT '#FF2020',
    secondary_color text NOT NULL DEFAULT '#8B0000',
    background_color text NOT NULL DEFAULT '#050505',
    surface_color text NOT NULL DEFAULT '#0B0B0D',
    text_color text NOT NULL DEFAULT '#FFFFFF',
    visible_pages_json text NOT NULL DEFAULT '{"gaming":true,"aiPrompts":true,"projects":true,"news":true}',
    site_mode text NOT NULL DEFAULT 'live',
    footer_text text NOT NULL DEFAULT '© 2026 RENZU. All Rights Reserved.',
    contact_email text NOT NULL DEFAULT 'contact@renzu.example',
    contact_url text DEFAULT '',
    seo_title text NOT NULL DEFAULT 'RENZU — Gaming, Creativity & Technology',
    seo_keywords text NOT NULL DEFAULT 'RENZU, gaming news, AI prompts, creative technology, digital projects',
    seo_og_image_url text NOT NULL DEFAULT '',
    seo_canonical_url text NOT NULL DEFAULT '',
    seo_twitter_handle text NOT NULL DEFAULT '',
    seo_robots text NOT NULL DEFAULT 'index, follow',
    privacy_policy text NOT NULL DEFAULT 'RENZU respects visitor privacy. We store only essential operational records and never sell personal data to third parties.',
    terms_of_service text NOT NULL DEFAULT 'All content published on RENZU is provided for informational and creative use. External links direct to their respective official publishers.',
    default_language text NOT NULL DEFAULT 'en',
    download_button_text text NOT NULL DEFAULT 'DOWNLOAD NOW',
    translations_json text NOT NULL DEFAULT '{}',
    updated_at timestamp NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS homepage_sections (
    id serial PRIMARY KEY,
    section_key text NOT NULL UNIQUE,
    title text NOT NULL,
    subtitle text DEFAULT '',
    description text DEFAULT '',
    visible boolean NOT NULL DEFAULT true,
    sort_order integer NOT NULL DEFAULT 0,
    config_json text NOT NULL DEFAULT '{}',
    translations_json text NOT NULL DEFAULT '{}',
    updated_at timestamp NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS news_categories (
    id serial PRIMARY KEY,
    name text NOT NULL UNIQUE,
    slug text NOT NULL UNIQUE,
    sort_order integer NOT NULL DEFAULT 0,
    translations_json text NOT NULL DEFAULT '{}'
  )`,
  `CREATE TABLE IF NOT EXISTS news_articles (
    id serial PRIMARY KEY,
    title text NOT NULL,
    slug text NOT NULL UNIQUE,
    excerpt text NOT NULL,
    content text NOT NULL,
    cover_image text DEFAULT '',
    category text NOT NULL DEFAULT 'Gaming News',
    tags text NOT NULL DEFAULT '',
    author text NOT NULL DEFAULT 'RENZU Editorial',
    status text NOT NULL DEFAULT 'published',
    featured boolean NOT NULL DEFAULT false,
    is_sample boolean NOT NULL DEFAULT false,
    reading_time_minutes integer NOT NULL DEFAULT 4,
    translations_json text NOT NULL DEFAULT '{}',
    published_at timestamp NOT NULL DEFAULT now(),
    created_at timestamp NOT NULL DEFAULT now(),
    updated_at timestamp NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS gaming_categories (
    id serial PRIMARY KEY,
    name text NOT NULL UNIQUE,
    slug text NOT NULL UNIQUE,
    sort_order integer NOT NULL DEFAULT 0,
    translations_json text NOT NULL DEFAULT '{}'
  )`,
  `CREATE TABLE IF NOT EXISTS media_files (
    id serial PRIMARY KEY,
    filename text NOT NULL,
    original_name text NOT NULL,
    mime_type text NOT NULL,
    size_bytes integer NOT NULL,
    folder text NOT NULL DEFAULT 'general',
    storage_provider text NOT NULL DEFAULT 'legacy_db',
    object_key text NOT NULL DEFAULT '',
    public_url text NOT NULL DEFAULT '',
    data_base64 text NOT NULL DEFAULT '',
    created_at timestamp NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS gaming_articles (
    id serial PRIMARY KEY,
    title text NOT NULL,
    slug text NOT NULL UNIQUE,
    description text NOT NULL,
    content text NOT NULL,
    cover_image text DEFAULT '',
    gallery_json text NOT NULL DEFAULT '[]',
    category text NOT NULL DEFAULT 'Gaming News',
    tags text NOT NULL DEFAULT '',
    author text NOT NULL DEFAULT 'RENZU Gaming Desk',
    external_url text DEFAULT '',
    download_url text DEFAULT '',
    media_file_id integer REFERENCES media_files(id) ON DELETE SET NULL,
    download_button_text text NOT NULL DEFAULT '',
    cta_label text NOT NULL DEFAULT 'VISIT OFFICIAL WEBSITE',
    secondary_cta_label text DEFAULT '',
    secondary_cta_url text DEFAULT '',
    custom_creators_json text NOT NULL DEFAULT '[]',
    status text NOT NULL DEFAULT 'published',
    featured boolean NOT NULL DEFAULT false,
    is_sample boolean NOT NULL DEFAULT false,
    reading_time_minutes integer NOT NULL DEFAULT 5,
    translations_json text NOT NULL DEFAULT '{}',
    published_at timestamp NOT NULL DEFAULT now(),
    created_at timestamp NOT NULL DEFAULT now(),
    updated_at timestamp NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS ai_categories (
    id serial PRIMARY KEY,
    name text NOT NULL UNIQUE,
    slug text NOT NULL UNIQUE,
    sort_order integer NOT NULL DEFAULT 0,
    translations_json text NOT NULL DEFAULT '{}'
  )`,
  `CREATE TABLE IF NOT EXISTS ai_tools (
    id serial PRIMARY KEY,
    slug text NOT NULL UNIQUE,
    name text NOT NULL,
    icon_url text NOT NULL DEFAULT '',
    accent_color text NOT NULL DEFAULT '#FF2020',
    sort_order integer NOT NULL DEFAULT 0,
    created_at timestamp NOT NULL DEFAULT now(),
    updated_at timestamp NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS ai_prompts (
    id serial PRIMARY KEY,
    title text NOT NULL,
    slug text NOT NULL UNIQUE,
    description text NOT NULL,
    preview_image text DEFAULT '',
    prompt_text text NOT NULL,
    negative_prompt text DEFAULT '',
    recommended_settings text DEFAULT '',
    reference_images_json text NOT NULL DEFAULT '[]',
    category text NOT NULL DEFAULT 'AI Photography',
    model_badge text NOT NULL DEFAULT 'GEMINI',
    ai_tools_json text NOT NULL DEFAULT '[]',
    ai_tool_url text DEFAULT '',
    tags text NOT NULL DEFAULT '',
    status text NOT NULL DEFAULT 'published',
    featured boolean NOT NULL DEFAULT false,
    is_sample boolean NOT NULL DEFAULT false,
    translations_json text NOT NULL DEFAULT '{}',
    published_at timestamp NOT NULL DEFAULT now(),
    created_at timestamp NOT NULL DEFAULT now(),
    updated_at timestamp NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS project_categories (
    id serial PRIMARY KEY,
    name text NOT NULL UNIQUE,
    slug text NOT NULL UNIQUE,
    sort_order integer NOT NULL DEFAULT 0,
    translations_json text NOT NULL DEFAULT '{}'
  )`,
  `CREATE TABLE IF NOT EXISTS creators (
    id serial PRIMARY KEY,
    full_name text NOT NULL,
    role_title text NOT NULL,
    bio text NOT NULL,
    avatar_url text DEFAULT '',
    portfolio_url text DEFAULT '',
    social_links_json text NOT NULL DEFAULT '{}',
    sort_order integer NOT NULL DEFAULT 0,
    visible boolean NOT NULL DEFAULT true,
    verified boolean NOT NULL DEFAULT true,
    is_sample boolean NOT NULL DEFAULT false,
    translations_json text NOT NULL DEFAULT '{}',
    created_at timestamp NOT NULL DEFAULT now(),
    updated_at timestamp NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS projects (
    id serial PRIMARY KEY,
    name text NOT NULL,
    slug text NOT NULL UNIQUE,
    short_description text NOT NULL,
    full_description text NOT NULL,
    icon_url text DEFAULT '',
    preview_image text DEFAULT '',
    screenshots_json text NOT NULL DEFAULT '[]',
    category text NOT NULL DEFAULT 'Web Applications',
    version text NOT NULL DEFAULT '1.0.0',
    platform_badge text NOT NULL DEFAULT 'WEB',
    supported_platforms text NOT NULL DEFAULT 'Web, Windows, macOS',
    file_size text NOT NULL DEFAULT 'N/A',
    features_json text NOT NULL DEFAULT '[]',
    changelog text DEFAULT '',
    system_requirements text DEFAULT '',
    download_url text DEFAULT '',
    media_file_id integer REFERENCES media_files(id) ON DELETE SET NULL,
    download_button_text text NOT NULL DEFAULT '',
    github_url text DEFAULT '',
    show_github boolean NOT NULL DEFAULT true,
    verified boolean NOT NULL DEFAULT true,
    creator_id integer REFERENCES creators(id) ON DELETE SET NULL,
    custom_creators_json text NOT NULL DEFAULT '[]',
    website_url text DEFAULT '',
    docs_url text DEFAULT '',
    status text NOT NULL DEFAULT 'published',
    featured boolean NOT NULL DEFAULT false,
    is_sample boolean NOT NULL DEFAULT false,
    translations_json text NOT NULL DEFAULT '{}',
    release_date timestamp NOT NULL DEFAULT now(),
    created_at timestamp NOT NULL DEFAULT now(),
    updated_at timestamp NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS social_links (
    id serial PRIMARY KEY,
    platform text NOT NULL UNIQUE,
    label text NOT NULL,
    url text NOT NULL DEFAULT '',
    visible boolean NOT NULL DEFAULT true,
    sort_order integer NOT NULL DEFAULT 0,
    translations_json text NOT NULL DEFAULT '{}',
    updated_at timestamp NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS activity_logs (
    id serial PRIMARY KEY,
    action text NOT NULL,
    entity_type text NOT NULL,
    entity_title text NOT NULL,
    actor text NOT NULL DEFAULT 'Administrator',
    created_at timestamp NOT NULL DEFAULT now()
  )`,
];

const I18N_ALTER_STATEMENTS = [
  `ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS default_language text NOT NULL DEFAULT 'en'`,
  `ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS translations_json text NOT NULL DEFAULT '{}'`,
  `ALTER TABLE homepage_sections ADD COLUMN IF NOT EXISTS translations_json text NOT NULL DEFAULT '{}'`,
  `ALTER TABLE news_categories ADD COLUMN IF NOT EXISTS translations_json text NOT NULL DEFAULT '{}'`,
  `ALTER TABLE news_articles ADD COLUMN IF NOT EXISTS translations_json text NOT NULL DEFAULT '{}'`,
  `ALTER TABLE gaming_categories ADD COLUMN IF NOT EXISTS translations_json text NOT NULL DEFAULT '{}'`,
  `ALTER TABLE gaming_articles ADD COLUMN IF NOT EXISTS translations_json text NOT NULL DEFAULT '{}'`,
  `ALTER TABLE ai_categories ADD COLUMN IF NOT EXISTS translations_json text NOT NULL DEFAULT '{}'`,
  `ALTER TABLE ai_prompts ADD COLUMN IF NOT EXISTS translations_json text NOT NULL DEFAULT '{}'`,
  `ALTER TABLE project_categories ADD COLUMN IF NOT EXISTS translations_json text NOT NULL DEFAULT '{}'`,
  `ALTER TABLE projects ADD COLUMN IF NOT EXISTS translations_json text NOT NULL DEFAULT '{}'`,
  `ALTER TABLE creators ADD COLUMN IF NOT EXISTS translations_json text NOT NULL DEFAULT '{}'`,
  `ALTER TABLE social_links ADD COLUMN IF NOT EXISTS translations_json text NOT NULL DEFAULT '{}'`,
  `ALTER TABLE gaming_articles ADD COLUMN IF NOT EXISTS media_file_id integer REFERENCES media_files(id) ON DELETE SET NULL`,
  `ALTER TABLE gaming_articles ADD COLUMN IF NOT EXISTS custom_creators_json text NOT NULL DEFAULT '[]'`,
  `ALTER TABLE projects ADD COLUMN IF NOT EXISTS show_github boolean NOT NULL DEFAULT true`,
  `ALTER TABLE projects ADD COLUMN IF NOT EXISTS creator_id integer REFERENCES creators(id) ON DELETE SET NULL`,
  `ALTER TABLE projects ADD COLUMN IF NOT EXISTS custom_creators_json text NOT NULL DEFAULT '[]'`,
  `ALTER TABLE creators ADD COLUMN IF NOT EXISTS verified boolean NOT NULL DEFAULT true`,
  `ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS download_button_text text NOT NULL DEFAULT 'DOWNLOAD NOW'`,
  `ALTER TABLE gaming_articles ADD COLUMN IF NOT EXISTS download_button_text text NOT NULL DEFAULT ''`,
  `ALTER TABLE projects ADD COLUMN IF NOT EXISTS download_button_text text NOT NULL DEFAULT ''`,
  `ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS background_color text NOT NULL DEFAULT '#050505'`,
  `ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS surface_color text NOT NULL DEFAULT '#0B0B0D'`,
  `ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS text_color text NOT NULL DEFAULT '#FFFFFF'`,
  `ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS visible_pages_json text NOT NULL DEFAULT '{"gaming":true,"aiPrompts":true,"projects":true,"news":true}'`,
  `ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS site_mode text NOT NULL DEFAULT 'live'`,
  `ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS seo_title text NOT NULL DEFAULT 'RENZU — Gaming, Creativity & Technology'`,
  `ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS seo_og_image_url text NOT NULL DEFAULT ''`,
  `ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS seo_canonical_url text NOT NULL DEFAULT ''`,
  `ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS seo_twitter_handle text NOT NULL DEFAULT ''`,
  `ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS seo_robots text NOT NULL DEFAULT 'index, follow'`,
  `ALTER TABLE projects ADD COLUMN IF NOT EXISTS verified boolean NOT NULL DEFAULT true`,
  `ALTER TABLE ai_prompts ADD COLUMN IF NOT EXISTS ai_tools_json text NOT NULL DEFAULT '[]'`,
  `ALTER TABLE media_files ADD COLUMN IF NOT EXISTS storage_provider text NOT NULL DEFAULT 'legacy_db'`,
  `ALTER TABLE media_files ADD COLUMN IF NOT EXISTS object_key text NOT NULL DEFAULT ''`,
  `ALTER TABLE media_files ADD COLUMN IF NOT EXISTS public_url text NOT NULL DEFAULT ''`,
  `ALTER TABLE tokens ADD COLUMN IF NOT EXISTS member_name text NOT NULL DEFAULT 'Admin'`,
  `ALTER TABLE tokens ADD COLUMN IF NOT EXISTS is_head_admin boolean NOT NULL DEFAULT false`,
  `ALTER TABLE tokens ADD COLUMN IF NOT EXISTS can_access_control boolean NOT NULL DEFAULT true`,
  `ALTER TABLE tokens ADD COLUMN IF NOT EXISTS can_access_preview boolean NOT NULL DEFAULT true`,
  `ALTER TABLE admin_sessions ADD COLUMN IF NOT EXISTS member_name text NOT NULL DEFAULT 'Admin'`,
  `ALTER TABLE admin_sessions ADD COLUMN IF NOT EXISTS is_head_admin boolean NOT NULL DEFAULT false`,
  `ALTER TABLE admin_sessions ADD COLUMN IF NOT EXISTS token_id integer REFERENCES tokens(id) ON DELETE SET NULL`,
  `ALTER TABLE admin_sessions ADD COLUMN IF NOT EXISTS can_access_control boolean NOT NULL DEFAULT true`,
  `ALTER TABLE admin_sessions ADD COLUMN IF NOT EXISTS can_access_preview boolean NOT NULL DEFAULT true`,
];

const EXTRA_INDEX_STATEMENTS = [
  `CREATE INDEX IF NOT EXISTS idx_admin_access_tokens_active ON admin_access_tokens (active)`,
  `CREATE INDEX IF NOT EXISTS idx_tokens_active ON tokens (active)`,
  `CREATE INDEX IF NOT EXISTS idx_tokens_scope ON tokens (active, can_access_control, can_access_preview)`,
  `CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires_at ON admin_sessions (expires_at)`,
  `CREATE INDEX IF NOT EXISTS idx_admin_sessions_token_id ON admin_sessions (token_id)`,
  `CREATE INDEX IF NOT EXISTS idx_early_access_tokens_active ON early_access_tokens (active)`,
  `CREATE INDEX IF NOT EXISTS idx_early_access_tokens_expires ON early_access_tokens (expires_at)`,
  `CREATE INDEX IF NOT EXISTS idx_early_access_sessions_token_id ON early_access_sessions (token_id)`,
  `CREATE INDEX IF NOT EXISTS idx_early_access_sessions_expires_at ON early_access_sessions (expires_at)`,
  `CREATE INDEX IF NOT EXISTS idx_ai_tools_order ON ai_tools (sort_order)`,
  `CREATE INDEX IF NOT EXISTS idx_homepage_sections_order ON homepage_sections (sort_order)`,
  `CREATE INDEX IF NOT EXISTS idx_news_status_published ON news_articles (status, published_at)`,
  `CREATE INDEX IF NOT EXISTS idx_news_category ON news_articles (category)`,
  `CREATE INDEX IF NOT EXISTS idx_gaming_status_published ON gaming_articles (status, published_at)`,
  `CREATE INDEX IF NOT EXISTS idx_gaming_category ON gaming_articles (category)`,
  `CREATE INDEX IF NOT EXISTS idx_prompts_status_published ON ai_prompts (status, published_at)`,
  `CREATE INDEX IF NOT EXISTS idx_prompts_category ON ai_prompts (category)`,
  `CREATE INDEX IF NOT EXISTS idx_prompts_model ON ai_prompts (model_badge)`,
  `CREATE INDEX IF NOT EXISTS idx_media_folder_created ON media_files (folder, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_projects_status_release ON projects (status, release_date)`,
  `CREATE INDEX IF NOT EXISTS idx_projects_category ON projects (category)`,
  `CREATE INDEX IF NOT EXISTS idx_creators_visible_order ON creators (visible, sort_order)`,
  `CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON activity_logs (created_at)`,
];

function isEmptyTranslations(raw: string | null | undefined): boolean {
  if (!raw) return true;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '{}') return true;
  try {
    const parsed = JSON.parse(trimmed);
    return !parsed || (Object.keys(parsed.ar || {}).length === 0 && Object.keys(parsed.fr || {}).length === 0);
  } catch {
    return true;
  }
}

const SITE_SETTINGS_I18N = {
  ar: {
    siteTitle: 'رينزو — RENZU',
    siteTagline: 'الألعاب. الإبداع. التكنولوجيا.',
    siteDescription:
      'اكتشف عالم الألعاب، وتابع أحدث التحديثات التقنية، وجرّب أفضل أوامر الذكاء الاصطناعي، واستكشف المشاريع الرقمية الإبداعية في منصة واحدة.',
    footerText: '© 2026 RENZU. جميع الحقوق محفوظة.',
    seoKeywords: 'رينزو, أخبار الألعاب, أوامر الذكاء الاصطناعي, التكنولوجيا الإبداعية, المشاريع الرقمية',
    privacyPolicy:
      'تحترم منصة RENZU خصوصية الزوار. نحتفظ فقط بالسجلات التشغيلية الأساسية ولا نبيع البيانات الشخصية لأي طرف ثالث.',
    termsOfService:
      'جميع المحتويات المنشورة على RENZU متاحة للاستخدام المعرفي والإبداعي، وتوجه الروابط الخارجية إلى ناشريها الرسميين.',
  },
  fr: {
    siteTitle: 'RENZU',
    siteTagline: 'Jeux vidéo. Créativité. Technologie.',
    siteDescription:
      'Découvrez du contenu gaming, suivez les dernières actualités tech, expérimentez des prompts IA et explorez des projets numériques créatifs sur RENZU.',
    footerText: '© 2026 RENZU. Tous droits réservés.',
    seoKeywords: 'RENZU, actualités gaming, prompts IA, technologie créative, projets numériques',
    privacyPolicy:
      'RENZU respecte la vie privée des visiteurs. Nous conservons uniquement les données opérationnelles essentielles et ne vendons jamais de données personnelles.',
    termsOfService:
      'Tout le contenu publié sur RENZU est fourni à des fins informatives et créatives. Les liens externes mènent vers leurs éditeurs officiels.',
  },
};

const SECTION_I18N: Record<string, { ar: Record<string, any>; fr: Record<string, any> }> = {
  hero: {
    ar: {
      title: 'حيث تلتقي الألعاب بالإبداع والتكنولوجيا.',
      subtitle: 'الألعاب. الإبداع. التكنولوجيا. كل شيء في مكان واحد.',
      description:
        'استكشف أحدث أخبار الألعاب، وجرّب أوامر الذكاء الاصطناعي المصممة بدقة، وحمّل أدوات ومشاريع رقمية مبتكرة في تجربة واحدة متكاملة.',
      config: {
        primaryCtaLabel: 'استكشف رينزو',
        secondaryCtaLabel: 'اكتشف المشاريع',
      },
    },
    fr: {
      title: 'Là où le gaming rencontre la créativité et la technologie.',
      subtitle: 'Jeux vidéo. Créativité. Technologie. Tout au même endroit.',
      description:
        'Explorez des analyses gaming, testez des prompts IA calibrés avec précision et découvrez des outils et projets numériques créatifs sur une plateforme unifiée.',
      config: {
        primaryCtaLabel: 'EXPLORER RENZU',
        secondaryCtaLabel: 'DÉCOUVRIR LES PROJETS',
      },
    },
  },
  about: {
    ar: {
      title: 'مبنية لعشّاق الألعاب والمبدعين والمبتكرين',
      subtitle: 'مركز رقمي متكامل يجمع التحرير التقني واستوديو أوامر الذكاء الاصطناعي والمشاريع الإبداعية.',
      description:
        'صُممت منصة RENZU لتقدم محتوى عالي الدقة بعيداً عن الفوضى — من اختبارات الأداء وتغطيات الألعاب إلى مكتبة أوامر الذكاء الاصطناعي والبرمجيات القابلة للتنزيل.',
      config: {
        cards: [
          {
            icon: 'gamepad',
            title: 'منطقة الألعاب والأداء',
            description: 'تغطيات شاملة للإصدارات الجديدة، تحليلات التحديثات، أدلة تكتيكية ومقارنات عتاد الألعاب.',
          },
          {
            icon: 'sparkles',
            title: 'استوديو أوامر الذكاء الاصطناعي',
            description: 'أوامر جاهزة للنسخ مع الإعدادات الموصى بها والأوامر السلبية لأحدث نماذج توليد الصور.',
          },
          {
            icon: 'cpu',
            title: 'مشاريع وأدوات رقمية',
            description: 'تطبيقات ويب وبرامج وأدوات إبداعية مصممة بعناية مع سجلات التغييرات وروابط التحميل.',
          },
          {
            icon: 'layers',
            title: 'رؤية تحريرية واحدة',
            description: 'كل مقالة ومشروع وأمر ذكاء اصطناعي منسّق ومراجع بعناية لتوفير الوقت وإلهام عملك القادم.',
          },
        ],
      },
    },
    fr: {
      title: 'Conçue pour les joueurs, créateurs et bâtisseurs',
      subtitle: 'Un hub numérique unifié réunissant rédaction gaming, studio de prompts IA et outils logiciels.',
      description:
        'RENZU rassemble dans un seul espace soigné les analyses de jeux, les prompts IA prêts à l’emploi et les applications créatives téléchargeables.',
      config: {
        cards: [
          {
            icon: 'gamepad',
            title: 'Zone Gaming & Performance',
            description: 'Couverture des sorties majeures, analyses de patchs, guides tactiques et benchmarks matériels.',
          },
          {
            icon: 'sparkles',
            title: 'Studio de Prompts IA',
            description: 'Prompts prêts à copier avec paramètres recommandés et prompts négatifs pour les modèles visuels.',
          },
          {
            icon: 'cpu',
            title: 'Projets & Outils Numériques',
            description: 'Applications web, utilitaires et outils créatifs documentés avec versions, changelogs et téléchargements.',
          },
          {
            icon: 'layers',
            title: 'Curation Éditoriale Unifiée',
            description: 'Chaque article, prompt et logiciel est soigneusement sélectionné pour inspirer et accélérer vos créations.',
          },
        ],
      },
    },
  },
  news: {
    ar: {
      title: 'أحدث الأخبار والمقالات',
      subtitle: 'تقارير مختارة حول تقنيات الألعاب، وتطورات الذكاء الاصطناعي، وتحديثات منصة RENZU.',
      description: 'تابع أبرز المستجدات التقنية والتحليلات المتعمقة فور نشرها.',
    },
    fr: {
      title: 'Dernières Actualités & Articles',
      subtitle: 'Récits sélectionnés sur la technologie gaming, l’IA créative et l’évolution de RENZU.',
      description: 'Restez informé des dernières avancées, analyses approfondies et annonces de la plateforme.',
    },
  },
  creators: {
    ar: {
      title: 'فريق المبدعين خلف RENZU',
      subtitle: 'المخرجون الإبداعيون والمهندسون وفنانو التصميم ومحررو الألعاب الذين يصنعون تجربة RENZU.',
      description: 'تعرّف على العقول التي تبني المحتوى والأدوات والهوية البصرية للمنصة.',
    },
    fr: {
      title: 'Les Créateurs derrière RENZU',
      subtitle: 'Les directeurs créatifs, ingénieurs, artistes visuels et rédacteurs gaming qui façonnent RENZU.',
      description: 'Rencontrez l’équipe multidisciplinaire à l’origine des contenus, outils et visuels de la plateforme.',
    },
  },
  social: {
    ar: {
      title: 'تواصل مع مجتمع RENZU',
      subtitle: 'تابع قنواتنا الرسمية للحصول على الإشعارات الفورية والتحديثات والعروض الحصرية.',
      description: 'انضم إلينا عبر منصات التواصل الاجتماعي وشاركنا شغفك بالألعاب والتكنولوجيا.',
    },
    fr: {
      title: 'Rejoignez la Communauté RENZU',
      subtitle: 'Suivez nos chaînes officielles pour les sorties en avant-première, guides et créations.',
      description: 'Connectez-vous sur nos réseaux sociaux et participez aux discussions gaming et créatives.',
    },
  },
};

const CATEGORY_I18N: Record<string, { ar: string; fr: string }> = {
  'gaming-news': { ar: 'أخبار الألعاب', fr: 'Actualités Gaming' },
  technology: { ar: 'التكنولوجيا', fr: 'Technologie' },
  'ai-news': { ar: 'أخبار الذكاء الاصطناعي', fr: 'Actualités IA' },
  updates: { ar: 'التحديثات', fr: 'Mises à jour' },
  community: { ar: 'المجتمع', fr: 'Communauté' },
  'game-updates': { ar: 'تحديثات الألعاب', fr: 'Mises à jour de jeux' },
  'new-releases': { ar: 'إصدارات جديدة', fr: 'Nouvelles sorties' },
  'game-guides': { ar: 'أدلة اللعب', fr: 'Guides de jeu' },
  'free-games': { ar: 'ألعاب مجانية', fr: 'Jeux gratuits' },
  'gaming-tools': { ar: 'أدوات الألعاب', fr: 'Outils Gaming' },
  'game-mods': { ar: 'تعديلات الألعاب', fr: 'Mods de jeux' },
  'ai-photography': { ar: 'التصوير بالذكاء الاصطناعي', fr: 'Photographie IA' },
  'portrait-generation': { ar: 'توليد البورتريه', fr: 'Portraits IA' },
  'gaming-art': { ar: 'فن الألعاب', fr: 'Art Gaming' },
  'logo-design': { ar: 'تصميم الشعارات', fr: 'Design de logo' },
  'graphic-design': { ar: 'التصميم الجرافيكي', fr: 'Design graphique' },
  '3d-art': { ar: 'الفن ثلاثي الأبعاد', fr: 'Art 3D' },
  'cinematic-scenes': { ar: 'مشاهد سينمائية', fr: 'Scènes cinématiques' },
  'social-media-design': { ar: 'تصميم السوشيال ميديا', fr: 'Design réseaux sociaux' },
  'image-editing': { ar: 'تعديل الصور', fr: 'Retouche d’image' },
  'ai-video': { ar: 'فيديو الذكاء الاصطناعي', fr: 'Vidéo IA' },
  'android-apps': { ar: 'تطبيقات أندرويد', fr: 'Apps Android' },
  'windows-software': { ar: 'برامج ويندوز', fr: 'Logiciels Windows' },
  'web-applications': { ar: 'تطبيقات الويب', fr: 'Applications Web' },
  utilities: { ar: 'أدوات مساعدة', fr: 'Utilitaires' },
  'creative-tools': { ar: 'أدوات إبداعية', fr: 'Outils créatifs' },
};

const NEWS_I18N: Record<string, { ar: Record<string, string>; fr: Record<string, string> }> = {
  'next-generation-path-tracing-mainstream-1440p': {
    ar: {
      title: 'تتبع المسار للجيل القادم يصل إلى دقة 1440p للأجهزة المتوسطة',
      excerpt: 'كيف تجعل تقنيات إعادة بناء الأشعة وتقليص الضوضاء الرسومات الواقعية ممكنة بمعدلات إطارات سلسة.',
      content:
        'أصبح تتبع المسار الكامل في الألعاب الحديثة أقرب للجميع بفضل تقنيات إعادة بناء الأشعة المدعومة بالذكاء الاصطناعي وتوليد الإطارات بزمن استجابة منخفض.\n\nاختبر فريق RENZU عدة محركات ألعاب على دقة 1440p ولاحظ استقراراً كبيراً في زمن الإطار مع الحفاظ على إضاءة طبيعية وانعكاسات دقيقة.',
      category: 'التكنولوجيا',
      tags: 'تتبع الأشعة,رسوميات,1440p,أداء',
    },
    fr: {
      title: 'Le Path Tracing nouvelle génération arrive en 1440p grand public',
      excerpt: 'Comment la reconstruction de rayons par IA rend le rendu photoréaliste fluide sur des GPU accessibles.',
      content:
        'Le path tracing complet n’est plus réservé aux configurations extrêmes grâce aux algorithmes modernes de débruitage neuronal et de génération d’images à faible latence.\n\nNotre équipe a mesuré des gains majeurs en stabilité de frame-time en 1440p tout en préservant des reflets et ombres d’une grande précision.',
      category: 'Technologie',
      tags: 'path tracing,graphismes,1440p,performance',
    },
  },
  'designing-high-precision-visual-prompts-multimodal': {
    ar: {
      title: 'تصميم أوامر بصرية عالية الدقة للنماذج متعددة الوسائط',
      excerpt: 'منهجية عملية للتحكم في الإضاءة والعدسة والخامات للحصول على نتائج فنية متناسقة.',
      content:
        'الفرق بين صورة عادية وصورة بمستوى الاستوديوهات العالمية يكمن في بنية الأمر البصري: وصف الإضاءة الاتجاهية، نوع العدسة، وتفاصيل الخامات بدقة.\n\nفي هذا الدليل نوضح كيفية تقسيم الأمر إلى موضوع، إضاءة، عدسة، وخامة للحصول على نتائج قابلة للتكرار عبر Gemini وMidjourney وFlux.',
      category: 'أخبار الذكاء الاصطناعي',
      tags: 'الذكاء الاصطناعي,أوامر,تصميم,إضاءة',
    },
    fr: {
      title: 'Concevoir des prompts visuels haute précision pour les modèles multimodaux',
      excerpt: 'Une méthode structurée pour maîtriser l’éclairage, l’optique et les matériaux dans vos générations IA.',
      content:
        'La différence entre un rendu générique et un visuel de qualité studio réside dans l’architecture du prompt : direction de la lumière, focale, et texture des surfaces.\n\nCe guide détaille comment structurer vos prompts pour obtenir des résultats cohérents sur Gemini, Midjourney et Flux.',
      category: 'Actualités IA',
      tags: 'IA,prompts,design,éclairage',
    },
  },
  'low-latency-peripheral-ergonomics-aim-consistency': {
    ar: {
      title: 'ملحقات الألعاب منخفضة التأخير وتأثيرها الحقيقي على دقة التصويب',
      excerpt: 'قراءة واقعية لمعدلات الاستجابة 8KHz ووزن الفأرة وتوازن الراحة في الجلسات الطويلة.',
      content:
        'رغم الضجة حول معدلات الاستجابة العالية، تبقى الراحة الهندسية وثبات استشعار الحركة العاملين الأهم للحفاظ على أداء تنافسي ثابت طوال ساعات اللعب.\n\nراجعنا أبرز إعدادات الحساسية وأسطح الفأرة التي تساعد اللاعبين على تقليل الإجهاد وتحسين دقة التتبع.',
      category: 'أخبار الألعاب',
      tags: 'ملحقات,ألعاب تنافسية,زمن الاستجابة,عتاد',
    },
    fr: {
      title: 'Périphériques basse latence et ergonomie : quel impact réel sur la précision ?',
      excerpt: 'Analyse concrète du polling 8KHz, du poids de souris et du confort lors des longues sessions.',
      content:
        'Au-delà des chiffres marketing, l’ergonomie et la constance du capteur restent les véritables moteurs d’une visée fiable en compétition.\n\nNous passons en revue les réglages de sensibilité et les surfaces qui réduisent la fatigue tout en améliorant la régularité.',
      category: 'Actualités Gaming',
      tags: 'périphériques,esport,latence,matériel',
    },
  },
  'welcome-to-renzu-unified-creative-gaming-platform': {
    ar: {
      title: 'مرحباً بكم في RENZU — منصتكم الموحدة للألعاب والإبداع والتكنولوجيا',
      excerpt: 'تعرّف على رؤية RENZU الجديدة التي تجمع التحرير التقني ومكتبة أوامر الذكاء الاصطناعي والمشاريع الرقمية.',
      content:
        'أطلقنا RENZU لتكون مساحة رقمية سريعة وواضحة لكل مهتم بعالم الألعاب والتصميم والتكنولوجيا الحديثة.\n\nاستعرض أحدث الأخبار، انسخ أوامر الذكاء الاصطناعي بنقرة واحدة، واكتشف المشاريع والأدوات المطورة لرفع إنتاجيتك.',
      category: 'التحديثات',
      tags: 'رينزو,إطلاق,منصة,مجتمع',
    },
    fr: {
      title: 'Bienvenue sur RENZU — Votre plateforme unifiée Gaming, Créativité & Tech',
      excerpt: 'Découvrez la vision RENZU qui rassemble actualités, studio de prompts IA et projets numériques.',
      content:
        'Nous avons conçu RENZU comme un espace rapide, élégant et sans distraction pour les passionnés de jeux vidéo, de design et de technologie.\n\nExplorez nos articles, copiez des prompts IA calibrés en un clic et téléchargez nos outils créatifs.',
      category: 'Mises à jour',
      tags: 'RENZU,lancement,plateforme,communauté',
    },
  },
};

const GAMING_I18N: Record<string, { ar: Record<string, string>; fr: Record<string, string> }> = {
  'obsidian-protocol-tactical-extraction-open-test': {
    ar: {
      title: 'اختبار مفتوح للعبة Obsidian Protocol التكتيكية — انطباعاتنا الأولية',
      description: 'نظرة شاملة على أسلوب اللعب الجماعي، وتخصيص العتاد، وأداء الخوادم في التجربة المفتوحة.',
      content:
        'قدّمت تجربة Obsidian Protocol المفتوحة توازناً مبهراً بين اللعب التكتيكي الهادئ والمواجهات السريعة داخل خرائط عالية التفاصيل.\n\nتتميز النسخة الحالية باستقرار ممتاز في معدل الإطارات وتخصيص عميق للأسلحة مع نظام صوتي مكاني دقيق يمنح الفرق أفضلية حقيقية.',
      category: 'إصدارات جديدة',
      ctaLabel: 'زيارة الموقع الرسمي',
      secondaryCtaLabel: 'عرض ملاحظات التحديث',
    },
    fr: {
      title: 'Test ouvert d’Obsidian Protocol : nos premières impressions tactiques',
      description: 'Tour d’horizon du gameplay coopératif, de la personnalisation d’équipement et des performances serveur.',
      content:
        'La bêta ouverte d’Obsidian Protocol propose un équilibre remarquable entre tension tactique et affrontements nerveux dans des cartes très détaillées.\n\nCette version se distingue par une excellente fluidité, une spatialisation sonore précise et un système de personnalisation très complet.',
      category: 'Nouvelles sorties',
      ctaLabel: 'VISITER LE SITE OFFICIEL',
      secondaryCtaLabel: 'NOTES DE PATCH',
    },
  },
  'frame-time-optimization-guide-240hz-monitors': {
    ar: {
      title: 'دليل تحسين ثبات الإطارات لشاشات 240Hz التنافسية',
      description: 'خطوات عملية لتقليل التقطيع وضبط حدود الإطارات ووضع التأخير المنخفض بأفضل شكل.',
      content:
        'تحقيق 240 إطاراً في الثانية لا يكفي وحده إذا كانت فواصل الإطارات غير مستقرة. ضبط حد الإطارات أسفل معدل تحديث الشاشة بقليل مع تفعيل VRR يمنحك استجابة فورية وسلاسة استثنائية.\n\nيتضمن الدليل الإعدادات المثالية لبطاقات الرسوميات ونظام التشغيل لتقليل زمن الاستجابة الكلي.',
      category: 'أدلة اللعب',
      ctaLabel: 'تحميل حزمة الإعدادات',
      secondaryCtaLabel: 'قراءة الدليل الكامل',
    },
    fr: {
      title: 'Guide d’optimisation du Frame-Time pour écrans 240Hz',
      description: 'Méthode complète pour éliminer le stuttering et configurer VRR et le mode faible latence.',
      content:
        'Atteindre 240 images par seconde ne suffit pas si le frame-time fluctue. Plafonner légèrement sous la fréquence de rafraîchissement avec VRR offre une fluidité et une réactivité remarquables.\n\nSuivez nos réglages GPU et système éprouvés pour minimiser la latence de bout en bout.',
      category: 'Guides de jeu',
      ctaLabel: 'TÉLÉCHARGER LES PRÉRÉGLAGES',
      secondaryCtaLabel: 'VOIR LE GUIDE',
    },
  },
  'patch-4-2-balance-breakdown-mobility-rework': {
    ar: {
      title: 'تحليل التحديث 4.2 — إعادة صياغة الحركة وتوازن الخرائط التنافسية',
      description: 'أبرز التغييرات في التحديث 4.2 وتأثيرها المباشر على استراتيجيات الفرق والميتا الحالية.',
      content:
        'يعيد التحديث 4.2 ضبط سرعة التنقل وتوقيت القدرات التكتيكية لإتاحة فرص أكبر للتنسيق الجماعي وتقليل الأفضلية العشوائية.\n\nكما شمل التحديث تحسينات واضحة على الإضاءة في نقاط الاشتباك الرئيسية وإصلاحات مهمة لأداء الذاكرة.',
      category: 'تحديثات الألعاب',
      ctaLabel: 'الملاحظات الرسمية للتحديث',
    },
    fr: {
      title: 'Analyse du Patch 4.2 — Refonte de la mobilité et équilibrage des cartes',
      description: 'Tous les changements majeurs du patch 4.2 et leur impact concret sur la méta compétitive.',
      content:
        'Le patch 4.2 ajuste la vitesse de déplacement et les temps de recharge tactiques afin de récompenser davantage le jeu d’équipe.\n\nDes améliorations de lisibilité visuelle et de stabilité mémoire accompagnent cette mise à jour.',
      category: 'Mises à jour de jeux',
      ctaLabel: 'NOTES DE PATCH OFFICIELLES',
    },
  },
  'open-source-frame-pacing-telemetry-utilities': {
    ar: {
      title: 'أفضل الأدوات مفتوحة المصدر لقياس الأداء وثبات الإطارات',
      description: 'مجموعة مختارة من الأدوات الخفيفة لمراقبة حرارة العتاد واستقرار الإطارات دون التأثير على الأداء.',
      content:
        'تساعد أدوات قياس الأداء الخفيفة اللاعبين وصنّاع المحتوى على اكتشاف اختناقات المعالج أو بطاقة الرسوميات بدقة.\n\nاخترنا لكم أفضل الأدوات المجانية والمفتوحة المصدر مع شرح سريع لقراءة مؤشرات 1% Low وFrame Time.',
      category: 'أدوات الألعاب',
      ctaLabel: 'استعراض الأدوات',
    },
    fr: {
      title: 'Meilleurs utilitaires open-source pour mesurer le Frame-Pacing',
      description: 'Sélection d’outils légers pour surveiller vos températures et la stabilité de vos FPS sans surcharge.',
      content:
        'Les outils de télémétrie open-source permettent d’identifier immédiatement les goulots d’étranglement CPU ou GPU.\n\nDécouvrez notre sélection d’utilitaires gratuits ainsi que nos conseils pour lire correctement les 1% Low.',
      category: 'Outils Gaming',
      ctaLabel: 'EXPLORER LES OUTILS',
    },
  },
};

const PROMPTS_I18N: Record<string, { ar: Record<string, string>; fr: Record<string, string> }> = {
  'crimson-rim-lit-editorial-director-portrait': {
    ar: {
      title: 'بورتريه تحريري بإضاءة حافة قرمزية درامية',
      description: 'أمر احترافي لتوليد بورتريه استوديو داكن بإضاءة حافة حمراء وتفاصيل عدسة 85mm سينمائية.',
      category: 'توليد البورتريه',
      recommendedSettings: 'نسبة 4:5 • عدسة 85mm • إضاءة استوديو منخفضة التباين',
    },
    fr: {
      title: 'Portrait éditorial avec contour lumineux cramoisi',
      description: 'Prompt studio sombre avec éclairage rim-light rouge et rendu optique 85mm ultra-précis.',
      category: 'Portraits IA',
      recommendedSettings: 'Ratio 4:5 • Focale 85mm • Éclairage studio low-key',
    },
  },
  'obsidian-carbon-smoked-ruby-kinetic-sculpture': {
    ar: {
      title: 'منحوتة حركية من الكربون الأسود والياقوت المدخن',
      description: 'تصميم ثلاثي الأبعاد فخم بخامات معدنية داكنة ولمسات زجاجية قرمزية عالية التباين.',
      category: 'الفن ثلاثي الأبعاد',
      recommendedSettings: 'نسبة 16:9 • عرض ثلاثي الأبعاد Octane/Redshift • تباين عالٍ',
    },
    fr: {
      title: 'Sculpture cinétique en carbone obsidienne et rubis fumé',
      description: 'Rendu 3D sculptural mêlant fibre de carbone mate et éclats de verre cramoisi.',
      category: 'Art 3D',
      recommendedSettings: 'Ratio 16:9 • Rendu 3D studio • Contraste élevé',
    },
  },
  'brutalist-megalopolis-tactical-key-art': {
    ar: {
      title: 'لوحة فنية تكتيكية لمدينة مستقبلية معمارية داكنة',
      description: 'مشهد ألعاب ملحمي بأجواء مطيرة وإضاءة نيون قرمزية وتكوين واسع يناسب أغلفة الألعاب.',
      category: 'فن الألعاب',
      recommendedSettings: 'نسبة 21:9 • زاوية عريضة 24mm • أجواء ضبابية ومطر',
    },
    fr: {
      title: 'Key Art tactique d’une mégalopole brutaliste',
      description: 'Illustration gaming atmosphérique sous la pluie avec accents néon cramoisis et cadrage panoramique.',
      category: 'Art Gaming',
      recommendedSettings: 'Ratio 21:9 • Grand angle 24mm • Atmosphère pluvieuse',
    },
  },
  'monolithic-obsidian-sanctuary-architecture': {
    ar: {
      title: 'عمارة معبد أوبسيديان متجانس بإضاءة هندسية',
      description: 'مشهد سينمائي معماري بخطوط خرسانية داكنة وشعاع ضوء درامي عبر الضباب الخفيف.',
      category: 'مشاهد سينمائية',
      recommendedSettings: 'نسبة 16:9 • إضاءة حجمية • ملمس خرساني واقعي',
    },
    fr: {
      title: 'Architecture monolithique d’un sanctuaire en obsidienne',
      description: 'Scène cinématique monumentale en pierre sombre traversée par un faisceau lumineux dramatique.',
      category: 'Scènes cinématiques',
      recommendedSettings: 'Ratio 16:9 • Éclairage volumétrique • Texture minérale',
    },
  },
  'cnc-matte-black-gaming-hardware-desk-still-life': {
    ar: {
      title: 'تصوير منتجات لعتاد ألعاب أسود مطفي بتشطيب CNC',
      description: 'أمر تصوير منتجات احترافي لمكتب ألعاب فائق الأناقة بإضاءة استوديو دقيقة وتفاصيل ألمنيوم مصقول.',
      category: 'التصوير بالذكاء الاصطناعي',
      recommendedSettings: 'نسبة 3:2 • عدسة ماكرو 50mm • إضاءة ناعمة علوية',
    },
    fr: {
      title: 'Nature morte studio de matériel gaming noir mat CNC',
      description: 'Photographie produit haute précision mettant en valeur l’aluminium anodisé et des reflets subtils.',
      category: 'Photographie IA',
      recommendedSettings: 'Ratio 3:2 • Objectif 50mm • Softbox zénithale',
    },
  },
  'minimalist-obsidian-hardware-rotary-controller': {
    ar: {
      title: 'وحدة تحكم دوّارة مخصصة بتصميم أوبسيديان بسيط',
      description: 'تصميم صناعي دقيق لوحدة تحكم مكتبية بحلقة مضيئة حمراء ولمسات ميكانيكية فاخرة.',
      category: 'التصميم الجرافيكي',
      recommendedSettings: 'نسبة 1:1 • تصميم صناعي • خلفية داكنة نظيفة',
    },
    fr: {
      title: 'Contrôleur rotatif matériel minimaliste en obsidienne',
      description: 'Concept de design industriel avec molette usinée, anneau lumineux rouge et finition mate.',
      category: 'Design graphique',
      recommendedSettings: 'Ratio 1:1 • Design industriel • Fond studio sombre',
    },
  },
};

const PROJECTS_I18N: Record<string, { ar: Record<string, any>; fr: Record<string, any> }> = {
  'renzu-frame-telemetry-pack': {
    ar: {
      name: 'حزمة RENZU لقياس الإطارات والأداء',
      shortDescription: 'ملفات إعدادات جاهزة لتقليل زمن الاستجابة وثبات معدل الإطارات لشاشات 120Hz و240Hz.',
      fullDescription:
        'مجموعة ملفات إعدادات مختبرة بدقة تساعد اللاعبين وصنّاع المحتوى على ضبط حدود الإطارات ووضع التأخير المنخفض دون تعقيد.\n\nتتضمن الحزمة ثلاثة ملفات جاهزة للأداء التنافسي والتصوير السلس وشاشات OLED.',
      category: 'أدوات الألعاب',
      features: [
        'إعدادات مسبقة لشاشات 240Hz بأقل زمن استجابة',
        'ملف مخصص لشاشات OLED بتباين عالٍ وثبات 120fps',
        'ملف التقاط فيديو نظيف لصنّاع المحتوى بمعدل 60fps',
      ],
      changelog: 'الإصدار 2.1.0: تحسين إعدادات VRR وإضافة ملف شاشات OLED.',
      systemRequirements: 'Windows 10/11 أو أي أداة قراءة JSON متوافقة.',
    },
    fr: {
      name: 'RENZU Frame Telemetry Pack',
      shortDescription: 'Préréglages calibrés pour réduire la latence et stabiliser le frame-time sur écrans 120Hz et 240Hz.',
      fullDescription:
        'Un ensemble de profils testés pour configurer facilement les plafonds de FPS, la faible latence et la capture fluide.\n\nInclut trois profils prêts à l’emploi : Compétitif 240Hz, Cinématique OLED 120Hz et Capture Créateur 60fps.',
      category: 'Outils Gaming',
      features: [
        'Profil compétitif 240Hz basse latence',
        'Préréglage OLED HDR à 120fps stables',
        'Profil de capture créateur 60fps sans saccades',
      ],
      changelog: 'v2.1.0 : Affinage des profils VRR et ajout du préréglage OLED.',
      systemRequirements: 'Windows 10/11 ou tout utilitaire compatible JSON.',
    },
  },
  'renzu-prompt-craft-starter-kit': {
    ar: {
      name: 'حقيبة RENZU لصناعة أوامر الذكاء الاصطناعي',
      shortDescription: 'قوالب منظمة لبناء أوامر صور احترافية وإعدادات عدسات وإضاءة جاهزة للاستخدام.',
      fullDescription:
        'دليل عملي وقوالب نصية جاهزة لمساعدة المصممين والمبدعين على كتابة أوامر بصرية دقيقة ومتناسقة عبر أشهر نماذج الذكاء الاصطناعي.',
      category: 'أدوات إبداعية',
      features: [
        'قوالب جاهزة للبورتريه والمنتجات والمشاهد السينمائية',
        'قائمة أوامر سلبية مُجربة لتجنب التشوهات البصرية',
        'مرجع سريع لإعدادات الإضاءة والعدسات',
      ],
      changelog: 'الإصدار 1.4.0: إضافة قوالب خاصة بنماذج الصور متعددة الوسائط.',
      systemRequirements: 'يعمل مع أي محرر نصوص أو منصة توليد صور.',
    },
    fr: {
      name: 'RENZU Prompt Craft Starter Kit',
      shortDescription: 'Modèles structurés pour rédiger des prompts visuels précis avec réglages optiques et lumière.',
      fullDescription:
        'Un kit de démarrage clair rassemblant des structures de prompts, des mots-clés d’éclairage et des prompts négatifs éprouvés.',
      category: 'Outils créatifs',
      features: [
        'Structures prêtes pour portraits, produits et scènes 3D',
        'Bibliothèque de prompts négatifs vérifiés',
        'Aide-mémoire rapide des focales et éclairages studio',
      ],
      changelog: 'v1.4.0 : Ajout des modèles dédiés aux générateurs multimodaux.',
      systemRequirements: 'Compatible avec tout éditeur de texte et outil IA.',
    },
  },
  'pulsedeck-macro-companion': {
    ar: {
      name: 'تطبيق PulseDeck لإدارة الاختصارات والماكرو',
      shortDescription: 'لوحة اختصارات سريعة لتنسيق البث المباشر والألعاب وأدوات التصميم بضغطة زر.',
      fullDescription:
        'تطبيق خفيف يتيح لك إنشاء ملفات اختصارات مخصصة لكل لعبة أو برنامج تصميم مع تبديل تلقائي سريع وواجهة داكنة مريحة للعين.',
      category: 'برامج ويندوز',
      features: [
        'تبديل تلقائي لملف الاختصارات حسب التطبيق النشط',
        'استجابة فورية واستهلاك منخفض جداً للذاكرة',
        'تصدير واستيراد الإعدادات بسهولة',
      ],
      changelog: 'الإصدار 1.2.0: تحسين التبديل التلقائي وإضافة دعم الاختصارات المتعددة.',
      systemRequirements: 'Windows 10/11 (64-bit) • ذاكرة 256MB.',
    },
    fr: {
      name: 'PulseDeck Macro Companion',
      shortDescription: 'Compagnon de raccourcis et macros ultra-léger pour le streaming, le gaming et la création.',
      fullDescription:
        'Organisez vos profils de macros par jeu ou logiciel créatif avec bascule automatique instantanée et interface sombre minimaliste.',
      category: 'Logiciels Windows',
      features: [
        'Bascule automatique de profil selon l’application active',
        'Empreinte mémoire minimale et exécution instantanée',
        'Export et import rapides de vos configurations',
      ],
      changelog: 'v1.2.0 : Détection d’application améliorée et macros multi-étapes.',
      systemRequirements: 'Windows 10/11 (64-bit) • 256 Mo de RAM.',
    },
  },
  'kuro-palette-shader-explorer': {
    ar: {
      name: 'مستكشف ألوان وتأثيرات Kuro للويب',
      shortDescription: 'تطبيق ويب تفاعلي لتجربة تدرجات الظلام والظلال وتباين الألوان للواجهات الحديثة.',
      fullDescription:
        'أداة ويب صُممت للمطورين والمصممين لاختبار أنظمة الألوان الداكنة وفحص تباين النصوص وتوليد متغيرات CSS جاهزة للنسخ.',
      category: 'تطبيقات الويب',
      features: [
        'معاينة فورية لتدرجات الألوان الداكنة والتباين WCAG',
        'تصدير مباشر إلى متغيرات CSS وTailwind',
        'حفظ ومشاركة لوحات الألوان بسهولة',
      ],
      changelog: 'الإصدار 1.0.5: إضافة فحص التباين التلقائي وتصدير Tailwind v4.',
      systemRequirements: 'يعمل على جميع المتصفحات الحديثة.',
    },
    fr: {
      name: 'Kuro Palette & Shader Explorer',
      shortDescription: 'Application web interactive pour concevoir des palettes sombres, contrastes et dégradés CSS.',
      fullDescription:
        'Un outil web pensé pour les designers et développeurs afin de tester des interfaces sombres, vérifier les contrastes WCAG et exporter des tokens CSS.',
      category: 'Applications Web',
      features: [
        'Aperçu temps réel des palettes sombres et contrastes WCAG',
        'Export direct en variables CSS et Tailwind',
        'Partage rapide de vos thèmes visuels',
      ],
      changelog: 'v1.0.5 : Vérificateur de contraste automatique et export Tailwind v4.',
      systemRequirements: 'Navigateur web moderne (Chrome, Firefox, Safari, Edge).',
    },
  },
};

const CREATOR_I18N_BY_ORDER: Record<number, { ar: Record<string, string>; fr: Record<string, string> }> = {
  0: {
    ar: {
      fullName: 'المؤسس والمدير الإبداعي',
      roleTitle: 'المؤسس والمدير الإبداعي',
      bio: 'يقود الرؤية الإبداعية والتوجيه التحريري وهوية العلامة التجارية عبر منصة RENZU للألعاب والتكنولوجيا.',
    },
    fr: {
      fullName: 'Fondateur & Directeur',
      roleTitle: 'Fondateur & Directeur Créatif',
      bio: 'Dirige la vision créative, la ligne éditoriale et l’architecture de marque sur l’ensemble de la plateforme RENZU.',
    },
  },
  1: {
    ar: {
      fullName: 'مهندس المنصة الرئيسي',
      roleTitle: 'مطور ويب متكامل Full-Stack',
      bio: 'يبني الأدوات التفاعلية وتطبيقات الألعاب والبنية التحتية عالية الأداء التي تشغّل منصة RENZU.',
    },
    fr: {
      fullName: 'Ingénieur Plateforme Principal',
      roleTitle: 'Développeur Full-Stack',
      bio: 'Conçoit les outils web interactifs, utilitaires gaming et l’infrastructure haute performance de RENZU.',
    },
  },
  2: {
    ar: {
      fullName: 'مدير الفن البصري',
      roleTitle: 'مصمم جرافيك وفنان ذكاء اصطناعي',
      bio: 'يصمم الأعمال الفنية وأنظمة التصميم الداكنة وتكوينات الأوامر البصرية في استوديو الذكاء الاصطناعي.',
    },
    fr: {
      fullName: 'Directeur Artistique Visuel',
      roleTitle: 'Designer Graphique & Artiste IA',
      bio: 'Crée les visuels clés, les systèmes de design sombres et les compositions visuelles du studio de prompts IA.',
    },
  },
  3: {
    ar: {
      fullName: 'محرر قسم الألعاب',
      roleTitle: 'صانع محتوى ألعاب',
      bio: 'يغطي أبرز إصدارات الألعاب، الأدلة التكتيكية، اختبارات العتاد والأداء، واستعراضات المجتمع.',
    },
    fr: {
      fullName: 'Rédacteur Gaming',
      roleTitle: 'Créateur de Contenu Gaming',
      bio: 'Couvre les sorties majeures, les guides tactiques, les benchmarks matériels et les créations de la communauté.',
    },
  },
};

const SOCIAL_I18N: Record<string, { ar: { label: string }; fr: { label: string } }> = {
  facebook: { ar: { label: 'فيسبوك' }, fr: { label: 'Facebook' } },
  instagram: { ar: { label: 'إنستغرام' }, fr: { label: 'Instagram' } },
  x: { ar: { label: 'منصة X' }, fr: { label: 'X' } },
  youtube: { ar: { label: 'يوتيوب' }, fr: { label: 'YouTube' } },
  discord: { ar: { label: 'ديسكورد' }, fr: { label: 'Discord' } },
  telegram: { ar: { label: 'تيليجرام' }, fr: { label: 'Telegram' } },
};

async function backfillCategoryTable(
  table: typeof newsCategories | typeof gamingCategories | typeof aiCategories | typeof projectCategories
) {
  const rows = await db.select().from(table);
  for (const row of rows) {
    if (!isEmptyTranslations(row.translationsJson)) continue;
    const preset = CATEGORY_I18N[row.slug];
    if (!preset) continue;
    await db
      .update(table)
      .set({
        translationsJson: JSON.stringify({
          ar: { name: preset.ar },
          fr: { name: preset.fr },
        }),
      })
      .where(eq(table.id, row.id));
  }
}

let i18nPromise: Promise<void> | null = null;

export async function ensureI18nSchemaAndBackfill(): Promise<void> {
  if (i18nEnsured) return;
  if (!i18nPromise) {
    i18nPromise = runI18nSchemaAndBackfill().catch((err) => {
      i18nPromise = null;
      throw err;
    });
  }
  return i18nPromise;
}

async function runI18nSchemaAndBackfill(): Promise<void> {
  // 0. Ensure all required tables exist (handles brand-new Neon/PostgreSQL databases automatically)
  const existingTblRes = await pool.query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`
  );
  const existingTables = new Set(existingTblRes.rows.map((r) => r.table_name));
  for (const ddl of BASE_TABLE_DDL_STATEMENTS) {
    const match = ddl.match(/CREATE TABLE IF NOT EXISTS\s+(\w+)/i);
    if (match && existingTables.has(match[1])) {
      continue;
    }
    try {
      await pool.query(ddl);
      if (match) existingTables.add(match[1]);
    } catch (err) {
      const code = String((err as { code?: string })?.code || '');
      if (code === '42501') {
        console.warn(`[RENZU Migration] Skipping CREATE TABLE ${match?.[1] || ''} (non-owner role).`);
        break;
      }
      throw err;
    }
  }

  // 1. Check which migration columns already exist so non-owner app roles skip unnecessary ALTER TABLE
  const colRes = await pool.query<{ table_name: string; column_name: string }>(
    `SELECT table_name, column_name
     FROM information_schema.columns
     WHERE table_schema = 'public'`
  );
  const existingCols = new Set(colRes.rows.map((r) => `${r.table_name}.${r.column_name}`));

  // Run additive ALTER TABLE only for missing columns (succeeds automatically on table-owner roles like Neon neondb_owner)
  for (const sql of I18N_ALTER_STATEMENTS) {
    const match = sql.match(/ALTER TABLE\s+(\w+)\s+ADD COLUMN IF NOT EXISTS\s+(\w+)/i);
    if (match && existingCols.has(`${match[1]}.${match[2]}`)) {
      continue;
    }
    try {
      await pool.query(sql);
      if (match) existingCols.add(`${match[1]}.${match[2]}`);
    } catch (err) {
      const code = String((err as { code?: string })?.code || '');
      if (code === '42501' || code === '42P01') {
        console.warn(
          `[RENZU Migration] Skipping automatic DDL (${code}) for ${match ? `${match[1]}.${match[2]}` : 'column'}; apply schema migration with an owner role.`
        );
        continue;
      }
      throw err;
    }
  }

  // Ensure indexes exist (idempotent)
  for (const idxSql of EXTRA_INDEX_STATEMENTS) {
    try {
      await pool.query(idxSql);
    } catch (err) {
      const code = String((err as { code?: string })?.code || '');
      if (code === '42501' || code === '42P01') {
        continue;
      }
      throw err;
    }
  }

  // Ensure PostgreSQL CHECK constraints exist (idempotent & non-fatal on non-owner roles)
  const constraintStatements = [
    `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tokens_scope_required') THEN ALTER TABLE tokens ADD CONSTRAINT tokens_scope_required CHECK (can_access_control = true OR can_access_preview = true); END IF; END $$;`,
    `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tokens_label_non_empty') THEN ALTER TABLE tokens ADD CONSTRAINT tokens_label_non_empty CHECK (length(trim(label)) > 0); END IF; END $$;`,
    `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tokens_member_name_non_empty') THEN ALTER TABLE tokens ADD CONSTRAINT tokens_member_name_non_empty CHECK (length(trim(member_name)) > 0); END IF; END $$;`,
    `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tokens_head_admin_protected') THEN ALTER TABLE tokens ADD CONSTRAINT tokens_head_admin_protected CHECK (is_head_admin = false OR (active = true AND can_access_control = true AND can_access_preview = true)); END IF; END $$;`,
    `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ai_tools_name_non_empty') THEN ALTER TABLE ai_tools ADD CONSTRAINT ai_tools_name_non_empty CHECK (length(trim(name)) > 0); END IF; END $$;`,
    `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ai_tools_slug_non_empty') THEN ALTER TABLE ai_tools ADD CONSTRAINT ai_tools_slug_non_empty CHECK (length(trim(slug)) > 0); END IF; END $$;`,
    `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'early_access_tokens_tester_name_non_empty') THEN ALTER TABLE early_access_tokens ADD CONSTRAINT early_access_tokens_tester_name_non_empty CHECK (length(trim(tester_name)) > 0); END IF; END $$;`,
    `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'early_access_tokens_usage_non_negative') THEN ALTER TABLE early_access_tokens ADD CONSTRAINT early_access_tokens_usage_non_negative CHECK (usage_count >= 0); END IF; END $$;`,
  ];
  for (const constraintSql of constraintStatements) {
    try {
      await pool.query(constraintSql);
    } catch (err) {
      const code = String((err as { code?: string })?.code || '');
      if (code === '42501' || code === '42P01' || code === '23514' || code === '42710') {
        continue;
      }
      throw err;
    }
  }

  // Promote existing Rayen Head Admin token row if present in `tokens` without the head-admin flag yet
  try {
    const headCheck = await pool.query<{ id: number }>(
      `SELECT id FROM tokens WHERE is_head_admin = true LIMIT 1`
    );
    if (headCheck.rows.length === 0) {
      const promotedByHint = await pool.query(
        `UPDATE tokens
         SET label = 'Head Admin Master Token',
             member_name = 'Rayen',
             is_head_admin = true,
             active = true,
             can_access_control = true,
             can_access_preview = true,
             expires_at = NULL
         WHERE token_hint LIKE '%7Pq2'`
      );
      if ((promotedByHint.rowCount ?? 0) === 0) {
        await pool.query(
          `UPDATE tokens
           SET label = 'Head Admin Master Token',
               member_name = 'Rayen',
               is_head_admin = true,
               active = true,
               can_access_control = true,
               can_access_preview = true,
               expires_at = NULL
           WHERE id = (
             SELECT id FROM tokens
             WHERE active = true AND can_access_control = true
             ORDER BY id ASC
             LIMIT 1
           )`
        );
      }
    }
  } catch {
    // Non-fatal if tokens table is empty or read-only
  }

  // 2. Backfill rich Arabic & French translations into rows whose translations_json is still empty
  const settingsRows = await db.select().from(siteSettings).limit(1);
  if (settingsRows[0] && isEmptyTranslations(settingsRows[0].translationsJson)) {
    await db
      .update(siteSettings)
      .set({
        translationsJson: JSON.stringify(SITE_SETTINGS_I18N),
        updatedAt: new Date(),
      })
      .where(eq(siteSettings.id, settingsRows[0].id));
  }

  const sectionRows = await db.select().from(homepageSections);
  for (const s of sectionRows) {
    if (!isEmptyTranslations(s.translationsJson)) continue;
    const preset = SECTION_I18N[s.sectionKey];
    if (!preset) continue;
    await db
      .update(homepageSections)
      .set({ translationsJson: JSON.stringify(preset) })
      .where(eq(homepageSections.id, s.id));
  }

  await Promise.all([
    backfillCategoryTable(newsCategories),
    backfillCategoryTable(gamingCategories),
    backfillCategoryTable(aiCategories),
    backfillCategoryTable(projectCategories),
  ]);

  const newsRows = await db.select().from(newsArticles);
  for (const n of newsRows) {
    if (!isEmptyTranslations(n.translationsJson)) continue;
    const preset = NEWS_I18N[n.slug];
    if (!preset) continue;
    await db
      .update(newsArticles)
      .set({ translationsJson: JSON.stringify(preset) })
      .where(eq(newsArticles.id, n.id));
  }

  const gamingRows = await db.select().from(gamingArticles);
  for (const g of gamingRows) {
    if (!isEmptyTranslations(g.translationsJson)) continue;
    const preset = GAMING_I18N[g.slug];
    if (!preset) continue;
    await db
      .update(gamingArticles)
      .set({ translationsJson: JSON.stringify(preset) })
      .where(eq(gamingArticles.id, g.id));
  }

  const promptRows = await db.select().from(aiPrompts);
  for (const p of promptRows) {
    const updates: Record<string, any> = {};
    if (isEmptyTranslations(p.translationsJson)) {
      const preset = PROMPTS_I18N[p.slug];
      if (preset) {
        updates.translationsJson = JSON.stringify(preset);
      }
    }
    const rawTools = (p.aiToolsJson || '').trim();
    if ((!rawTools || rawTools === '[]') && p.isSample) {
      const badge = (p.modelBadge || '').toUpperCase();
      const inferred: string[] = [];
      if (badge.includes('NANO BANANA')) inferred.push('nano-banana');
      if (badge.includes('GEMINI') || badge.includes('NANO BANANA')) inferred.push('gemini');
      if (badge.includes('CLAUDE')) inferred.push('claude');
      if (badge.includes('GPT') || badge.includes('CHATGPT')) inferred.push('chatgpt');
      if (badge.includes('KLING')) inferred.push('kling');
      if (inferred.length === 0) inferred.push('gemini', 'chatgpt');
      updates.aiToolsJson = JSON.stringify(Array.from(new Set(inferred)));
    }
    if (Object.keys(updates).length > 0) {
      await db.update(aiPrompts).set(updates).where(eq(aiPrompts.id, p.id));
    }
  }

  const projectRows = await db.select().from(projects);
  for (const pr of projectRows) {
    if (!isEmptyTranslations(pr.translationsJson)) continue;
    const preset = PROJECTS_I18N[pr.slug];
    if (!preset) continue;
    await db
      .update(projects)
      .set({ translationsJson: JSON.stringify(preset) })
      .where(eq(projects.id, pr.id));
  }

  const creatorRows = await db.select().from(creators);
  for (const c of creatorRows) {
    const updates: Record<string, any> = {};
    if (isEmptyTranslations(c.translationsJson)) {
      const preset = CREATOR_I18N_BY_ORDER[c.sortOrder];
      if (preset) {
        updates.translationsJson = JSON.stringify(preset);
      }
    }
    if (c.isSample) {
      try {
        const socials = JSON.parse(c.socialLinksJson || '{}');
        if (socials && typeof socials === 'object' && !('github' in socials)) {
          socials.github = 'https://github.com';
          updates.socialLinksJson = JSON.stringify(socials);
        }
      } catch {
        // Ignore malformed custom JSON
      }
    }
    if (Object.keys(updates).length > 0) {
      await db.update(creators).set(updates).where(eq(creators.id, c.id));
    }
  }

  // Link sample projects to sample creators once if none are linked yet
  const anyLinkedProject = projectRows.some((pr) => pr.creatorId != null);
  if (!anyLinkedProject && creatorRows.length > 0 && projectRows.length > 0) {
    const sortedCreators = [...creatorRows].sort((a, b) => a.sortOrder - b.sortOrder);
    for (let i = 0; i < projectRows.length; i++) {
      const pr = projectRows[i];
      if (!pr.isSample) continue;
      const targetCreator = sortedCreators[i % sortedCreators.length];
      if (targetCreator) {
        await db.update(projects).set({ creatorId: targetCreator.id }).where(eq(projects.id, pr.id));
      }
    }
  }

  // Ensure Discord & Telegram channels exist in social_links (non-destructive)
  await db
    .insert(socialLinks)
    .values([
      {
        platform: 'discord',
        label: 'Discord',
        url: 'https://discord.com',
        visible: true,
        sortOrder: 4,
        translationsJson: JSON.stringify(SOCIAL_I18N.discord),
      },
      {
        platform: 'telegram',
        label: 'Telegram',
        url: 'https://t.me',
        visible: true,
        sortOrder: 5,
        translationsJson: JSON.stringify(SOCIAL_I18N.telegram),
      },
    ])
    .onConflictDoNothing();

  const socialRows = await db.select().from(socialLinks);
  for (const sl of socialRows) {
    if (!isEmptyTranslations(sl.translationsJson)) continue;
    const preset = SOCIAL_I18N[sl.platform.toLowerCase()];
    if (!preset) continue;
    await db
      .update(socialLinks)
      .set({ translationsJson: JSON.stringify(preset) })
      .where(eq(socialLinks.id, sl.id));
  }

  i18nEnsured = true;
}
