import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Globe,
  HardDrive,
  Lock,
  Mail,
  MessageCircle,
  Search,
  Send,
  ShieldCheck,
  Loader2,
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
  PLATFORM_FEATURES,
  PolicyDocId,
  PublicSiteContent,
  USER_MANUAL_ARTICLES,
} from '../../lib/publicContent';

interface SubPageCommonProps {
  content: PublicSiteContent;
  onStartAuth: (tab: 'login' | 'register') => void;
  onOpenPolicy: (doc: PolicyDocId) => void;
}

// ------------------------------------------------------------------
// Features Page (Honest Available vs Planned breakdown)
// ------------------------------------------------------------------
export function FeaturesPage({ onStartAuth }: SubPageCommonProps) {
  const [filter, setFilter] = useState<'all' | 'available' | 'planned'>('all');
  const [catFilter, setCatFilter] = useState<string>('all');

  const items = PLATFORM_FEATURES.filter((f) => {
    if (filter !== 'all' && f.status !== filter) return false;
    if (catFilter !== 'all' && f.category !== catFilter) return false;
    return true;
  });

  return (
    <div className="max-w-6xl mx-auto px-6 py-12 space-y-10">
      <div className="max-w-2xl space-y-3">
        <p className="text-xs font-medium text-blue-700">Platform capabilities</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance">
          Tools built for reliable everyday file management
        </h1>
        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
          We list only real platform capabilities. Features that are live today are clearly separated from items planned for future releases.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {([
            ['all', 'All capabilities'],
            ['available', 'Available now'],
            ['planned', 'Planned'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setFilter(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                filter === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
        >
          <option value="all">All categories</option>
          <option value="Storage">Storage</option>
          <option value="Media">Media</option>
          <option value="Sharing">Sharing</option>
          <option value="Security">Security</option>
          <option value="Account">Account</option>
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {items.map((f) => (
          <div key={f.title} className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="text-xs text-slate-500">
                <span>{f.category}</span>
                <span aria-hidden="true"> · </span>
                <span className={f.status === 'available' ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                  {f.status === 'available' ? 'Available now' : 'Planned'}
                </span>
              </div>
              <h2 className="font-display text-base font-bold text-slate-900">{f.title}</h2>
              <p className="text-sm text-slate-600 leading-relaxed">{f.description}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-slate-600">Start with 5 GB of private cloud storage at zero cost.</p>
        <button
          onClick={() => onStartAuth('register')}
          className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          Get Started Free
        </button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// Security & Privacy Trust Center Page
// ------------------------------------------------------------------
export function SecurityPrivacyPage({ onOpenPolicy }: SubPageCommonProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="max-w-6xl mx-auto px-6 py-12 space-y-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-center space-y-4">
          <p className="text-xs font-medium text-blue-700">Security & Data Protection</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance">
            Private by default, transparent about how protection works
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
            No online service can guarantee absolute immunity from risk. We document the exact security controls active inside ACNOBASE today and clearly distinguish them from protections planned for the future.
          </p>
        </div>
        <div className="lg:col-span-5 relative rounded-2xl overflow-hidden bg-slate-900 min-h-[240px]">
          {!imgFailed ? (
            <img
              src="/src/assets/images/acnobase_security_architecture_1797832441725.jpg"
              alt="Layered anodized aluminum and frosted glass symbolizing ACNOBASE access controls"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-slate-900 to-blue-950 flex items-center justify-center">
              <ShieldCheck className="w-12 h-12 text-blue-300" />
            </div>
          )}
        </div>
      </div>

      {/* Honest Encryption Comparison Table */}
      <div className="space-y-4">
        <h2 className="font-display text-2xl font-bold text-slate-900">Encryption and access control breakdown</h2>
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-5 py-3 font-semibold">Protection layer</th>
                <th className="px-5 py-3 font-semibold">Plain-language meaning</th>
                <th className="px-5 py-3 font-semibold">ACNOBASE status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
              <tr>
                <td className="px-5 py-4 font-semibold text-slate-900 whitespace-nowrap">Encryption in transit</td>
                <td className="px-5 py-4 text-slate-600">TLS/HTTPS encrypts data travelling between your device and ACNOBASE servers.</td>
                <td className="px-5 py-4 font-medium text-emerald-700 whitespace-nowrap">Implemented (HTTPS)</td>
              </tr>
              <tr>
                <td className="px-5 py-4 font-semibold text-slate-900 whitespace-nowrap">Encryption at rest</td>
                <td className="px-5 py-4 text-slate-600">Stored disk encryption managed by cloud hosting infrastructure; container preview vault is isolated per user directory.</td>
                <td className="px-5 py-4 font-medium text-amber-800 whitespace-nowrap">Host-managed / Cloud upgrade planned</td>
              </tr>
              <tr>
                <td className="px-5 py-4 font-semibold text-slate-900 whitespace-nowrap">Application-level access control</td>
                <td className="px-5 py-4 text-slate-600">Every file preview, download, and share requires authenticated server verification, owner checks, and short-lived signed tokens.</td>
                <td className="px-5 py-4 font-medium text-emerald-700 whitespace-nowrap">Implemented</td>
              </tr>
              <tr>
                <td className="px-5 py-4 font-semibold text-slate-900 whitespace-nowrap">End-to-end encryption (E2EE)</td>
                <td className="px-5 py-4 text-slate-600">Zero-knowledge encryption where only your browser holds decryption keys and the server cannot technically read content.</td>
                <td className="px-5 py-4 font-medium text-slate-600 whitespace-nowrap">Planned (not claimed today)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Safeguards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-4 border-t border-slate-200">
        <div className="space-y-4">
          <h2 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
            <Lock className="w-5 h-5 text-blue-600" /> Privacy commitments
          </h2>
          <ul className="space-y-2.5 text-sm text-slate-600 list-disc pl-5">
            <li>Uploaded files are private by default and never assigned predictable public URLs.</li>
            <li>You decide who receives access to shared items and can revoke sharing at any time.</li>
            <li>Phone numbers and emails are stored using hashes and masked displays to prevent public enumeration.</li>
            <li>Administrators oversee quotas, billing, abuse reports, and security metadata without routine browsing of private user documents.</li>
            <li>You can permanently remove files via Trash or request verified full account deletion.</li>
          </ul>
        </div>
        <div className="space-y-4">
          <h2 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-blue-600" /> Active security controls
          </h2>
          <ul className="space-y-2.5 text-sm text-slate-600 list-disc pl-5">
            <li>Server-side role verification for protected administrative operations and immutable audit logs.</li>
            <li>Salted scrypt hashing for 5-digit PINs and 8 single-use high-entropy recovery codes.</li>
            <li>Rate limiting, progressive lockouts after repeated failures, and optional single-device session enforcement.</li>
            <li>Owner approval workflow for unrecognized devices when enabled inside Security & Privacy.</li>
            <li>Strict Firestore Security Rules enforcing deny-by-default and least-privilege access.</li>
          </ul>
        </div>
      </div>

      {/* Policy links */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="text-sm font-semibold text-slate-900">Legal & Data Protection Documents</div>
        <div className="flex flex-wrap gap-5 text-sm text-blue-700 font-medium">
          <button onClick={() => onOpenPolicy('privacy')} className="hover:underline cursor-pointer">Privacy Policy</button>
          <button onClick={() => onOpenPolicy('dpa')} className="hover:underline cursor-pointer">Data Processing Info</button>
          <button onClick={() => onOpenPolicy('deletion')} className="hover:underline cursor-pointer">Account Deletion Policy</button>
          <button onClick={() => onOpenPolicy('cookies')} className="hover:underline cursor-pointer">Cookie Policy</button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// Pricing Page
// ------------------------------------------------------------------
export function PricingPage({ content, onStartAuth }: SubPageCommonProps) {
  const plans = [PLANS.free, PLANS.basic_20, PLANS.pro_30];
  return (
    <div className="max-w-6xl mx-auto px-6 py-12 space-y-12">
      <div className="max-w-2xl space-y-3">
        <p className="text-xs font-medium text-blue-700">Transparent storage pricing</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance">
          Simple storage tiers with clear billing periods
        </h1>
        <p className="text-sm sm:text-base text-slate-600">
          Billing cycle: <strong className="text-slate-900">{content.billingPeriodLabel}</strong>. Prices are currently billed in Bangladeshi Taka (BDT). We do not display fabricated exchange rates for other currencies.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {plans.map((plan) => (
          <div
            key={plan.id}
            className={`bg-white rounded-xl p-7 flex flex-col justify-between gap-6 border ${
              plan.id === 'basic_20' ? 'border-blue-600' : 'border-slate-200'
            }`}
          >
            <div className="space-y-4">
              <div className="text-xs text-slate-500">
                <span>{plan.id === 'free' ? 'Starter' : plan.id === 'basic_20' ? 'Most popular' : 'High capacity'}</span>
                <span aria-hidden="true"> · </span>
                <span className="font-mono tabular-nums">{plan.storageGB} GB</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-slate-900">{plan.name}</h2>
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono tabular-nums text-4xl font-bold text-slate-900">
                  {plan.priceBDT.toLocaleString()}
                </span>
                <span className="text-sm text-slate-500">
                  BDT / {plan.id === 'free' ? 'forever free' : content.billingPeriodLabel.toLowerCase()}
                </span>
              </div>
              <p className="text-sm text-slate-600">{plan.tagline}</p>
              <ul className="space-y-2 text-xs text-slate-700 pt-3 border-t border-slate-100">
                <li className="flex items-center gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> {plan.storageGB} GB private storage quota</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> Resumable video & large PDF uploads</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> Direct phone & email sharing controls</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> Device security & 8 PIN recovery codes</li>
              </ul>
            </div>
            <button
              onClick={() => onStartAuth('register')}
              className={`w-full py-2.5 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                plan.id === 'basic_20'
                  ? 'bg-blue-600 hover:bg-blue-700 text-white'
                  : 'bg-slate-900 hover:bg-slate-800 text-white'
              }`}
            >
              {plan.id === 'free' ? 'Get Started Free' : 'Create Account to Upgrade'}
            </button>
          </div>
        ))}
      </div>

      <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 space-y-2 text-sm text-slate-700">
        <h3 className="font-display text-base font-bold text-slate-900">Renewal and expiry promise</h3>
        <p className="leading-relaxed">
          If your paid subscription expires or is downgraded, ACNOBASE never silently deletes existing user files. If your stored bytes exceed the available quota, new uploads are paused until you renew, upgrade, or delete unneeded items from Trash.
        </p>
        <p className="text-xs text-slate-500 pt-1">{content.internationalPaymentsNote}</p>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// Payment Methods Page
// ------------------------------------------------------------------
export function PaymentsPage({ content, onStartAuth }: SubPageCommonProps) {
  const workflowSteps = [
    'Create an ACNOBASE account and sign in.',
    'Open Subscription inside your dashboard and pick Basic (20 GB) or Pro (30 GB).',
    'Select a configured Bangladesh payment method below.',
    'View the verified administrator-configured receiver number.',
    'Send the exact BDT amount from your mobile wallet.',
    'Enter your sender phone/reference and unique Transaction ID.',
    'Submit the application — status starts as Pending review.',
    'An authorized billing administrator verifies the transaction independently.',
    'Once approved, your plan and storage quota update atomically.',
    'You receive a confirmation notification inside your dashboard.',
  ];

  return (
    <div className="max-w-6xl mx-auto px-6 py-12 space-y-10">
      <div className="max-w-2xl space-y-3">
        <p className="text-xs font-medium text-blue-700">Payment availability</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance">
          Verified manual payment workflow
        </h1>
        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
          Every upgrade application is reviewed independently against real transaction records. Duplicate transaction IDs and automatic unverified approvals are blocked.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-5">
          <h2 className="font-display text-xl font-bold text-slate-900">Bangladesh mobile financial services (Active · BDT)</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
            {PAYMENT_METHODS.map((method) => (
              <div key={method} className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3">
                <CreditCard className="w-4 h-4 text-blue-600 shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-slate-900">{method}</div>
                  <div className="text-[11px] text-emerald-700">Active · BDT</div>
                </div>
              </div>
            ))}
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs text-slate-700">
            <div className="text-sm font-bold text-slate-900">Current receiver reference</div>
            <div className="font-mono text-lg font-bold text-slate-900">{content.receiverNumber}</div>
            <p className="leading-relaxed text-slate-600">{content.paymentInstructions}</p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-1.5 text-xs text-slate-600">
            <div className="font-semibold text-slate-900 flex items-center gap-2"><Globe className="w-4 h-4 text-blue-600" /> International payment providers (Planned)</div>
            <p className="leading-relaxed">{content.internationalPaymentsNote}</p>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900">How upgrades are processed</h2>
          <ol className="space-y-2.5 text-xs sm:text-sm text-slate-600 list-decimal pl-5">
            {workflowSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <button
            onClick={() => onStartAuth('register')}
            className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            Create Account to Upgrade
          </button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// Searchable User Manual Page
// ------------------------------------------------------------------
export function ManualPage() {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<string>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return USER_MANUAL_ARTICLES.filter((a) => {
      if (cat !== 'all' && a.category !== cat) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.steps.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [query, cat]);

  const categories = ['all', 'Getting Started', 'File Management', 'File Sharing', 'Storage & Subscription', 'Security'];

  return (
    <div className="max-w-5xl mx-auto px-6 py-12 space-y-8">
      <div className="space-y-3">
        <p className="text-xs font-medium text-blue-700">Documentation & guides</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
          ACNOBASE User Manual
        </h1>
        <p className="text-sm sm:text-base text-slate-600">Step-by-step instructions covering registration, uploads, sharing, payments, and account recovery.</p>
      </div>

      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search help articles (e.g., PIN, PDF, sharing, bKash)..."
            className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
          />
        </div>
        <select value={cat} onChange={(e) => setCat(e.target.value)} className="px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg">
          {categories.map((c) => (
            <option key={c} value={c}>{c === 'all' ? 'All topics' : c}</option>
          ))}
        </select>
      </div>

      <div className="space-y-4">
        {filtered.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
            No manual articles match "{query}".
          </div>
        ) : (
          filtered.map((art, idx) => (
            <article key={art.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <div className="text-xs text-slate-500">{art.category}</div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                {String(idx + 1).padStart(2, '0')}. {art.title}
              </h2>
              <ol className="space-y-1.5 text-sm text-slate-600 list-decimal pl-5 leading-relaxed">
                {art.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            </article>
          ))
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// About ACNOBASE Page (Zero fabricated registrations/awards)
// ------------------------------------------------------------------
export function AboutPage({ content }: SubPageCommonProps) {
  return (
    <div className="max-w-4xl mx-auto px-6 py-12 space-y-10">
      <div className="space-y-3">
        <p className="text-xs font-medium text-blue-700">About ACNOBASE</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
          Cloud storage built for clarity, privacy, and global access
        </h1>
      </div>

      <div className="space-y-6 text-sm sm:text-base text-slate-700 leading-relaxed">
        <p>{content.aboutMission}</p>
        <p>{content.aboutVision}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-6 border-t border-slate-200">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
          <div className="text-xs text-slate-500">Creator credit</div>
          <div className="font-display text-2xl font-bold text-slate-900">Created by {content.creatorCredit}</div>
          <p className="text-xs text-slate-600">
            Independent cloud storage project designed and maintained with honest security disclosures and direct user support.
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
          <div className="text-xs text-slate-500">Direct contact</div>
          <div className="text-sm font-semibold text-slate-900">{content.supportEmail}</div>
          <div className="font-mono text-sm text-slate-700">WhatsApp {content.supportWhatsapp}</div>
          <p className="text-xs text-slate-500 pt-1">
            We do not claim fake company registrations, awards, or third-party security certifications.
          </p>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// Contact & Support Page (Rate-limited backend form + honeypot)
// ------------------------------------------------------------------
export function ContactPage({ content }: SubPageCommonProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [category, setCategory] = useState('Technical support');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // Honeypot anti-spam
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      const res = await fetch('/api/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, email, phone, category, subject, message, website }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not send message. Please check your entries.');
        return;
      }
      setSuccess('Your message has been delivered to ACNOBASE support. We will respond using the email you provided.');
      setFullName('');
      setEmail('');
      setPhone('');
      setSubject('');
      setMessage('');
    } catch {
      setError('Unable to reach the server. You can also contact support via WhatsApp or email directly.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-6 py-12 space-y-10">
      <div className="max-w-2xl space-y-3">
        <p className="text-xs font-medium text-blue-700">Contact & support</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
          Get help with your account, billing, or security
        </h1>
        <p className="text-sm sm:text-base text-slate-600">
          Reach our support team directly using the form below, WhatsApp, or email. For security vulnerabilities, select "Security issue reporting".
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-4">
          <a
            href={SUPPORT_WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="block bg-white border border-slate-200 hover:border-blue-400 rounded-xl p-5 transition-colors"
          >
            <div className="flex items-center gap-3">
              <MessageCircle className="w-5 h-5 text-emerald-600" />
              <div>
                <div className="text-sm font-bold text-slate-900">WhatsApp Support</div>
                <div className="font-mono text-xs text-slate-600">{content.supportWhatsapp || SUPPORT_WHATSAPP_INTL}</div>
              </div>
            </div>
          </a>
          <a
            href={SUPPORT_EMAIL_URL}
            className="block bg-white border border-slate-200 hover:border-blue-400 rounded-xl p-5 transition-colors"
          >
            <div className="flex items-center gap-3">
              <Mail className="w-5 h-5 text-blue-600" />
              <div>
                <div className="text-sm font-bold text-slate-900">Email Support</div>
                <div className="font-mono text-xs text-slate-600">{content.supportEmail || SUPPORT_EMAIL}</div>
              </div>
            </div>
          </a>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 text-xs text-slate-600 space-y-2">
            <div className="font-semibold text-slate-900 flex items-center gap-1.5"><HardDrive className="w-4 h-4 text-blue-600" /> Account recovery note</div>
            <p className="leading-relaxed">
              For your protection, support staff never view recovery codes and cannot bypass identity verification to unlock an account.
            </p>
          </div>
        </div>

        <form onSubmit={submit} className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}
          {success && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">{success}</div>}

          {/* Anti-spam honeypot hidden from humans */}
          <input type="text" name="website" value={website} onChange={(e) => setWebsite(e.target.value)} className="hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full name</label>
              <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email address</label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone (optional, with country code)</label>
              <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 201 555 0123" className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Topic</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                <option>Technical support</option>
                <option>Payment support</option>
                <option>Account recovery help</option>
                <option>Security issue reporting</option>
                <option>General inquiry</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
            <input type="text" required value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Message</label>
            <textarea rows={4} required minLength={10} value={message} onChange={(e) => setMessage(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500" />
          </div>
          <button type="submit" disabled={busy} className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white text-sm font-semibold rounded-lg cursor-pointer">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Send message
          </button>
        </form>
      </div>
    </div>
  );
}
