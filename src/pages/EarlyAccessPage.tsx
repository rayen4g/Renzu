import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { useEarlyAccess } from '../context/EarlyAccessContext';
import { usePlatform } from '../context/PlatformContext';
import { useLanguage } from '../context/LanguageContext';
import { RenzuLogo } from '../components/RenzuLogo';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { ParticleField } from '../components/ParticleField';
import { Header } from '../components/Header';
import { GlobalSearchModal } from '../components/GlobalSearchModal';
import { Footer } from '../components/Footer';
import { EarlyAccessBanner } from '../components/EarlyAccessBanner';
import {
  AmbientPointerSpotlight,
  AnimatedHorizonBeam,
  PageEntrance,
  RENZU_EASE,
  ScrollProgressBar,
} from '../components/MotionPrimitives';
import { HomePage } from './HomePage';
import { formatDate } from '../lib/api';

const EA_COPY = {
  en: {
    kicker: 'RENZU Early Access Program',
    gateTitle: 'Enter your Early Access token',
    gateSubtitle:
      'Private preview access reserved for invited testers selected by the RENZU creators ahead of public launch.',
    tokenLabel: 'Early Access Token',
    tokenPlaceholder: 'Paste your invitation token',
    submit: 'Verify Access Token',
    verifying: 'Verifying token...',
    backHome: 'Back to Public Page',
    welcomeKicker: 'Invitation Confirmed',
    welcomePrefix: 'Welcome,',
    welcomeSubheadline: 'to the Early Access of RENZU',
    welcomeMessage: 'You have been chosen by the creators to test the app.',
    validUntil: 'Access valid until',
    nextCta: 'Next',
    nextHint: 'Continue to Early Access Home',
  },
  fr: {
    kicker: 'Programme Accès Anticipé RENZU',
    gateTitle: 'Entrez votre jeton d’accès anticipé',
    gateSubtitle:
      'Accès privé réservé aux testeurs invités sélectionnés par les créateurs de RENZU avant le lancement officiel.',
    tokenLabel: 'Jeton d’accès anticipé',
    tokenPlaceholder: 'Collez votre jeton d’invitation',
    submit: 'Vérifier le jeton',
    verifying: 'Vérification en cours...',
    backHome: 'Retour à la page publique',
    welcomeKicker: 'Invitation confirmée',
    welcomePrefix: 'Bienvenue,',
    welcomeSubheadline: 'dans l’Accès Anticipé de RENZU',
    welcomeMessage: 'Vous avez été choisi par les créateurs pour tester l’application.',
    validUntil: 'Accès valide jusqu’au',
    nextCta: 'Suivant',
    nextHint: 'Accéder à l’accueil Accès Anticipé',
  },
  ar: {
    kicker: 'برنامج الوصول المبكر لـ RENZU',
    gateTitle: 'أدخل رمز الوصول المبكر الخاص بك',
    gateSubtitle:
      'وصول تجريبي خاص مخصّص للمختبرين الذين تم اختيارهم من قِبل صُنّاع RENZU قبل الإطلاق الرسمي.',
    tokenLabel: 'رمز الوصول المبكر',
    tokenPlaceholder: 'ألصق رمز الدعوة الخاص بك',
    submit: 'تحقق من الرمز',
    verifying: 'جارٍ التحقق من الرمز...',
    backHome: 'العودة إلى الصفحة العامة',
    welcomeKicker: 'تم تأكيد الدعوة',
    welcomePrefix: 'مرحباً بك،',
    welcomeSubheadline: 'في الوصول المبكر لمنصة RENZU',
    welcomeMessage: 'لقد تم اختيارك من قِبل صُنّاع المنصة لتجربة التطبيق.',
    validUntil: 'صلاحية الوصول حتى',
    nextCta: 'التالي',
    nextHint: 'الانتقال إلى الصفحة الرئيسية للوصول المبكر',
  },
} as const;

