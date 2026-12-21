import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  CreditCard,
  FileText,
  FileVideo,
  Globe,
  HardDrive,
  Lock,
  Menu,
  Share2,
  ShieldCheck,
  Smartphone,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  PAYMENT_METHODS,
  PLANS,
  SUPPORT_EMAIL,
  SUPPORT_EMAIL_URL,
  SUPPORT_WHATSAPP_INTL,
  SUPPORT_WHATSAPP_URL,
} from '../../lib/types';
import {
  DEFAULT_PUBLIC_SITE_CONTENT,
  POLICY_DOCUMENTS,
  PolicyDocId,
  PublicPageId,
  PublicSiteContent,
} from '../../lib/publicContent';
import {
  AboutPage,
  ContactPage,
  FeaturesPage,
  ManualPage,
  PaymentsPage,
  PricingPage,
  SecurityPrivacyPage,
} from './PublicSubPages';

interface PublicSiteProps {
  onStartAuth: (tab: 'login' | 'register') => void;
}

const ALL_PAGES: Array<{ id: PublicPageId; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'features', label: 'Features' },
  { id: 'security', label: 'Security & Privacy' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'payments', label: 'Payment Methods' },
  { id: 'manual', label: 'User Manual' },
  { id: 'about', label: 'About' },
  { id: 'contact', label: 'Contact' },
];

