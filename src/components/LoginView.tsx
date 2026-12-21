import React, { useEffect, useState } from 'react';
import {
  HardDrive,
  ShieldCheck,
  Mail,
  MessageCircle,
  ArrowRight,
  FileVideo,
  FileText,
  Share2,
  Phone,
  Lock,
  KeyRound,
  Copy,
  Download,
  Loader2,
  Check,
  Clock,
  ArrowLeft,
} from 'lucide-react';
import { getBrowserDeviceId, publicJson } from '../lib/api';
import {
  CountryOption,
  detectDefaultCountry,
  getUserLocaleMeta,
  parseAndValidatePhone,
} from '../lib/countries';
import { CountryPhoneInput } from './CountryPhoneInput';
import { SUPPORT_EMAIL, SUPPORT_EMAIL_URL, SUPPORT_WHATSAPP_INTL, SUPPORT_WHATSAPP_URL } from '../lib/types';

export interface ManualAuthSession {
  token: string;
  user: {
    uid: string;
    displayName: string;
    email: string;
    phoneMasked: string;
    emailMasked?: string;
    isAdmin: boolean;
    authMode: 'manual' | 'admin';
    planId: 'free' | 'basic_20' | 'pro_30';
    quotaBytes: number;
  };
}

interface LoginViewProps {
  onGoogleSignIn: () => Promise<void>;
  onManualAuthenticated: (session: ManualAuthSession) => void;
  authError: string;
  loading: boolean;
  initialTab?: AuthTab;
  onBackToHome?: () => void;
}

type AuthTab = 'login' | 'register' | 'recover';