export function EarlyAccessPage() {
  const { session, checking, hasChecked, pendingWelcome, verifyToken, completeWelcome } = useEarlyAccess();
  const { data: platformData, notify } = usePlatform();
  const { language } = useLanguage();
  const copy = EA_COPY[language] || EA_COPY.en;

  const [tokenInput, setTokenInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenInput.trim()) {
      setErrorMsg('Please enter your Early Access token.');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      const verified = await verifyToken(tokenInput);
      setTokenInput('');
      notify(`Welcome, ${verified.testerName}!`, 'success');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Invalid or expired Early Access token.');
    } finally {
      setSubmitting(false);
    }
  };

  // Loading state while checking existing HttpOnly Early Access session
  if (!hasChecked || checking) {
    return (
      <div className="min-h-screen bg-renzu-bg text-renzu-text flex flex-col items-center justify-center gap-4 p-6">
        <RenzuLogo
          size="md"
          text={platformData?.settings?.logoText || 'RENZU'}
          logoUrl={platformData?.settings?.logoUrl}
        />
        <div className="flex items-center gap-2.5 text-xs text-zinc-400">
          <Loader2 className="w-4 h-4 animate-spin text-renzu-accent" />
          <span>{copy.verifying}</span>
        </div>
      </div>
    );
  }

  // Step 3: Early Access Home Page (full RENZU platform home + slim Early Access bar)
  if (session && !pendingWelcome) {
    return (
      <div className="min-h-screen flex flex-col bg-renzu-bg text-renzu-text pb-14">
        <ScrollProgressBar />
        <Header />
        <GlobalSearchModal />
        <main className="flex-1">
          <PageEntrance routeKey="/early-access-home">
            <HomePage />
          </PageEntrance>
        </main>
        <Footer />
        <EarlyAccessBanner />
      </div>
    );
  }

  // Step 2: Cinematic Welcome Animation after valid token entry
  if (session && pendingWelcome) {
    return (
      <div className="relative min-h-screen bg-renzu-bg text-renzu-text overflow-hidden flex flex-col">
        <ParticleField variant="launch" />
        <AmbientPointerSpotlight />
        <AnimatedHorizonBeam />

        {/* Subtle kinetic crimson halo behind the welcome showcase */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 flex items-center justify-center overflow-hidden"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.72 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1.1, ease: RENZU_EASE }}
            className="w-[620px] h-[620px] rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(var(--renzu-red-rgb), 0.22) 0%, rgba(var(--renzu-red-rgb), 0.06) 42%, transparent 70%)',
            }}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.85, rotate: -18 }}
            animate={{ opacity: 0.35, scale: 1, rotate: 0 }}
            transition={{ duration: 1.3, ease: RENZU_EASE }}
            className="absolute w-[420px] h-[420px] sm:w-[540px] sm:h-[540px] rounded-full border border-renzu-accent/25"
          />
          <motion.div
            initial={{ opacity: 0, scale: 1.12, rotate: 12 }}
            animate={{ opacity: 0.2, scale: 1, rotate: 0 }}
            transition={{ duration: 1.5, ease: RENZU_EASE }}
            className="absolute w-[560px] h-[560px] sm:w-[700px] sm:h-[700px] rounded-full border border-white/[0.08]"
          />
        </div>

        {/* Top bar */}
        <header className="relative z-20 max-w-6xl w-full mx-auto px-5 sm:px-8 h-20 flex items-center justify-between gap-4">
          <RenzuLogo
            size="sm"
            text={platformData?.settings?.logoText || 'RENZU'}
            logoUrl={platformData?.settings?.logoUrl}
          />
          <LanguageSwitcher />
        </header>

        {/* Centered Welcome Reveal */}
        <main className="relative z-20 flex-1 flex items-center justify-center px-5 sm:px-8 py-12">
          <div className="max-w-3xl w-full text-center space-y-7">
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.55, ease: RENZU_EASE }}
              className="mx-auto w-16 h-16 rounded-2xl border border-renzu-accent/40 bg-renzu-surface/90 flex items-center justify-center shadow-[0_0_40px_rgba(var(--renzu-red-rgb),0.28)]"
            >
              <ShieldCheck className="w-8 h-8 text-renzu-accent-bright" />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.14, ease: RENZU_EASE }}
              className="text-xs font-mono tracking-[0.22em] text-renzu-accent-bright uppercase"
            >
              {copy.welcomeKicker}
            </motion.div>

            <div className="space-y-3">
              <motion.h1
                initial={{ opacity: 0, y: 22 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, delay: 0.24, ease: RENZU_EASE }}
                className="font-display font-extrabold tracking-tight text-renzu-text leading-[1.08]"
                style={{ fontSize: 'clamp(2.25rem, 5.2vw, 4rem)', textWrap: 'balance' }}
              >
                {copy.welcomePrefix}{' '}
                <span className="text-renzu-accent-bright">{session.testerName}</span>
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, delay: 0.38, ease: RENZU_EASE }}
                className="font-display text-xl sm:text-2xl font-semibold text-zinc-200 tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                {copy.welcomeSubheadline}
              </motion.p>
            </div>

            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.52, ease: RENZU_EASE }}
              className="text-base sm:text-lg text-zinc-300 max-w-xl mx-auto leading-relaxed"
            >
              {copy.welcomeMessage}
            </motion.p>

            {/* Clean unboxed metadata separator line */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.55, delay: 0.66, ease: RENZU_EASE }}
              className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-zinc-400 font-mono tabular-nums"
            >
              <span>{session.testerName}</span>
              <span aria-hidden="true">·</span>
              <span>
                {copy.validUntil} {formatDate(session.tokenExpiresAt)}
              </span>
            </motion.div>

            {/* Primary Next Button */}
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.55, delay: 0.78, ease: RENZU_EASE }}
              className="pt-3 flex flex-col items-center gap-3"
            >
              <button
                type="button"
                onClick={completeWelcome}
                className="group h-13 px-9 rounded-xl bg-renzu-accent hover:bg-renzu-accent-hover text-white font-display font-bold text-sm tracking-[0.14em] uppercase inline-flex items-center gap-3 shadow-[0_14px_40px_-10px_rgba(var(--renzu-red-rgb),0.65)] cursor-pointer whitespace-nowrap"
              >
                <span>{copy.nextCta}</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
              </button>
              <span className="text-xs text-zinc-500">{copy.nextHint}</span>
            </motion.div>
          </div>
        </main>
      </div>
    );
  }

  // Step 1: Token Verification Gate
  return (
    <div className="relative min-h-screen bg-renzu-bg text-renzu-text overflow-hidden flex flex-col">
      <ParticleField variant="hero" />
      <AmbientPointerSpotlight />
      <AnimatedHorizonBeam />

      <header className="relative z-20 max-w-6xl w-full mx-auto px-5 sm:px-8 h-20 flex items-center justify-between gap-4">
        <Link to="/" className="shrink-0" aria-label="RENZU">
          <RenzuLogo
            size="sm"
            text={platformData?.settings?.logoText || 'RENZU'}
            logoUrl={platformData?.settings?.logoUrl}
          />
        </Link>
        <div className="flex items-center gap-3">
          <LanguageSwitcher />
          <Link
            to="/"
            className="h-9 px-3.5 rounded-lg border border-white/12 hover:border-white/25 text-xs font-medium text-zinc-300 hover:text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{copy.backHome}</span>
          </Link>
        </div>
      </header>

      <main className="relative z-20 flex-1 flex items-center justify-center px-5 sm:px-8 py-12">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: RENZU_EASE }}
          className="max-w-lg w-full space-y-8"
        >
          <div className="text-center space-y-3">
            <p className="text-xs font-mono tracking-[0.2em] text-renzu-accent-bright uppercase">
              {copy.kicker}
            </p>
            <h1
              className="font-display font-extrabold tracking-tight text-renzu-text"
              style={{ fontSize: 'clamp(1.85rem, 4vw, 2.75rem)', textWrap: 'balance' }}
            >
              {copy.gateTitle}
            </h1>
            <p className="text-sm sm:text-base text-zinc-400 leading-relaxed max-w-md mx-auto">
              {copy.gateSubtitle}
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border border-white/[0.1] bg-renzu-surface/95 backdrop-blur-xl p-6 sm:p-8 space-y-5 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.9)]"
          >
            <div className="space-y-2">
              <label
                htmlFor="early-access-token"
                className="block text-xs font-semibold text-zinc-300 tracking-wide"
              >
                {copy.tokenLabel}
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="early-access-token"
                  type={showToken ? 'text' : 'password'}
                  value={tokenInput}
                  onChange={(e) => {
                    setTokenInput(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder={copy.tokenPlaceholder}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  disabled={submitting}
                  className="w-full h-12 pl-10 pr-11 rounded-xl bg-black/55 border border-white/12 focus:border-renzu-accent focus:outline-none text-sm font-mono text-white placeholder:text-zinc-600 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowToken((prev) => !prev)}
                  aria-label={showToken ? 'Hide token' : 'Show token'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
                >
                  {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <AnimatePresence>
              {errorMsg && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  role="alert"
                  className="rounded-xl border border-renzu-accent/40 bg-renzu-accent/10 px-4 py-3 flex items-start gap-2.5 text-xs text-red-200"
                >
                  <AlertCircle className="w-4 h-4 text-renzu-accent-bright shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{errorMsg}</span>
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="submit"
              disabled={submitting || !tokenInput.trim()}
              className="w-full h-12 rounded-xl bg-renzu-accent hover:bg-renzu-accent-hover disabled:opacity-50 disabled:cursor-not-allowed text-white font-display font-bold text-xs tracking-[0.14em] uppercase inline-flex items-center justify-center gap-2.5 shadow-[0_12px_32px_-10px_rgba(var(--renzu-red-rgb),0.6)] cursor-pointer whitespace-nowrap"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{copy.verifying}</span>
                </>
              ) : (
                <>
                  <span>{copy.submit}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </motion.div>
      </main>
    </div>
  );
}