export function PublicSite({ onStartAuth }: PublicSiteProps) {
  const [page, setPage] = useState<PublicPageId>('home');
  const [menuOpen, setMenuOpen] = useState(false);
  const [content, setContent] = useState<PublicSiteContent>(DEFAULT_PUBLIC_SITE_CONTENT);
  const [announcements, setAnnouncements] = useState<Array<{ id: string; title: string; message: string; severity: string }>>([]);
  const [policyDoc, setPolicyDoc] = useState<PolicyDocId | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [deskImgFailed, setDeskImgFailed] = useState(false);

  useEffect(() => {
    fetch('/api/public/site-content')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.content) {
          setContent({ ...DEFAULT_PUBLIC_SITE_CONTENT, ...data.content });
        }
        if (Array.isArray(data?.announcements)) {
          setAnnouncements(data.announcements);
        }
      })
      .catch(() => {});
  }, []);

  const navigate = (next: PublicPageId) => {
    setPage(next);
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Live Admin Announcement Banner */}
      {(content.maintenanceNotice || announcements.length > 0) && (
        <div className="bg-slate-900 text-slate-100 text-xs px-6 py-2 text-center">
          {content.maintenanceNotice || `${announcements[0].title}: ${announcements[0].message}`}
        </div>
      )}

      {/* Clean 3-Zone Top Bar Contract (Wordmark — 5 nav links — Primary CTA) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            onClick={() => navigate('home')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            ACNOBASE
          </button>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600">
            {([
              ['features', 'Features'],
              ['security', 'Security'],
              ['pricing', 'Pricing'],
              ['manual', 'Manual'],
              ['contact', 'Contact'],
            ] as Array<[PublicPageId, string]>).map(([id, label]) => (
              <button
                key={id}
                onClick={() => navigate(id)}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  page === id ? 'text-blue-700 font-semibold' : 'hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => onStartAuth('login')}
              className="hidden sm:inline-block text-sm font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
            <button
              onClick={() => onStartAuth('register')}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Create Account
            </button>
            <button
              onClick={() => setMenuOpen((v) => !v)}
              className="lg:hidden p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu exposing all 8 public pages */}
        {menuOpen && (
          <div className="lg:hidden bg-white border-t border-slate-200 px-6 py-4 space-y-1">
            {ALL_PAGES.map((item) => (
              <button
                key={item.id}
                onClick={() => navigate(item.id)}
                className={`w-full text-left py-2.5 text-sm border-b border-slate-100 cursor-pointer ${
                  page === item.id ? 'text-blue-700 font-semibold' : 'text-slate-700'
                }`}
              >
                {item.label}
              </button>
            ))}
            <div className="pt-3 flex gap-2">
              <button
                onClick={() => onStartAuth('login')}
                className="flex-1 py-2.5 border border-slate-200 rounded-lg text-sm font-medium text-slate-800 cursor-pointer"
              >
                Sign In
              </button>
              <button
                onClick={() => onStartAuth('register')}
                className="flex-1 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-semibold cursor-pointer"
              >
                Get Started Free
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {page === 'features' && (
          <FeaturesPage content={content} onStartAuth={onStartAuth} onOpenPolicy={setPolicyDoc} />
        )}
        {page === 'security' && (
          <SecurityPrivacyPage content={content} onStartAuth={onStartAuth} onOpenPolicy={setPolicyDoc} />
        )}
        {page === 'pricing' && (
          <PricingPage content={content} onStartAuth={onStartAuth} onOpenPolicy={setPolicyDoc} />
        )}
        {page === 'payments' && (
          <PaymentsPage content={content} onStartAuth={onStartAuth} onOpenPolicy={setPolicyDoc} />
        )}
        {page === 'manual' && <ManualPage />}
        {page === 'about' && (
          <AboutPage content={content} onStartAuth={onStartAuth} onOpenPolicy={setPolicyDoc} />
        )}
        {page === 'contact' && (
          <ContactPage content={content} onStartAuth={onStartAuth} onOpenPolicy={setPolicyDoc} />
        )}

        {page === 'home' && (
          <div>
            {/* 1. Hero Introduction */}
            <section className="max-w-7xl mx-auto px-6 py-12 lg:py-16">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                  <p className="text-xs font-medium text-blue-700">
                    International Cloud Storage · 5 GB Free · Created by {content.creatorCredit}
                  </p>
                  <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.1] text-balance">
                    {content.heroHeadline}
                  </h1>
                  <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                    {content.heroSubheadline}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      onClick={() => onStartAuth('register')}
                      className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Get Started Free
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onStartAuth('login')}
                      className="px-5 py-3 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Sign In
                    </button>
                    <button
                      onClick={() => navigate('features')}
                      className="px-3 py-3 text-sm font-medium text-slate-700 hover:text-blue-700 cursor-pointer whitespace-nowrap"
                    >
                      Explore Features
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-6 relative rounded-2xl overflow-hidden bg-slate-900 min-h-[300px] lg:min-h-[420px]">
                  {!heroImgFailed ? (
                    <img
                      src="/src/assets/images/acnobase_global_cloud_hero_1797832440310.jpg"
                      alt="ACNOBASE architectural cloud storage sanctuary"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 flex items-center justify-center">
                      <HardDrive className="w-16 h-16 text-blue-300" />
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* 2. Platform Overview Strip */}
            <section className="border-y border-slate-200 bg-white">
              <div className="max-w-7xl mx-auto px-6 py-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-sm">
                <div>
                  <div className="font-mono tabular-nums text-2xl font-bold text-slate-900">5 GB</div>
                  <div className="text-slate-600 mt-1">Free private starting quota for every account</div>
                </div>
                <div>
                  <div className="font-mono tabular-nums text-2xl font-bold text-slate-900">100+</div>
                  <div className="text-slate-600 mt-1">Countries supported via E.164 phone validation</div>
                </div>
                <div>
                  <div className="font-mono tabular-nums text-2xl font-bold text-slate-900">Chunked</div>
                  <div className="text-slate-600 mt-1">Resumable uploads built for mobile connections</div>
                </div>
                <div>
                  <div className="font-mono tabular-nums text-2xl font-bold text-slate-900">Private</div>
                  <div className="text-slate-600 mt-1">Files stay owner-only until you share them</div>
                </div>
              </div>
            </section>

            {/* 3. Main Features Asymmetric Bento */}
            <section className="max-w-7xl mx-auto px-6 py-16 space-y-10">
              <div className="max-w-2xl space-y-2">
                <p className="text-xs font-medium text-blue-700">Why choose ACNOBASE</p>
                <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900">
                  Built for real files, long videos, and international accounts
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="md:col-span-2 bg-white border border-slate-200 rounded-xl p-7 flex flex-col justify-between gap-6">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <UploadCloud className="w-4 h-4 text-blue-600" />
                      <span>01. Resumable Media & Documents</span>
                    </div>
                    <h3 className="font-display text-xl font-bold text-slate-900">
                      Never lose a long video or large PDF upload again
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
                      Files upload in retry-safe chunks with pause/resume controls, live speed tracking, and browser-refresh recovery. Play long videos smoothly with range-request streaming and inspect PDFs directly in your browser.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-6 text-xs text-slate-700 border-t border-slate-100 pt-4">
                    <span className="inline-flex items-center gap-1.5"><FileVideo className="w-4 h-4 text-blue-600" /> Range video playback</span>
                    <span className="inline-flex items-center gap-1.5"><FileText className="w-4 h-4 text-blue-600" /> Built-in PDF reader</span>
                    <span className="inline-flex items-center gap-1.5"><HardDrive className="w-4 h-4 text-blue-600" /> Bulk ZIP download</span>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-7 space-y-3">
                  <Globe className="w-5 h-5 text-blue-600" />
                  <h3 className="font-display text-lg font-bold text-slate-900">02. Global Sign-In</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Register with any international email, Google Sign-In, or validated E.164 mobile number from more than 100 countries.
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-7 space-y-3">
                  <Share2 className="w-5 h-5 text-blue-600" />
                  <h3 className="font-display text-lg font-bold text-slate-900">03. Controlled Sharing</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Share directly by international phone number or email with viewer, commenter, or editor permissions. Revoke access instantly anytime.
                  </p>
                </div>

                <div className="md:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-2 items-stretch">
                  <div className="p-7 flex flex-col justify-center space-y-3">
                    <Smartphone className="w-5 h-5 text-blue-600" />
                    <h3 className="font-display text-lg font-bold text-slate-900">04. Cross-Device Security</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Monitor active devices, enable single-device enforcement, require owner approval before unrecognized logins succeed, and keep 8 single-use PIN recovery codes.
                    </p>
                    <button onClick={() => navigate('security')} className="text-xs font-semibold text-blue-700 hover:underline self-start cursor-pointer">
                      Read security & privacy disclosure
                    </button>
                  </div>
                  <div className="relative bg-slate-100 min-h-[200px]">
                    {!deskImgFailed ? (
                      <img
                        src="/src/assets/images/acnobase_cross_device_desk_1797832440412.jpg"
                        alt="Laptop, tablet, and smartphone organized on a clean architectural desk"
                        referrerPolicy="no-referrer"
                        onError={() => setDeskImgFailed(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-slate-200 flex items-center justify-center"><Smartphone className="w-10 h-10 text-slate-400" /></div>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* 4. How It Works / Onboarding Guide */}
            <section className="bg-white border-y border-slate-200">
              <div className="max-w-7xl mx-auto px-6 py-16 space-y-8">
                <div className="max-w-xl">
                  <p className="text-xs font-medium text-blue-700">How ACNOBASE works</p>
                  <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 mt-1">
                    Get organized in three straightforward steps
                  </h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                  {[
                    { num: '01', title: 'Create your account', desc: 'Pick your country code and register via phone, email, or Google. Save your 8 single-use recovery codes.' },
                    { num: '02', title: 'Upload & organize', desc: 'Create nested folders and drag in videos, PDFs, photos, or archives with resumable chunked uploads.' },
                    { num: '03', title: 'Share on your terms', desc: 'Invite registered contacts with viewer, commenter, or editor permissions and revoke access whenever you choose.' },
                  ].map((s) => (
                    <div key={s.num} className="space-y-2 border-t border-slate-200 pt-5">
                      <div className="font-mono text-xs text-blue-700 font-semibold">{s.num}</div>
                      <h3 className="font-display text-lg font-bold text-slate-900">{s.title}</h3>
                      <p className="text-sm text-slate-600 leading-relaxed">{s.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* 5. Privacy & Security Commitment */}
            <section className="max-w-7xl mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-2 gap-10 items-start">
              <div className="space-y-4">
                <p className="text-xs font-medium text-blue-700">Privacy & trust</p>
                <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900">
                  Honest security — no exaggerated claims
                </h2>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  Your documents are private by default. Access runs through authenticated server routes and short-lived preview tokens rather than public URLs. Administrators manage service operations and billing metadata without routine browsing of private user document contents.
                </p>
                <div className="flex flex-wrap gap-4 pt-2">
                  <button onClick={() => navigate('security')} className="text-sm font-semibold text-blue-700 hover:underline cursor-pointer">
                    Open Security & Trust Center
                  </button>
                  <button onClick={() => setPolicyDoc('privacy')} className="text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer">
                    Read Privacy Policy
                  </button>
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-sm text-slate-700">
                <div className="flex items-start gap-3">
                  <Lock className="w-4 h-4 text-blue-600 mt-1 shrink-0" />
                  <div><strong>Implemented today:</strong> HTTPS in transit, salted scrypt PIN hashing, owner-only access checks, single-use recovery codes, device approval alerts, and immutable admin audit logs.</div>
                </div>
                <div className="flex items-start gap-3 pt-3 border-t border-slate-100">
                  <ShieldCheck className="w-4 h-4 text-slate-500 mt-1 shrink-0" />
                  <div><strong>Planned roadmap:</strong> Client-side zero-knowledge end-to-end encryption, live global SMS OTP providers, and multi-currency card checkout.</div>
                </div>
              </div>
            </section>

            {/* 6. Storage Plans & Payment Methods Preview */}
            <section className="bg-white border-y border-slate-200">
              <div className="max-w-7xl mx-auto px-6 py-16 space-y-10">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-blue-700">Plans & payment methods</p>
                    <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 mt-1">
                      Start free, scale when you need more space
                    </h2>
                    <p className="text-sm text-slate-600 mt-1">Billing period: {content.billingPeriodLabel}</p>
                  </div>
                  <button onClick={() => navigate('pricing')} className="text-sm font-semibold text-blue-700 hover:underline cursor-pointer">
                    Compare all plans
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  {[PLANS.free, PLANS.basic_20, PLANS.pro_30].map((plan) => (
                    <div key={plan.id} className={`rounded-xl p-6 border ${plan.id === 'basic_20' ? 'border-blue-600 bg-slate-50/40' : 'border-slate-200 bg-white'}`}>
                      <div className="text-xs text-slate-500 font-mono tabular-nums">{plan.storageGB} GB</div>
                      <div className="font-display text-xl font-bold text-slate-900 mt-1">{plan.name}</div>
                      <div className="font-mono tabular-nums text-3xl font-bold text-slate-900 mt-2">
                        {plan.priceBDT.toLocaleString()} <span className="text-sm font-normal text-slate-500">BDT</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-2">{plan.tagline}</p>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-100 text-xs text-slate-600">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <CreditCard className="w-4 h-4 text-blue-600 shrink-0" />
                    <strong className="text-slate-900">Active (Bangladesh · BDT):</strong>
                    <span>{PAYMENT_METHODS.join(' · ')}</span>
                  </div>
                  <button onClick={() => navigate('payments')} className="text-blue-700 font-semibold hover:underline cursor-pointer">
                    How manual verification works
                  </button>
                </div>
              </div>
            </section>

            {/* 7. FAQ Accordion */}
            <section className="max-w-4xl mx-auto px-6 py-16 space-y-6">
              <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 text-center">
                Frequently asked questions
              </h2>
              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                {content.faqs.map((item, idx) => (
                  <div key={item.q}>
                    <button
                      onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                      className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left cursor-pointer hover:bg-slate-50"
                    >
                      <span className="text-sm font-semibold text-slate-900">{item.q}</span>
                      <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${openFaq === idx ? 'rotate-180' : ''}`} />
                    </button>
                    {openFaq === idx && (
                      <div className="px-6 pb-4 text-sm text-slate-600 leading-relaxed">{item.a}</div>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* 8. CTA / About / Support Summary */}
            <section className="bg-slate-900 text-white">
              <div className="max-w-7xl mx-auto px-6 py-14 flex flex-wrap items-center justify-between gap-6">
                <div className="space-y-2 max-w-xl">
                  <h2 className="font-display text-2xl sm:text-3xl font-bold">Ready to move your files into private storage?</h2>
                  <p className="text-sm text-slate-300">
                    ACNOBASE · Created by {content.creatorCredit} · Direct support at {content.supportEmail} or WhatsApp {content.supportWhatsapp}.
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={() => onStartAuth('register')}
                    className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Get Started Free
                  </button>
                  <button
                    onClick={() => navigate('contact')}
                    className="px-5 py-3 border border-slate-600 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Contact Support
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Quiet Footer with full sitemap & policy links (NO fake status tickers, NO admin login link!) */}
      <footer className="bg-white border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-10 grid grid-cols-2 md:grid-cols-4 gap-8 text-xs">
          <div className="col-span-2 md:col-span-1 space-y-2">
            <div className="font-display text-base font-bold text-slate-900">ACNOBASE</div>
            <p className="text-slate-500 leading-relaxed">
              International cloud storage platform created by <strong className="text-slate-700">{content.creatorCredit}</strong>.
            </p>
          </div>
          <div className="space-y-2">
            <div className="font-semibold text-slate-900">Platform</div>
            <div className="flex flex-col items-start gap-1.5 text-slate-600">
              <button onClick={() => navigate('features')} className="hover:text-blue-700 cursor-pointer">Features</button>
              <button onClick={() => navigate('pricing')} className="hover:text-blue-700 cursor-pointer">Pricing</button>
              <button onClick={() => navigate('payments')} className="hover:text-blue-700 cursor-pointer">Payment Methods</button>
              <button onClick={() => navigate('manual')} className="hover:text-blue-700 cursor-pointer">User Manual</button>
            </div>
          </div>
          <div className="space-y-2">
            <div className="font-semibold text-slate-900">Policies & Trust</div>
            <div className="flex flex-col items-start gap-1.5 text-slate-600">
              <button onClick={() => navigate('security')} className="hover:text-blue-700 cursor-pointer">Security Center</button>
              <button onClick={() => setPolicyDoc('privacy')} className="hover:text-blue-700 cursor-pointer">Privacy Policy</button>
              <button onClick={() => setPolicyDoc('dpa')} className="hover:text-blue-700 cursor-pointer">Data Processing Info</button>
              <button onClick={() => setPolicyDoc('deletion')} className="hover:text-blue-700 cursor-pointer">Account Deletion Policy</button>
              <button onClick={() => setPolicyDoc('cookies')} className="hover:text-blue-700 cursor-pointer">Cookie Policy</button>
            </div>
          </div>
          <div className="space-y-2">
            <div className="font-semibold text-slate-900">Support</div>
            <div className="flex flex-col items-start gap-1.5 text-slate-600">
              <button onClick={() => navigate('about')} className="hover:text-blue-700 cursor-pointer">About ACNOBASE</button>
              <button onClick={() => navigate('contact')} className="hover:text-blue-700 cursor-pointer">Contact Form</button>
              <a href={SUPPORT_WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="hover:text-blue-700">
                WhatsApp {SUPPORT_WHATSAPP_INTL}
              </a>
              <a href={SUPPORT_EMAIL_URL} className="hover:text-blue-700">{SUPPORT_EMAIL}</a>
            </div>
          </div>
        </div>
        <div className="border-t border-slate-100 px-6 py-4 text-center text-[11px] text-slate-500">
          ACNOBASE · Created by {content.creatorCredit}
        </div>
      </footer>

      {/* Policy Document Modal */}
      {policyDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[85vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">{POLICY_DOCUMENTS[policyDoc].title}</h2>
                <p className="text-xs text-slate-500 mt-0.5">{POLICY_DOCUMENTS[policyDoc].updated}</p>
              </div>
              <button onClick={() => setPolicyDoc(null)} className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm text-slate-700 leading-relaxed">
              {POLICY_DOCUMENTS[policyDoc].paragraphs.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button onClick={() => setPolicyDoc(null)} className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