export function LoginView({
  onGoogleSignIn,
  onManualAuthenticated,
  authError,
  loading,
  initialTab = 'login',
  onBackToHome,
}: LoginViewProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [tab, setTab] = useState<AuthTab>(initialTab);
  const [regMode, setRegMode] = useState<'phone' | 'email'>('phone');
  const [loginMode, setLoginMode] = useState<'phone' | 'email'>('phone');
  const [recoverMode, setRecoverMode] = useState<'phone' | 'email'>('phone');
  const [country, setCountry] = useState<CountryOption>(() => detectDefaultCountry());

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Form fields
  const [identifier, setIdentifier] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState('');
  const [localSuccess, setLocalSuccess] = useState('');

  // One-time Recovery Codes display after registration
  const [pendingSession, setPendingSession] = useState<ManualAuthSession | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [savedConfirmed, setSavedConfirmed] = useState(false);
  const [copiedCodes, setCopiedCodes] = useState(false);

  // Pending new-device owner approval polling
  const [approvalWait, setApprovalWait] = useState<{ approvalId: string; pollToken: string; message: string } | null>(null);

  useEffect(() => {
    if (!approvalWait) return;
    const timer = setInterval(async () => {
      try {
        const res = await publicJson<{ status: string; token?: string; user?: ManualAuthSession['user'] }>(
          '/api/auth/approval-poll',
          { approvalId: approvalWait.approvalId, pollToken: approvalWait.pollToken },
        );
        if (res.data.status === 'approved' && res.data.token && res.data.user) {
          clearInterval(timer);
          setApprovalWait(null);
          onManualAuthenticated({ token: res.data.token, user: res.data.user });
        } else if (res.data.status === 'rejected' || res.data.status === 'expired') {
          clearInterval(timer);
          setApprovalWait(null);
          setLocalError(
            res.data.status === 'rejected'
              ? 'This login request was rejected by the account owner.'
              : 'The approval request expired. Please try signing in again.',
          );
        }
      } catch {
        // keep polling quietly
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [approvalWait, onManualAuthenticated]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    setLocalSuccess('');
    if (!identifier.trim() || pin.length !== 5) {
      setLocalError('Enter your registered phone number or email and 5-digit PIN.');
      return;
    }
    let resolvedIdentifier = identifier.trim();
    if (loginMode === 'phone' && !resolvedIdentifier.includes('@')) {
      const check = parseAndValidatePhone(resolvedIdentifier, country.iso);
      // Allow raw digit fallback solely for server-side secret-env checks without client-side hardcoding
      if (check.valid) {
        resolvedIdentifier = check.e164;
      } else if (!/^\+?\d{6,16}$/.test(resolvedIdentifier.replace(/\s|-/g, ''))) {
        setLocalError(check.error || 'Enter a valid international phone number.');
        return;
      }
    }
    setBusy(true);
    try {
      const res = await publicJson<{
        status?: string;
        token?: string;
        user?: ManualAuthSession['user'];
        approvalId?: string;
        pollToken?: string;
        message?: string;
      }>('/api/auth/login', {
        identifier: resolvedIdentifier,
        countryCode: country.iso,
        pin,
        deviceId: getBrowserDeviceId(),
      });

      if (res.status === 202 && res.data.approvalId && res.data.pollToken) {
        setApprovalWait({
          approvalId: res.data.approvalId,
          pollToken: res.data.pollToken,
          message: res.data.message || 'Waiting for the account owner to approve this device.',
        });
        return;
      }

      if (!res.ok || !res.data.token || !res.data.user) {
        setLocalError(res.data.error || 'Sign-in failed.');
        return;
      }

      onManualAuthenticated({ token: res.data.token, user: res.data.user });
    } catch {
      setLocalError('Unable to reach authentication server.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    setLocalSuccess('');
    if (pin.length !== 5 || pin !== confirmPin) {
      setLocalError('Enter matching 5-digit numeric PIN codes.');
      return;
    }
    let resolvedIdentifier = identifier.trim();
    if (regMode === 'phone') {
      const check = parseAndValidatePhone(resolvedIdentifier, country.iso);
      if (!check.valid) {
        setLocalError(check.error || 'Enter a valid international phone number.');
        return;
      }
      resolvedIdentifier = check.e164;
    }
    const localeMeta = getUserLocaleMeta(country);
    setBusy(true);
    try {
      const res = await publicJson<{
        token?: string;
        user?: ManualAuthSession['user'];
        recoveryCodes?: string[];
      }>('/api/auth/register', {
        mode: regMode,
        identifier: resolvedIdentifier,
        countryCode: localeMeta.countryCode,
        locale: localeMeta.locale,
        timezone: localeMeta.timezone,
        preferredCurrency: localeMeta.preferredCurrency,
        displayName: displayName.trim() || 'ACNOBASE User',
        pin,
        confirmPin,
        deviceId: getBrowserDeviceId(),
      });
      if (!res.ok || !res.data.token || !res.data.user) {
        setLocalError(res.data.error || 'Registration failed.');
        return;
      }
      setPendingSession({ token: res.data.token, user: res.data.user });
      setRecoveryCodes(res.data.recoveryCodes || []);
      setSavedConfirmed(false);
    } catch {
      setLocalError('Unable to reach registration server.');
    } finally {
      setBusy(false);
    }
  };

  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    setLocalSuccess('');
    if (pin.length !== 5 || pin !== confirmPin) {
      setLocalError('Enter matching new 5-digit PIN codes.');
      return;
    }
    let resolvedIdentifier = identifier.trim();
    if (recoverMode === 'phone' && !resolvedIdentifier.includes('@')) {
      const check = parseAndValidatePhone(resolvedIdentifier, country.iso);
      if (!check.valid) {
        setLocalError(check.error || 'Enter a valid registered international phone number.');
        return;
      }
      resolvedIdentifier = check.e164;
    }
    setBusy(true);
    try {
      const res = await publicJson<{ ok?: boolean; recoveryCodesRemaining?: number }>('/api/auth/recover-pin', {
        identifier: resolvedIdentifier,
        countryCode: country.iso,
        recoveryCode: recoveryCode.trim(),
        newPin: pin,
        confirmPin,
      });
      if (!res.ok) {
        setLocalError(res.data.error || 'Recovery failed.');
        return;
      }
      setTab('login');
      setRecoveryCode('');
      setConfirmPin('');
      setPin('');
      setLocalSuccess(
        `Your 5-digit PIN has been reset. Previous sessions were signed out. (${res.data.recoveryCodesRemaining ?? 0} recovery codes remaining.)`,
      );
    } catch {
      setLocalError('Unable to reach recovery server.');
    } finally {
      setBusy(false);
    }
  };

  const downloadRecoveryCodes = () => {
    if (!recoveryCodes) return;
    const text = [
      'ACNOBASE Account Recovery Codes',
      'Created by THATA',
      '',
      'Store these codes somewhere safe. Each code can be used ONCE to reset your 5-digit PIN.',
      '',
      ...recoveryCodes.map((c, i) => `${i + 1}. ${c}`),
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ACNOBASE-recovery-codes.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const copyRecoveryCodes = async () => {
    if (!recoveryCodes) return;
    await navigator.clipboard.writeText(recoveryCodes.join('\n')).catch(() => {});
    setCopiedCodes(true);
    setTimeout(() => setCopiedCodes(false), 2000);
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Clean single-row header — NO public Admin Login link */}
      <header className="w-full max-w-7xl mx-auto px-6 py-5 flex items-center justify-between gap-8">
        <div className="flex items-center gap-4 whitespace-nowrap shrink-0">
          {onBackToHome && (
            <button
              type="button"
              onClick={onBackToHome}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Home
            </button>
          )}
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center">
              <HardDrive className="w-4 h-4" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">ACNOBASE</span>
          </div>
        </div>
        <div className="flex items-center gap-6 text-sm text-slate-600">
          <a
            href={SUPPORT_WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:inline-flex items-center gap-1.5 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-4 h-4" />
            WhatsApp
          </a>
          <a
            href={SUPPORT_EMAIL_URL}
            className="hidden sm:inline-flex items-center gap-1.5 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            <Mail className="w-4 h-4" />
            Email support
          </a>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-6 py-4 lg:py-8 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Editorial Trust Column */}
          <div className="lg:col-span-7 relative rounded-2xl overflow-hidden bg-slate-900 min-h-[380px] lg:min-h-[600px] flex flex-col justify-end">
            {!imgFailed ? (
              <img
                src="/src/assets/images/acnobase_login_hero_1797829394443.jpg"
                alt="ACNOBASE private layered storage architecture"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="absolute inset-0 w-full h-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/55 to-slate-950/15" />

            <div className="relative z-10 p-8 lg:p-12 text-white">
              <p className="text-sm font-medium text-blue-200 mb-3 tracking-wide">
                5 GB Free Storage · Created by THATA
              </p>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-tight max-w-xl mb-4">
                Your documents. Your privacy. Your control.
              </h1>
              <p className="text-sm sm:text-base text-slate-200 max-w-lg leading-relaxed mb-4">
                ACNOBASE is built to help protect your important documents with private storage, account verification, secure sharing permissions and device security controls.
              </p>
              <p className="text-xs sm:text-sm text-slate-300 max-w-lg leading-relaxed mb-8">
                Your files are private by default. You choose who receives access, and you can manage or revoke sharing permissions. Our administrative tools are designed to manage the service without routine browsing of private user documents.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-white/15 pt-6 text-sm">
                <div className="flex items-start gap-2.5">
                  <FileVideo className="w-4 h-4 text-blue-300 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-semibold text-white">Resumable video</div>
                    <div className="text-xs text-slate-300">Chunked upload & range play</div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <FileText className="w-4 h-4 text-blue-300 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-semibold text-white">Built-in PDF reader</div>
                    <div className="text-xs text-slate-300">Pages, zoom, search & print</div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Share2 className="w-4 h-4 text-blue-300 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-semibold text-white">Phone & email sharing</div>
                    <div className="text-xs text-slate-300">Expiring links & instant revoke</div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Unified Auth Panel (NO public Admin Login button or link) */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
            {recoveryCodes && pendingSession ? (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900">Save your recovery codes</h2>
                  <p className="text-xs text-slate-600 mt-1">
                    These 8 single-use codes are shown only once. Store them safely — you will need one if you ever forget your 5-digit PIN.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 p-4 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs text-slate-900">
                  {recoveryCodes.map((code) => (
                    <div key={code} className="px-2.5 py-1.5 bg-white border border-slate-200 rounded text-center tracking-wider">
                      {code}
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={copyRecoveryCodes}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    {copiedCodes ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedCodes ? 'Copied' : 'Copy all'}
                  </button>
                  <button
                    type="button"
                    onClick={downloadRecoveryCodes}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download .txt
                  </button>
                </div>
                <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={savedConfirmed}
                    onChange={(e) => setSavedConfirmed(e.target.checked)}
                    className="mt-0.5 accent-blue-600"
                  />
                  <span>I have stored my recovery codes securely and understand they will not be shown again.</span>
                </label>
                <button
                  type="button"
                  disabled={!savedConfirmed}
                  onClick={() => onManualAuthenticated(pendingSession)}
                  className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Continue to ACNOBASE
                </button>
              </div>
            ) : approvalWait ? (
              <div className="flex flex-col items-center justify-center text-center py-10 space-y-4">
                <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Clock className="w-6 h-6" />
                </div>
                <h2 className="font-display text-xl font-bold text-slate-900">Approval required</h2>
                <p className="text-sm text-slate-600 max-w-xs">{approvalWait.message}</p>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                  Waiting for account owner response...
                </div>
                <button
                  type="button"
                  onClick={() => setApprovalWait(null)}
                  className="mt-2 px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel request
                </button>
              </div>
            ) : (
              <div>
                {/* Segmented Tabs */}
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-6">
                  {([
                    ['login', 'Sign in'],
                    ['register', 'Create account'],
                    ['recover', 'Forgot PIN'],
                  ] as [AuthTab, string][]).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setTab(id);
                        setLocalError('');
                        setLocalSuccess('');
                      }}
                      className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        tab === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {displayError && (
                  <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700" role="alert">
                    {displayError}
                  </div>
                )}
                {localSuccess && (
                  <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                    {localSuccess}
                  </div>
                )}

                {tab === 'login' && (
                  <form onSubmit={handleLogin} className="space-y-4">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setLoginMode('phone');
                          setLocalError('');
                        }}
                        className={`flex-1 py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                          loginMode === 'phone' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600'
                        }`}
                      >
                        Phone number
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLoginMode('email');
                          setLocalError('');
                        }}
                        className={`flex-1 py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                          loginMode === 'email' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600'
                        }`}
                      >
                        Email / Gmail
                      </button>
                    </div>
                    {loginMode === 'phone' ? (
                      <CountryPhoneInput
                        country={country}
                        onCountryChange={setCountry}
                        value={identifier}
                        onChange={setIdentifier}
                        label="Registered international phone number"
                        showValidation={false}
                      />
                    ) : (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">
                          Registered email / Gmail
                        </label>
                        <div className="relative">
                          <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="email"
                            value={identifier}
                            onChange={(e) => setIdentifier(e.target.value)}
                            placeholder="name@example.com"
                            required
                            className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        5-digit PIN
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="password"
                          inputMode="numeric"
                          value={pin}
                          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 5))}
                          placeholder="•••••"
                          maxLength={5}
                          required
                          className="w-full pl-9 pr-3 py-2.5 text-sm font-mono tracking-widest border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full flex items-center justify-center gap-2 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                    >
                      {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                      Sign in
                    </button>
                  </form>
                )}

                {tab === 'register' && (
                  <form onSubmit={handleRegister} className="space-y-3.5">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setRegMode('phone')}
                        className={`flex-1 py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                          regMode === 'phone' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600'
                        }`}
                      >
                        Phone number
                      </button>
                      <button
                        type="button"
                        onClick={() => setRegMode('email')}
                        className={`flex-1 py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                          regMode === 'email' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600'
                        }`}
                      >
                        Gmail / Email
                      </button>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Full name</label>
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Your name"
                        required
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    {regMode === 'phone' ? (
                      <CountryPhoneInput
                        country={country}
                        onCountryChange={setCountry}
                        value={identifier}
                        onChange={setIdentifier}
                        label="International mobile number"
                        showValidation={true}
                      />
                    ) : (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Email / Gmail address
                        </label>
                        <input
                          type="email"
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder="name@example.com"
                          required
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                        />
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">5-digit PIN</label>
                        <input
                          type="password"
                          inputMode="numeric"
                          value={pin}
                          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 5))}
                          placeholder="•••••"
                          maxLength={5}
                          required
                          className="w-full px-3 py-2 text-sm font-mono tracking-widest border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Confirm PIN</label>
                        <input
                          type="password"
                          inputMode="numeric"
                          value={confirmPin}
                          onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 5))}
                          placeholder="•••••"
                          maxLength={5}
                          required
                          className="w-full px-3 py-2 text-sm font-mono tracking-widest border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full flex items-center justify-center gap-2 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                    >
                      {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                      Create account & get recovery codes
                    </button>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Global phone numbers are normalized to E.164 format. One account per network IP policy applies to standard registrations. You receive 8 single-use recovery codes for PIN resets. SMS OTP and email-link verification require Firebase Console setup before activation.
                    </p>
                  </form>
                )}

                {tab === 'recover' && (
                  <form onSubmit={handleRecover} className="space-y-3.5">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setRecoverMode('phone')}
                        className={`flex-1 py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                          recoverMode === 'phone' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600'
                        }`}
                      >
                        Phone number
                      </button>
                      <button
                        type="button"
                        onClick={() => setRecoverMode('email')}
                        className={`flex-1 py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                          recoverMode === 'email' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600'
                        }`}
                      >
                        Email / Gmail
                      </button>
                    </div>
                    {recoverMode === 'phone' ? (
                      <CountryPhoneInput
                        country={country}
                        onCountryChange={setCountry}
                        value={identifier}
                        onChange={setIdentifier}
                        label="Registered international phone number"
                        showValidation={false}
                      />
                    ) : (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Registered email / Gmail
                        </label>
                        <input
                          type="email"
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder="name@example.com"
                          required
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Unused recovery code
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={recoveryCode}
                          onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
                          placeholder="XXXX-XXXX-XXXX"
                          required
                          className="w-full pl-9 pr-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">New 5-digit PIN</label>
                        <input
                          type="password"
                          inputMode="numeric"
                          value={pin}
                          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 5))}
                          maxLength={5}
                          required
                          className="w-full px-3 py-2 text-sm font-mono tracking-widest border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Confirm PIN</label>
                        <input
                          type="password"
                          inputMode="numeric"
                          value={confirmPin}
                          onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 5))}
                          maxLength={5}
                          required
                          className="w-full px-3 py-2 text-sm font-mono tracking-widest border border-slate-200 rounded-lg"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full flex items-center justify-center gap-2 py-3 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white text-sm font-semibold rounded-xl cursor-pointer"
                    >
                      {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                      Reset 5-digit PIN
                    </button>
                  </form>
                )}

                <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
                  <div className="flex-1 h-px bg-slate-200" />
                  <span>or</span>
                  <div className="flex-1 h-px bg-slate-200" />
                </div>

                <button
                  type="button"
                  onClick={onGoogleSignIn}
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-3 px-5 py-3 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#fff" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#fff" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#fff" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                    <path fill="#fff" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  </svg>
                  <span>{loading ? 'Signing in...' : 'Continue with Google'}</span>
                  {!loading && <ArrowRight className="w-4 h-4 ml-auto opacity-80" />}
                </button>
              </div>
            )}

            <div className="mt-6 pt-4 border-t border-slate-100 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                Created by <strong className="text-slate-700 font-semibold">THATA</strong>
              </span>
              <div className="flex items-center gap-3">
                <a href={SUPPORT_WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="hover:text-blue-600">
                  {SUPPORT_WHATSAPP_INTL}
                </a>
                <span aria-hidden="true">·</span>
                <a href={SUPPORT_EMAIL_URL} className="hover:text-blue-600">
                  {SUPPORT_EMAIL}
                </a>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
