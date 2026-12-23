import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  activityLogs,
  aiCategories,
  aiPrompts,
  aiTools,
  creators,
  gamingArticles,
  gamingCategories,
  homepageSections,
  mediaFiles,
  newsArticles,
  newsCategories,
  projectCategories,
  projects,
  siteSettings,
  socialLinks,
} from './schema.ts';
import { ensureI18nSchemaAndBackfill } from './i18nMigration.ts';

let seedPromise: Promise<{ seeded: boolean }> | null = null;
let seededInProcess = false;

const ASSETS = {
  hero: '/src/assets/images/hero_renzu_world_1795834665889.jpg',
  gamingHero: '/src/assets/images/gaming_featured_arena_1795834665825.jpg',
  gamingHardware: '/src/assets/images/gaming_hardware_esports_1795834666948.jpg',
  promptPortrait: '/src/assets/images/prompt_cyber_portrait_1795834668716.jpg',
  prompt3d: '/src/assets/images/prompt_3d_obsidian_mech_1795834669438.jpg',
  projectWorkstation: '/src/assets/images/project_software_interface_1795834669669.jpg',
  creatorFounder: '/src/assets/images/creator_founder_portrait_1796734209704.jpg',
  creatorEngineer: '/src/assets/images/creator_engineer_portrait_1796734203270.jpg',
  creatorDesigner: '/src/assets/images/creator_designer_portrait_1796734206522.jpg',
  creatorGaming: '/src/assets/images/creator_gaming_portrait_1796734205697.jpg',
};

export async function ensureSeeded(): Promise<{ seeded: boolean }> {
  if (seededInProcess) return { seeded: false };
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

const SAMPLE_CREATOR_PORTRAITS: Record<number, { avatarUrl: string; fullName?: string; roleTitle?: string; bio?: string }> = {
  0: {
    avatarUrl: ASSETS.creatorFounder,
    fullName: 'Founder & Director',
    roleTitle: 'Founder & Creative Director',
    bio: 'Leads creative vision, editorial direction, and brand architecture across the RENZU gaming and technology platform.',
  },
  1: {
    avatarUrl: ASSETS.creatorEngineer,
    fullName: 'Lead Platform Engineer',
    roleTitle: 'Full-Stack Developer',
    bio: 'Builds interactive web tools, gaming utilities, and high-performance full-stack infrastructure powering RENZU.',
  },
  2: {
    avatarUrl: ASSETS.creatorDesigner,
    fullName: 'Visual Art Director',
    roleTitle: 'Graphic Designer & AI Artist',
    bio: 'Crafts key art, dark obsidian design systems, and curated visual prompt compositions for the AI Prompt Studio.',
  },
  3: {
    avatarUrl: ASSETS.creatorGaming,
    fullName: 'Gaming Desk Editor',
    roleTitle: 'Gaming Content Creator',
    bio: 'Covers major game releases, tactical guides, frame-pacing hardware benchmarks, and community showcases.',
  },
};

async function upgradeLegacySampleCreators(): Promise<void> {
  // Gently backfill portraits & Instagram/X links on legacy unedited sample creators only
  const sampleRows = await db
    .select()
    .from(creators)
    .where(eq(creators.isSample, true));

  for (const row of sampleRows) {
    const preset = SAMPLE_CREATOR_PORTRAITS[row.sortOrder];
    if (!preset) continue;

    let parsedSocials: Record<string, string> = {};
    try {
      parsedSocials = JSON.parse(row.socialLinksJson || '{}') || {};
    } catch {
      parsedSocials = {};
    }

    const needsAvatar = !row.avatarUrl || !row.avatarUrl.trim();
    const needsInstagram = !parsedSocials.instagram || !parsedSocials.instagram.trim();
    const needsX = !parsedSocials.x || !parsedSocials.x.trim();
    const hasLegacyPlaceholderName = row.fullName.includes('(Placeholder)');

    if (!needsAvatar && !needsInstagram && !needsX && !hasLegacyPlaceholderName) {
      continue;
    }

    const nextSocials = {
      ...parsedSocials,
      instagram: needsInstagram ? 'https://instagram.com' : parsedSocials.instagram,
      x: needsX ? 'https://x.com' : parsedSocials.x,
    };

    await db
      .update(creators)
      .set({
        ...(needsAvatar ? { avatarUrl: preset.avatarUrl } : {}),
        ...(hasLegacyPlaceholderName
          ? {
              fullName: preset.fullName || row.fullName,
              roleTitle: preset.roleTitle || row.roleTitle,
              bio: preset.bio || row.bio,
            }
          : {}),
        socialLinksJson: JSON.stringify(nextSocials),
        updatedAt: new Date(),
      })
      .where(eq(creators.id, row.id));
  }

  // Upgrade legacy placeholder subtitle on the creators homepage section if untouched
  const creatorsSection = await db
    .select()
    .from(homepageSections)
    .where(eq(homepageSections.sectionKey, 'creators'))
    .limit(1);

  if (
    creatorsSection[0] &&
    creatorsSection[0].subtitle &&
    creatorsSection[0].subtitle.startsWith('Placeholder team roster')
  ) {
    await db
      .update(homepageSections)
      .set({
        subtitle:
          'The creative directors, engineers, visual artists, and gaming editors shaping the RENZU platform.',
        updatedAt: new Date(),
      })
      .where(eq(homepageSections.id, creatorsSection[0].id));
  }
}

async function ensureDefaultNewsCategories(): Promise<void> {
  await db
    .insert(newsCategories)
    .values([
      { name: 'Gaming News', slug: 'gaming-news', sortOrder: 0 },
      { name: 'Technology', slug: 'technology', sortOrder: 1 },
      { name: 'AI News', slug: 'ai-news', sortOrder: 2 },
      { name: 'Updates', slug: 'updates', sortOrder: 3 },
      { name: 'Community', slug: 'community', sortOrder: 4 },
    ])
    .onConflictDoNothing();
}

async function ensureDefaultAiTools(): Promise<void> {
  try {
    const existingTools = await db.select({ id: aiTools.id }).from(aiTools).limit(1);
    if (existingTools.length > 0) return;
    // Do not re-seed if an administrator explicitly managed/deleted ai_tool records
    const toolActivity = await db
      .select({ id: activityLogs.id })
      .from(activityLogs)
      .where(eq(activityLogs.entityType, 'ai_tool'))
      .limit(1);
    if (toolActivity.length > 0) return;

    await db
      .insert(aiTools)
      .values([
        { slug: 'nano-banana', name: 'Nano Banana', iconUrl: '', accentColor: '#FACC15', sortOrder: 0 },
        { slug: 'gemini', name: 'Gemini', iconUrl: '', accentColor: '#60A5FA', sortOrder: 1 },
        { slug: 'claude', name: 'Claude', iconUrl: '', accentColor: '#D97757', sortOrder: 2 },
        { slug: 'chatgpt', name: 'ChatGPT', iconUrl: '', accentColor: '#10A37F', sortOrder: 3 },
        { slug: 'kling', name: 'Kling', iconUrl: '', accentColor: '#22D3EE', sortOrder: 4 },
      ])
      .onConflictDoNothing();
  } catch (err: any) {
    // Gracefully skip if ai_tools table has not been pushed yet
    const code = String(err?.code || err?.cause?.code || '');
    if (code !== '42P01') {
      console.warn('[RENZU Seed] Skipping default AI tools seed:', err?.message || err);
    }
  }
}

async function runSeed(): Promise<{ seeded: boolean }> {
  await ensureI18nSchemaAndBackfill();
  const existing = await db.select({ id: siteSettings.id }).from(siteSettings).limit(1);
  if (existing.length > 0) {
    await ensureDefaultNewsCategories();
    await ensureDefaultAiTools();
    await upgradeLegacySampleCreators();
    seededInProcess = true;
    return { seeded: false };
  }

  // 1. Site Settings
  await db.insert(siteSettings).values({
    siteTitle: 'RENZU',
    siteTagline: 'Gaming. Creativity. Technology.',
    siteDescription:
      'Discover gaming content, explore the latest updates, experiment with AI prompts, and discover creative digital projects.',
    logoText: 'RENZU',
    logoUrl: '',
    faviconUrl: '',
    primaryColor: '#FF2020',
    secondaryColor: '#8B0000',
    footerText: '© 2026 RENZU. All Rights Reserved.',
    contactEmail: 'hello@renzu.example',
    contactUrl: '',
    seoKeywords: 'RENZU, gaming editorial, AI prompt library, creative tools, digital projects',
    privacyPolicy:
      'RENZU stores only essential platform content and operational records. We do not sell visitor data or run third-party advertising trackers. Administrators may update this policy at any time in Website Settings.',
    termsOfService:
      'All articles, prompts, and software resources on RENZU are published for creative, educational, and community use. External links point to third-party sites governed by their respective terms.',
  });

  // 2. Homepage Sections
  await db
    .insert(homepageSections)
    .values([
      {
        sectionKey: 'hero',
        title: 'ENTER THE WORLD OF RENZU.',
        subtitle: 'Gaming. Creativity. Technology. Everything in one place.',
        description:
          'Discover gaming content, explore the latest updates, experiment with AI prompts, and discover creative digital projects.',
        visible: true,
        sortOrder: 0,
        configJson: JSON.stringify({
          primaryCtaLabel: 'EXPLORE RENZU',
          primaryCtaUrl: '/gaming',
          secondaryCtaLabel: 'DISCOVER PROJECTS',
          secondaryCtaUrl: '/projects',
          backgroundImage: ASSETS.hero,
        }),
      },
      {
        sectionKey: 'about',
        title: 'WHAT IS RENZU?',
        subtitle: 'A unified digital platform built for players, prompt engineers, and independent creators.',
        description:
          'RENZU brings together editorial gaming coverage, a curated library of production-tested AI prompts, and original creative utilities—all published and managed from a single streamlined ecosystem.',
        visible: true,
        sortOrder: 1,
        configJson: JSON.stringify({
          cards: [
            {
              icon: 'gamepad',
              title: 'Gaming Intelligence',
              description:
                'In-depth release dispatches, patch breakdowns, performance tuning guides, and hardware perspectives built for competitive and story-driven players.',
            },
            {
              icon: 'sparkles',
              title: 'AI Prompt Studio',
              description:
                'Structured visual and creative prompts categorized by model, complete with negative prompts, lighting parameters, and one-click copy workflows.',
            },
            {
              icon: 'cpu',
              title: 'Creative Technology',
              description:
                'Purpose-built software tools, cross-platform utilities, and experimental digital releases engineered for speed, clarity, and everyday craft.',
            },
            {
              icon: 'layers',
              title: 'Independent Craft',
              description:
                'Designed with editorial restraint and technical rigor—giving creators, designers, and engineers a clean home for original work.',
            },
          ],
        }),
      },
      {
        sectionKey: 'news',
        title: "EXPLORE WHAT'S NEW.",
        subtitle: 'Latest dispatches across gaming, artificial intelligence, hardware, and platform updates.',
        description: '',
        visible: true,
        sortOrder: 2,
        configJson: JSON.stringify({ maxItems: 6, ctaLabel: 'EXPLORE ALL NEWS' }),
      },
      {
        sectionKey: 'creators',
        title: 'THE MINDS BEHIND RENZU.',
        subtitle: 'The creative directors, engineers, visual artists, and gaming editors shaping the RENZU platform.',
        description: '',
        visible: true,
        sortOrder: 3,
        configJson: JSON.stringify({}),
      },
      {
        sectionKey: 'social',
        title: 'FOLLOW THE RENZU UNIVERSE.',
        subtitle: 'Connect with our official channels for daily drops, prompt breakdowns, and project releases.',
        description: '',
        visible: true,
        sortOrder: 4,
        configJson: JSON.stringify({}),
      },
    ])
    .onConflictDoNothing();

  // 3. Categories
  await ensureDefaultNewsCategories();

  await db
    .insert(gamingCategories)
    .values([
      { name: 'Game Updates', slug: 'game-updates', sortOrder: 0 },
      { name: 'New Releases', slug: 'new-releases', sortOrder: 1 },
      { name: 'Gaming News', slug: 'gaming-news', sortOrder: 2 },
      { name: 'Game Guides', slug: 'game-guides', sortOrder: 3 },
      { name: 'Free Games', slug: 'free-games', sortOrder: 4 },
      { name: 'Gaming Tools', slug: 'gaming-tools', sortOrder: 5 },
      { name: 'Game Mods', slug: 'game-mods', sortOrder: 6 },
    ])
    .onConflictDoNothing();

  await db
    .insert(aiCategories)
    .values([
      { name: 'AI Photography', slug: 'ai-photography', sortOrder: 0 },
      { name: 'Portrait Generation', slug: 'portrait-generation', sortOrder: 1 },
      { name: 'Gaming Art', slug: 'gaming-art', sortOrder: 2 },
      { name: 'Logo Design', slug: 'logo-design', sortOrder: 3 },
      { name: 'Graphic Design', slug: 'graphic-design', sortOrder: 4 },
      { name: '3D Art', slug: '3d-art', sortOrder: 5 },
      { name: 'Cinematic Scenes', slug: 'cinematic-scenes', sortOrder: 6 },
      { name: 'Social Media Design', slug: 'social-media-design', sortOrder: 7 },
      { name: 'Image Editing', slug: 'image-editing', sortOrder: 8 },
      { name: 'AI Video', slug: 'ai-video', sortOrder: 9 },
    ])
    .onConflictDoNothing();

  await ensureDefaultAiTools();

  await db
    .insert(projectCategories)
    .values([
      { name: 'Android Apps', slug: 'android-apps', sortOrder: 0 },
      { name: 'Windows Software', slug: 'windows-software', sortOrder: 1 },
      { name: 'Web Applications', slug: 'web-applications', sortOrder: 2 },
      { name: 'Gaming Tools', slug: 'gaming-tools', sortOrder: 3 },
      { name: 'Utilities', slug: 'utilities', sortOrder: 4 },
      { name: 'Creative Tools', slug: 'creative-tools', sortOrder: 5 },
    ])
    .onConflictDoNothing();

  // 4. Seed two real downloadable sample files in media_files for Projects
  const presetBundleContent = JSON.stringify(
    {
      package: 'renzu-frame-telemetry-presets',
      version: '2.1.0',
      note: 'Sample configuration pack generated by RENZU for demonstration.',
      presets: [
        { name: 'Competitive 240Hz Low Latency', frameCap: 237, reflexMode: 'boost', hdr: false },
        { name: 'Cinematic OLED High Contrast', frameCap: 120, reflexMode: 'on', hdr: true },
        { name: 'Creator Capture 60fps Clean', frameCap: 60, reflexMode: 'off', hdr: false },
      ],
    },
    null,
    2
  );

  const shaderGuideContent = [
    'RENZU Prompt Craft Starter Pack (Sample Release)',
    '================================================',
    '',
    '1. Lighting Formula: Specify key light direction, rim color, and shadow falloff.',
    '2. Lens Language: Pair focal length (35mm, 50mm, 85mm) with aperture depth.',
    '3. Material Honesty: Name surface finishes (anodized aluminum, matte basalt, smoked glass).',
    '4. Aspect Ratios: Match 16:9 for hero compositions, 4:3 for editorial cards, 3:4 for portraits.',
    '',
    'Replace or remove this sample file anytime in /renzu-control -> Media Library.',
  ].join('\n');

  async function ensureSeedMediaFile(entry: {
    filename: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    folder: string;
    dataBase64: string;
  }): Promise<number | null> {
    const existingFile = await db
      .select({ id: mediaFiles.id })
      .from(mediaFiles)
      .where(eq(mediaFiles.filename, entry.filename))
      .limit(1);
    if (existingFile[0]) return existingFile[0].id;
    const inserted = await db.insert(mediaFiles).values(entry).returning({ id: mediaFiles.id });
    return inserted[0]?.id ?? null;
  }

  const presetMediaId = await ensureSeedMediaFile({
    filename: 'renzu-frame-presets-v2.1.0.json',
    originalName: 'renzu-frame-presets-v2.1.0.json',
    mimeType: 'application/json',
    sizeBytes: Buffer.byteLength(presetBundleContent, 'utf8'),
    folder: 'projects',
    dataBase64: Buffer.from(presetBundleContent, 'utf8').toString('base64'),
  });

  const starterKitMediaId = await ensureSeedMediaFile({
    filename: 'renzu-prompt-starter-kit.txt',
    originalName: 'renzu-prompt-starter-kit.txt',
    mimeType: 'text/plain',
    sizeBytes: Buffer.byteLength(shaderGuideContent, 'utf8'),
    folder: 'projects',
    dataBase64: Buffer.from(shaderGuideContent, 'utf8').toString('base64'),
  });

  // 5. News Articles (clearly marked isSample: true)
  await db
    .insert(newsArticles)
    .values([
      {
        title: 'Next-Generation Path Tracing Reaches Mainstream 1440p Gaming',
        slug: 'next-generation-path-tracing-mainstream-1440p',
        excerpt:
          'Neural reconstruction pipelines and hardware ray reordering are closing the gap between offline cinema renders and real-time 120fps gameplay.',
        content: `Real-time lighting has crossed a decisive inflection point. Over the past twelve months, game studios have shifted away from baked lightmaps and screen-space reflections toward unified neural path-tracing architectures that scale gracefully on mid-range GPUs.

The key breakthrough is not raw ray count, but smarter sample reuse. By combining spatiotemporal reservoir resampling with multi-frame denoising trained on physically accurate material responses, engines now preserve crisp reflections on wet asphalt, brushed aluminum, and translucent glass without ghosting during rapid camera pans.

For competitive players, frame pacing matters even more than peak visual fidelity. Modern rendering pipelines decouple simulation ticks from presentation frames, keeping input latency under eight milliseconds even when dynamic global illumination is active.

As these toolchains mature across open engines, small independent teams can achieve atmospheric cinematography once reserved for flagship AAA productions.`,
        coverImage: ASSETS.gamingHero,
        category: 'Technology',
        tags: 'path-tracing, graphics, rendering, 1440p',
        author: 'RENZU Editorial',
        status: 'published',
        featured: true,
        isSample: true,
        readingTimeMinutes: 4,
      },
      {
        title: 'Designing High-Precision Visual Prompts for Multimodal Image Models',
        slug: 'designing-high-precision-visual-prompts-multimodal',
        excerpt:
          'Why concise lighting, lens geometry, and surface material cues outperform bloated keyword lists in modern image generation workflows.',
        content: `Prompt engineering for visual models has evolved far beyond stringing together dozens of quality buzzwords. Contemporary multimodal architectures parse natural spatial relationships, camera physics, and material textures directly from structured prose.

When directing a scene, begin with the primary subject and architectural framing, then specify a single dominant light source and one secondary rim accent. Defining surface finishes—such as bead-blasted aluminum, matte slate, or smoked optical glass—produces far more coherent reflections than generic descriptors.

Equally important is negative constraint discipline. Rather than listing twenty unrelated exclusions, target only the visual artifacts specific to your lighting setup, such as over-saturated highlights or artificial lens flare.

Explore the RENZU AI Prompt Library to test structured templates across Gemini, Nano Banana Pro, Flux, and Midjourney.`,
        coverImage: ASSETS.promptPortrait,
        category: 'AI News',
        tags: 'ai-prompts, gemini, photography, workflow',
        author: 'RENZU Editorial',
        status: 'published',
        featured: false,
        isSample: true,
        readingTimeMinutes: 3,
      },
      {
        title: 'Low-Latency Peripheral Ergonomics: What Actually Changes Aim Consistency',
        slug: 'low-latency-peripheral-ergonomics-aim-consistency',
        excerpt:
          'Separating measurable sensor tracking and switch actuation data from marketing specs in modern competitive desk setups.',
        content: `Competitive gaming peripherals have reached a plateau in raw DPI specifications, shifting engineering focus toward motion sync stability, switch consistency, and acoustic dampening.

In controlled tracking benchmarks, weight distribution and skate friction uniformity influence micro-adjustments far more than theoretical polling ceilings. Pairing a balanced matte-surface pad with an optically calibrated wireless receiver eliminates erratic deceleration during long sessions.

On the keyboard side, Hall-effect magnetic switches allow per-key actuation curves and rapid trigger reset points tuned to individual movement styles. Whether strafing in tactical shooters or chaining inputs in rhythm arenas, deterministic reset behavior reduces finger fatigue over tournament-length blocks.

We break down practical calibration steps inside the Gaming Zone.`,
        coverImage: ASSETS.gamingHardware,
        category: 'Gaming News',
        tags: 'esports, peripherals, hardware, latency',
        author: 'RENZU Editorial',
        status: 'published',
        featured: false,
        isSample: true,
        readingTimeMinutes: 4,
      },
      {
        title: 'Welcome to RENZU: Inside Our Unified Creative & Gaming Platform',
        slug: 'welcome-to-renzu-unified-creative-gaming-platform',
        excerpt:
          'Introducing a dark-mode digital magazine, prompt discovery studio, and software showcase backed by real-time publishing.',
        content: `RENZU was architected around a simple principle: gaming journalism, AI creative direction, and independent software tools belong in a single cohesive environment rather than scattered across disconnected feeds.

Every section of the platform—from the Gaming Zone editorial grid to the AI Prompt Library and Projects marketplace—is powered by a persistent cloud database and managed through a private control dashboard.

This sample dispatch demonstrates the article reading experience, including automatic reading time calculation, structured typography, share links, and related story discovery. Administrators can edit or replace all demonstration posts directly from the control panel.`,
        coverImage: ASSETS.hero,
        category: 'Updates',
        tags: 'renzu, platform, release, community',
        author: 'RENZU Editorial',
        status: 'published',
        featured: false,
        isSample: true,
        readingTimeMinutes: 3,
      },
    ])
    .onConflictDoNothing();

  // 6. Gaming Articles
  await db
    .insert(gamingArticles)
    .values([
      {
        title: 'Obsidian Protocol: Tactical Extraction Enters Open Technical Test',
        slug: 'obsidian-protocol-tactical-extraction-open-test',
        description:
          'A deep look at vertical urban combat, dynamic weather acoustics, and zero-HUD squad coordination in this season’s standout tactical showcase.',
        content: `Obsidian Protocol strips away arcade clutter in favor of deliberate positioning, audio-driven reconnaissance, and brutalist vertical level design. Set across rain-drenched megastructures illuminated only by emergency beacons, every squad decision carries immediate tactical weight.

During our technical preview, dynamic rainfall actively altered sightlines and footstep propagation across steel catwalks and concrete rooftops. Players who coordinate flank timing around environmental noise gain a decisive edge without relying on screen-filling radar overlays.

Performance tuning proved equally impressive: native frame pacing held steady at 144Hz on mid-tier hardware, with clean upscaling presets and granular FOV, motion blur, and shadow cascade controls exposed in the first-launch menu.

Note: This is a demonstration editorial entry showcasing the RENZU Gaming Zone layout. Configure real official links or replace this article anytime in /renzu-control.`,
        coverImage: ASSETS.gamingHero,
        galleryJson: JSON.stringify([ASSETS.gamingHero, ASSETS.hero]),
        category: 'New Releases',
        tags: 'tactical, sci-fi, multiplayer, technical-test',
        author: 'RENZU Gaming Desk',
        externalUrl: 'https://store.steampowered.com/',
        downloadUrl: '',
        ctaLabel: 'VISIT OFFICIAL WEBSITE',
        secondaryCtaLabel: 'LEARN MORE',
        secondaryCtaUrl: 'https://www.pcgamingwiki.com/',
        status: 'published',
        featured: true,
        isSample: true,
        readingTimeMinutes: 5,
      },
      {
        title: 'Complete Frame-Time Optimization Guide for 240Hz Competitive Monitors',
        slug: 'frame-time-optimization-guide-240hz-monitors',
        description:
          'Eliminate micro-stutter, configure variable refresh rate ceilings accurately, and stabilize 1% low frame times across DirectX 12 titles.',
        content: `High average frame rates mean very little if 1% low frametimes spike mid-duel. Achieving silky motion clarity on 240Hz and 360Hz panels requires balancing GPU utilization below 95% so the render queue never saturates.

Start by setting an in-engine frame rate cap roughly 3–5 frames below your monitor’s maximum refresh rate when using G-SYNC or FreeSync. This keeps presentation locked inside the variable refresh window without engaging traditional vertical sync buffering.

Next, audit background overlays, shader cache locations, and power plan profiles. Pre-compiling pipeline shaders before entering ranked lobbies removes the traversal stutter commonly blamed on network jitter.

Benchmark each change individually using a 60-second frametime graph to confirm measurable improvement.`,
        coverImage: ASSETS.gamingHardware,
        galleryJson: JSON.stringify([ASSETS.gamingHardware]),
        category: 'Game Guides',
        tags: '240hz, optimization, frametime, pc-gaming',
        author: 'RENZU Gaming Desk',
        externalUrl: 'https://blurbusters.com/',
        downloadUrl: '',
        ctaLabel: 'LEARN MORE',
        secondaryCtaLabel: '',
        secondaryCtaUrl: '',
        status: 'published',
        featured: false,
        isSample: true,
        readingTimeMinutes: 6,
      },
      {
        title: 'Patch 4.2 Balance Breakdown: Mobility Meta & Weapon Recoil Rework',
        slug: 'patch-4-2-balance-breakdown-mobility-rework',
        description:
          'How revised sprint-to-fire curves and mid-range recoil tuning reshape squad compositions across competitive ladders.',
        content: `Seasonal balance patches often nudge numbers marginally, yet Patch 4.2 overhauls core movement pacing. Sprint-to-fire delays have been tightened across compact carbines while long-range marksman platforms now demand steadier stance control.

In practice, teams can no longer rely on passive sightline locks for the entire round. Coordinated utility entries and faster mid-map rotations are rewarded, opening space for aggressive recon roles that had fallen out of favor over the previous two splits.

Review the official patch notes via the link below and test recoil patterns in the firing range before queuing ranked.`,
        coverImage: ASSETS.hero,
        galleryJson: JSON.stringify([ASSETS.hero]),
        category: 'Game Updates',
        tags: 'patch-notes, esports, balance, meta',
        author: 'RENZU Gaming Desk',
        externalUrl: '',
        downloadUrl: '',
        ctaLabel: 'LEARN MORE',
        secondaryCtaLabel: '',
        secondaryCtaUrl: '',
        status: 'published',
        featured: false,
        isSample: true,
        readingTimeMinutes: 4,
      },
      {
        title: 'Open-Source Frame Pacing & Input Latency Telemetry Utilities',
        slug: 'open-source-frame-pacing-telemetry-utilities',
        description:
          'A curated overview of lightweight, open-source overlay tools for diagnosing GPU bottlenecks and CPU thread contention.',
        content: `Understanding why a game stutters begins with clean instrumentation. Open-source performance overlays let PC players inspect frame-time graphs, VRAM allocation, and per-core CPU load with minimal overhead.

Unlike bloated companion suites, modern minimal overlays write CSV capture logs you can compare side-by-side after driver updates or graphics preset changes. Look for tools that distinguish CPU wait time from GPU busy time so you know immediately whether to lower geometry detail or shadow resolution.

Always download diagnostic utilities directly from their verified open-source repositories.`,
        coverImage: ASSETS.projectWorkstation,
        galleryJson: JSON.stringify([ASSETS.projectWorkstation]),
        category: 'Gaming Tools',
        tags: 'tools, benchmarks, open-source, overlays',
        author: 'RENZU Gaming Desk',
        externalUrl: 'https://github.com/',
        downloadUrl: '',
        ctaLabel: 'VISIT OFFICIAL WEBSITE',
        secondaryCtaLabel: '',
        secondaryCtaUrl: '',
        status: 'published',
        featured: false,
        isSample: true,
        readingTimeMinutes: 4,
      },
    ])
    .onConflictDoNothing();

  // 7. AI Prompts
  await db
    .insert(aiPrompts)
    .values([
      {
        title: 'Crimson Rim-Lit Editorial Director Portrait',
        slug: 'crimson-rim-lit-editorial-director-portrait',
        description:
          'High-contrast studio portrait sculpted by a razor-thin crimson rim light against deep matte obsidian, capturing Leica 50mm optical depth.',
        previewImage: ASSETS.promptPortrait,
        promptText:
          'High-fashion editorial dark studio portrait photography of a futuristic creative director wearing minimalist matte-black optical visor glasses, sculpted by a single dramatic crimson red rim light (#FF2020) against a pitch-black obsidian backdrop, subtle micro-contrast on structured technical wool collar, authentic skin texture, fine 35mm film grain, shot on Leica SL2-S 50mm f/1.4, razor-sharp focus, luxury commercial campaign aesthetic.',
        negativePrompt:
          'plastic skin, oversaturated neon pink or cyan, cartoon, blurry eyes, watermark, text overlay, harsh flash glare, low resolution',
        recommendedSettings: 'Aspect Ratio: 4:3 or 3:4 | Style Raw | Lighting: Single Rim Key | Temperature: Balanced',
        referenceImagesJson: JSON.stringify([ASSETS.promptPortrait]),
        category: 'Portrait Generation',
        modelBadge: 'GEMINI',
        aiToolUrl: 'https://aistudio.google.com/',
        tags: 'portrait, studio, crimson, editorial, leica',
        status: 'published',
        featured: true,
        isSample: true,
      },
      {
        title: 'Obsidian Carbon & Smoked Ruby Kinetic Sculpture',
        slug: 'obsidian-carbon-smoked-ruby-kinetic-sculpture',
        description:
          'Industrial 3D hardware sculpture suspending woven carbon fiber, brushed titanium joints, and a translucent ruby glass core.',
        previewImage: ASSETS.prompt3d,
        promptText:
          'Ultra-detailed 3D industrial design render of a suspended kinetic obsidian carbon-fiber sculpture with CNC-machined brushed titanium joints and a translucent smoked ruby-red borosilicate glass core, hovering inside a pitch-black brutalist concrete gallery, precise overhead softbox reflection and subtle crimson internal refraction, Octane Render, ray-traced caustics, 8k product visualization.',
        negativePrompt:
          'pastel colors, floating bubbles, cluttered background, low poly, noisy shadows, text, brand logos',
        recommendedSettings: 'Aspect Ratio: 4:3 | Guidance: 7.5 | Octane / Path-Traced Look',
        referenceImagesJson: JSON.stringify([ASSETS.prompt3d]),
        category: '3D Art',
        modelBadge: 'NANO BANANA PRO',
        aiToolUrl: 'https://aistudio.google.com/',
        tags: '3d-art, industrial-design, carbon-fiber, render',
        status: 'published',
        featured: true,
        isSample: true,
      },
      {
        title: 'Brutalist Megalopolis Tactical Key Art',
        slug: 'brutalist-megalopolis-tactical-key-art',
        description:
          'Rain-soaked rooftop key art framing an armored scout against monolithic storm-lit towers and crimson atmospheric beacons.',
        previewImage: ASSETS.gamingHero,
        promptText:
          'Next-gen tactical sci-fi video game key art, lone armored specialist standing on a rain-slicked dark basalt rooftop overlooking a sprawling brutalist nocturnal metropolis, distant crimson red aviation beacons piercing heavy storm clouds, volumetric fog, wet reflections, cinematic 24mm wide-angle lens, Unreal Engine 5 path-traced lighting, moody dark slate and crimson color grading, no HUD, no text.',
        negativePrompt: 'HUD elements, UI text, anime shading, daytime sky, oversaturated cyberpunk purple',
        recommendedSettings: 'Aspect Ratio: 16:9 | Stylize: 250 | Quality: High',
        referenceImagesJson: JSON.stringify([ASSETS.gamingHero]),
        category: 'Gaming Art',
        modelBadge: 'MIDJOURNEY',
        aiToolUrl: 'https://www.midjourney.com/',
        tags: 'gaming-art, key-art, sci-fi, cinematic, rain',
        status: 'published',
        featured: false,
        isSample: true,
      },
      {
        title: 'Monolithic Obsidian Sanctuary Architecture',
        slug: 'monolithic-obsidian-sanctuary-architecture',
        description:
          'Architectural wide-shot of monolithic matte-black towers cut by volumetric crimson seams reflecting across wet slate.',
        previewImage: ASSETS.hero,
        promptText:
          'Cinematic wide-angle architectural photography of a monolithic matte-black carbon and dark basalt technology sanctuary emerging from atmospheric mountain mist, vertical razor-thin crimson red recessed architectural lighting reflecting across wet dark stone walkways, moody overcast sky, monumental brutalist scale, sharp geometric lines, 8k commercial launch visual, no text.',
        negativePrompt: 'people, crowds, bright sunlight, warm beige, lens flare clutter, text, logos',
        recommendedSettings: 'Aspect Ratio: 16:9 | Steps: 32 | CFG: 6.5',
        referenceImagesJson: JSON.stringify([ASSETS.hero]),
        category: 'Cinematic Scenes',
        modelBadge: 'FLUX',
        aiToolUrl: 'https://blackforestlabs.ai/',
        tags: 'architecture, brutalist, cinematic, obsidian',
        status: 'published',
        featured: false,
        isSample: true,
      },
      {
        title: 'CNC Matte-Black Gaming Hardware Desk Still Life',
        slug: 'cnc-matte-black-gaming-hardware-desk-still-life',
        description:
          'Commercial studio still life highlighting machined aluminum peripherals on fractured slate with subtle crimson underglow.',
        previewImage: ASSETS.gamingHardware,
        promptText:
          'Luxury dark commercial studio product photography of a custom matte-black CNC aluminum tenkeyless mechanical keyboard and ergonomic wireless esports mouse resting on a raw fractured dark slate slab, faint crimson red switch underglow reflecting on matte PBT keycaps, dramatic soft directional side light, 85mm macro lens, shallow depth of field, ultra-clean hardware campaign look, zero logos or text.',
        negativePrompt: 'rainbow RGB, cluttered cables, messy desk, bright white wall, watermark, logos',
        recommendedSettings: 'Aspect Ratio: 4:3 | High Detail | Photoreal Mode',
        referenceImagesJson: JSON.stringify([ASSETS.gamingHardware]),
        category: 'AI Photography',
        modelBadge: 'GPT IMAGE',
        aiToolUrl: 'https://openai.com/',
        tags: 'product-photography, hardware, keyboard, dark-studio',
        status: 'published',
        featured: false,
        isSample: true,
      },
      {
        title: 'Minimalist Obsidian Hardware & Rotary Controller Showcase',
        slug: 'minimalist-obsidian-hardware-rotary-controller',
        description:
          'Frameless dark workstation display and anodized rotary dial staged on volcanic rock for software launch banners.',
        previewImage: ASSETS.projectWorkstation,
        promptText:
          'Minimalist dark studio photography of a frameless matte-black aluminum workstation monitor and precision anodized black rotary dial controller resting on a chiseled volcanic basalt stone pedestal, subtle deep crimson ambient halo glowing softly against a dark textured plaster wall behind, architectural lighting, high contrast, ultra-clean software showcase aesthetic, no readable text.',
        negativePrompt: 'text on screen, bright colorful icons, plastic gloss, crooked perspective, clutter',
        recommendedSettings: 'Aspect Ratio: 16:9 | Sampler: DPM++ 2M Karras | Steps: 30',
        referenceImagesJson: JSON.stringify([ASSETS.projectWorkstation]),
        category: 'Graphic Design',
        modelBadge: 'STABLE DIFFUSION',
        aiToolUrl: 'https://stability.ai/',
        tags: 'hardware, minimal, showcase, product, studio',
        status: 'published',
        featured: false,
        isSample: true,
      },
    ])
    .onConflictDoNothing();

  // 8. Projects
  await db
    .insert(projects)
    .values([
      {
        name: 'RENZU Frame Telemetry Pack',
        slug: 'renzu-frame-telemetry-pack',
        shortDescription:
          'Curated display and frame-cap JSON profiles for competitive 240Hz, OLED HDR, and creator capture workflows.',
        fullDescription: `RENZU Frame Telemetry Pack is a lightweight, transparent preset collection designed to standardize display refresh caps, low-latency driver toggles, and clean capture profiles across gaming workstations.

Every preset is stored in human-readable JSON so players and technical creators can inspect, version, and adapt configurations without installing heavy background bloatware.

Click Download below to retrieve the live file directly from RENZU's persistent PostgreSQL media vault, or upload your own application installers and archives inside /renzu-control.`,
        iconUrl: '',
        previewImage: ASSETS.projectWorkstation,
        screenshotsJson: JSON.stringify([ASSETS.projectWorkstation, ASSETS.gamingHardware]),
        category: 'Gaming Tools',
        version: '2.1.0',
        platformBadge: 'WINDOWS / JSON',
        supportedPlatforms: 'Windows 11, Windows 10, Cross-Platform JSON',
        fileSize: '1 KB (Sample Preset)',
        featuresJson: JSON.stringify([
          'Competitive 240Hz G-SYNC / FreeSync frametime cap profile',
          'OLED HDR calibrated 120fps cinema preset',
          'Zero-bloat human-readable JSON format',
          'Direct persistent download served from RENZU Media Vault',
        ]),
        changelog: `v2.1.0 — Added Creator Capture 60fps clean preset and updated Reflex Boost parameters.\nv2.0.0 — Standardized schema for cross-monitor profile imports.`,
        systemRequirements: 'Any modern PC gaming setup; compatible with standard display tuning utilities.',
        downloadUrl: presetMediaId ? `/api/media/${presetMediaId}/download` : '',
        mediaFileId: presetMediaId,
        githubUrl: 'https://github.com/',
        showGithub: true,
        websiteUrl: '',
        docsUrl: '',
        status: 'published',
        featured: true,
        isSample: true,
      },
      {
        name: 'RENZU Prompt Craft Starter Kit',
        slug: 'renzu-prompt-craft-starter-kit',
        shortDescription:
          'Structured reference guide for lighting direction, optical lens framing, and surface material vocabularies in AI generation.',
        fullDescription: `Built alongside the RENZU AI Prompt Library, the Prompt Craft Starter Kit distills repeatable cinematography and industrial design vocabulary into a quick-reference desk guide.

Use it as a blueprint when authoring new prompts for Gemini, Nano Banana Pro, Midjourney, or Flux—keeping results consistent across portraits, hardware renders, and game concept art.

Administrators can replace this downloadable reference file with PDFs, ZIP packs, APKs, or release links from the Projects manager.`,
        iconUrl: '',
        previewImage: ASSETS.prompt3d,
        screenshotsJson: JSON.stringify([ASSETS.prompt3d, ASSETS.promptPortrait]),
        category: 'Creative Tools',
        version: '1.4.0',
        platformBadge: 'MULTI-PLATFORM',
        supportedPlatforms: 'Web, macOS, Windows, Android',
        fileSize: '1 KB (Sample Guide)',
        featuresJson: JSON.stringify([
          'Lighting direction & rim-light balance formula',
          'Optical focal length & depth-of-field cheat sheet',
          'Material honesty checklist for photorealistic renders',
          'Aspect ratio matrix matched to editorial and hero frames',
        ]),
        changelog: `v1.4.0 — Added aspect ratio matrix for 16:9 hero and 4:3 editorial cards.\nv1.2.0 — Expanded surface material descriptors for dark obsidian lighting.`,
        systemRequirements: 'Any plain-text viewer, Markdown editor, or mobile reader.',
        downloadUrl: starterKitMediaId ? `/api/media/${starterKitMediaId}/download` : '',
        mediaFileId: starterKitMediaId,
        githubUrl: '',
        websiteUrl: '',
        docsUrl: '',
        status: 'published',
        featured: false,
        isSample: true,
      },
      {
        name: 'PulseDeck Macro Companion',
        slug: 'pulsedeck-macro-companion',
        shortDescription:
          'Sample desktop utility listing demonstrating software versioning, changelogs, screenshots, and release links.',
        fullDescription: `PulseDeck Macro Companion is a demonstration project entry illustrating how RENZU presents Windows desktop utilities, audio routing decks, and hardware control tools.

Each project detail view supports a full feature breakdown, screenshot gallery, release changelog, system requirements, and verified official links to GitHub, documentation, or direct uploaded installers.`,
        iconUrl: '',
        previewImage: ASSETS.gamingHardware,
        screenshotsJson: JSON.stringify([ASSETS.gamingHardware, ASSETS.projectWorkstation]),
        category: 'Windows Software',
        version: '0.9.4',
        platformBadge: 'WINDOWS',
        supportedPlatforms: 'Windows 11 (x64)',
        fileSize: 'Sample Listing',
        featuresJson: JSON.stringify([
          'Low-overhead rotary encoder and hotkey macro profiles',
          'Per-application automatic profile switching',
          'Dark minimalist tray interface with zero telemetry',
        ]),
        changelog: `v0.9.4 — Sample changelog entry ready to customize in /renzu-control.`,
        systemRequirements: 'Windows 10/11 64-bit, 100MB RAM',
        downloadUrl: '',
        mediaFileId: null,
        githubUrl: 'https://github.com/',
        showGithub: true,
        websiteUrl: '',
        docsUrl: '',
        status: 'published',
        featured: false,
        isSample: true,
      },
      {
        name: 'Kuro Palette & Shader Explorer',
        slug: 'kuro-palette-shader-explorer',
        shortDescription:
          'Sample web application showcase for high-contrast dark UI color grading and WCAG contrast verification.',
        fullDescription: `Kuro Palette & Shader Explorer is a demonstration Web Application listing designed to showcase browser-native creative utilities on RENZU.

Publish your own web apps, Android APKs, or Windows builds anytime through /renzu-control with custom icons, screenshots, and direct downloads.`,
        iconUrl: '',
        previewImage: ASSETS.hero,
        screenshotsJson: JSON.stringify([ASSETS.hero]),
        category: 'Web Applications',
        version: '1.0.2',
        platformBadge: 'WEB',
        supportedPlatforms: 'Modern Desktop & Mobile Browsers',
        fileSize: 'Web App',
        featuresJson: JSON.stringify([
          'Real-time WCAG AA/AAA dark-surface contrast calibration',
          'Exportable CSS custom properties and Tailwind v4 tokens',
          'Zero-install browser workspace',
        ]),
        changelog: `v1.0.2 — Initial demonstration listing.`,
        systemRequirements: 'Chrome, Firefox, Safari, or Edge (latest version)',
        downloadUrl: '',
        mediaFileId: null,
        githubUrl: '',
        websiteUrl: 'https://developer.mozilla.org/',
        docsUrl: '',
        status: 'published',
        featured: false,
        isSample: true,
      },
    ])
    .onConflictDoNothing();

  // 9. Seeded Team & Creators (editable and replaceable from /renzu-control -> Creators)
  const existingCreators = await db.select({ id: creators.id }).from(creators).limit(1);
  if (existingCreators.length === 0) {
    await db.insert(creators).values([
      {
        fullName: 'Founder & Director',
        roleTitle: 'Founder & Creative Director',
        bio: 'Leads creative vision, editorial direction, and brand architecture across the RENZU gaming and technology platform.',
        avatarUrl: ASSETS.creatorFounder,
        portfolioUrl: '',
        socialLinksJson: JSON.stringify({
          github: 'https://github.com',
          instagram: 'https://instagram.com',
          x: 'https://x.com',
        }),
        sortOrder: 0,
        visible: true,
        verified: true,
        isSample: true,
      },
      {
        fullName: 'Lead Platform Engineer',
        roleTitle: 'Full-Stack Developer',
        bio: 'Builds interactive web tools, gaming utilities, and high-performance full-stack infrastructure powering RENZU.',
        avatarUrl: ASSETS.creatorEngineer,
        portfolioUrl: '',
        socialLinksJson: JSON.stringify({
          github: 'https://github.com',
          instagram: 'https://instagram.com',
          x: 'https://x.com',
        }),
        sortOrder: 1,
        visible: true,
        verified: true,
        isSample: true,
      },
      {
        fullName: 'Visual Art Director',
        roleTitle: 'Graphic Designer & AI Artist',
        bio: 'Crafts key art, dark obsidian design systems, and curated visual prompt compositions for the AI Prompt Studio.',
        avatarUrl: ASSETS.creatorDesigner,
        portfolioUrl: '',
        socialLinksJson: JSON.stringify({
          github: 'https://github.com',
          instagram: 'https://instagram.com',
          x: 'https://x.com',
        }),
        sortOrder: 2,
        visible: true,
        verified: true,
        isSample: true,
      },
      {
        fullName: 'Gaming Desk Editor',
        roleTitle: 'Gaming Content Creator',
        bio: 'Covers major game releases, tactical guides, frame-pacing hardware benchmarks, and community showcases.',
        avatarUrl: ASSETS.creatorGaming,
        portfolioUrl: '',
        socialLinksJson: JSON.stringify({
          github: 'https://github.com',
          instagram: 'https://instagram.com',
          x: 'https://x.com',
        }),
        sortOrder: 3,
        visible: true,
        verified: true,
        isSample: true,
      },
    ]);
  }

  // 10. Social Media Links (editable URLs, left neutral until real official URLs are configured)
  await db
    .insert(socialLinks)
    .values([
      { platform: 'facebook', label: 'Facebook', url: 'https://facebook.com', visible: true, sortOrder: 0 },
      { platform: 'instagram', label: 'Instagram', url: 'https://instagram.com', visible: true, sortOrder: 1 },
      { platform: 'x', label: 'X', url: 'https://x.com', visible: true, sortOrder: 2 },
      { platform: 'youtube', label: 'YouTube', url: 'https://youtube.com', visible: true, sortOrder: 3 },
      { platform: 'discord', label: 'Discord', url: 'https://discord.com', visible: true, sortOrder: 4 },
      { platform: 'telegram', label: 'Telegram', url: 'https://t.me', visible: true, sortOrder: 5 },
    ])
    .onConflictDoNothing();

  await ensureI18nSchemaAndBackfill();
  seededInProcess = true;
  return { seeded: true };
}
