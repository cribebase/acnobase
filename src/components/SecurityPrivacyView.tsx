import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Lock,
  Laptop,
  Trash2,
  Loader2,
  KeyRound,
  Copy,
  Download,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { doc, setDoc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { apiJson } from '../lib/api';
import {
  formatTimestamp,
  SecurityEventRecord,
  UserDeviceRecord,
} from '../lib/types';
import { CountryOption, detectDefaultCountry, parseAndValidatePhone } from '../lib/countries';
import { CountryPhoneInput } from './CountryPhoneInput';

interface SecurityOverview {
  phoneConfigured: boolean;
  phoneMasked: string;
  pinConfigured: boolean;
  recoveryCodesRemaining: number;
  singleDeviceEnabled: boolean;
  deviceApprovalEnabled: boolean;
  ipRiskProtectionEnabled: boolean;
  loginNotificationsEnabled: boolean;
  initialIpHashShort: string;
  devices: Array<{
    deviceId: string;
    deviceName: string;
    browser: string;
    os: string;
    ipHashShort: string;
    trusted: boolean;
    status: string;
    lastActiveAt: number;
  }>;
  pendingApprovals: Array<{
    approvalId: string;
    deviceName: string;
    browser: string;
    os: string;
    ipHashShort: string;
    riskReason: string;
    requestedAt: number;
    expiresAt: number;
  }>;
  loginHistory: Array<{
    id: string;
    deviceName: string;
    ipHashShort: string;
    status: string;
    riskLevel: string;
    detail: string;
    createdAt: number;
  }>;
}

interface SecurityPrivacyViewProps {
  userId: string;
  isManualAuth?: boolean;
  currentPhoneMasked: string;
  devices: UserDeviceRecord[];
  securityEvents: SecurityEventRecord[];
  onRefresh: () => Promise<void>;
}

export function SecurityPrivacyView({
  userId,
  isManualAuth = false,
  currentPhoneMasked,
  devices,
  securityEvents,
  onRefresh,
}: SecurityPrivacyViewProps) {
  const [overview, setOverview] = useState<SecurityOverview | null>(null);
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneCountry, setPhoneCountry] = useState<CountryOption>(() => detectDefaultCountry());
  const [pinInput, setPinInput] = useState('');
  const [verifyPinInput, setVerifyPinInput] = useState('');
  const [regenPin, setRegenPin] = useState('');
  const [newCodes, setNewCodes] = useState<string[] | null>(null);
  const [copiedCodes, setCopiedCodes] = useState(false);
  const [saving, setSaving] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  const loadOverview = async () => {
    try {
      const res = await apiJson<SecurityOverview>('/api/security/overview');
      setOverview(res);
    } catch {
      // fallback gracefully
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const handleToggleSetting = async (
    key: 'singleDeviceEnabled' | 'deviceApprovalEnabled' | 'ipRiskProtectionEnabled' | 'loginNotificationsEnabled',
    nextVal: boolean,
  ) => {
    setError('');
    setMessage('');
    try {
      await apiJson('/api/security/settings', {
        method: 'POST',
        body: JSON.stringify({ [key]: nextVal }),
      });
      if (!isManualAuth) {
        await setDoc(
          doc(db, 'userSecurity', userId),
          {
            ownerId: userId,
            singleDeviceEnabled: key === 'singleDeviceEnabled' ? nextVal : (overview?.singleDeviceEnabled ?? true),
            deviceApprovalEnabled: key === 'deviceApprovalEnabled' ? nextVal : (overview?.deviceApprovalEnabled ?? false),
            ipRiskProtectionEnabled: key === 'ipRiskProtectionEnabled' ? nextVal : (overview?.ipRiskProtectionEnabled ?? true),
            loginNotificationsEnabled: key === 'loginNotificationsEnabled' ? nextVal : (overview?.loginNotificationsEnabled ?? true),
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        ).catch(() => {});
      }
      await loadOverview();
      setMessage('Security setting updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update setting.');
    }
  };

  const handleApprovalDecision = async (approvalId: string, decision: 'approved' | 'rejected') => {
    setError('');
    setMessage('');
    try {
      await apiJson(`/api/security/approvals/${encodeURIComponent(approvalId)}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setMessage(`Login request ${decision}.`);
      await loadOverview();
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update approval request.');
    }
  };

  const handleSavePhonePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    const check = parseAndValidatePhone(phoneInput, phoneCountry.iso);
    if (!check.valid) {
      setError(check.error || 'Enter a valid international phone number.');
      return;
    }
    if (pinInput && !/^\d{5}$/.test(pinInput)) {
      setError('Security PIN must be exactly 5 digits.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiJson<{
        ok: boolean;
        phoneHash: string;
        phoneMasked: string;
        pinConfigured: boolean;
        recoveryCodes?: string[];
      }>('/api/security/phone-pin', {
        method: 'POST',
        body: JSON.stringify({ phoneNumber: check.e164, countryCode: phoneCountry.iso, pin: pinInput }),
      });

      if (!isManualAuth) {
        await setDoc(doc(db, 'phoneLookup', res.phoneHash), {
          ownerId: userId,
          phoneHash: res.phoneHash,
          phoneMasked: res.phoneMasked,
          createdAt: serverTimestamp(),
        }).catch(() => {});
        await updateDoc(doc(db, 'users', userId), {
          phoneMasked: res.phoneMasked,
          pinConfigured: res.pinConfigured,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      if (res.recoveryCodes?.length) {
        setNewCodes(res.recoveryCodes);
      }
      setPhoneInput('');
      setPinInput('');
      setMessage(`Linked ${res.phoneMasked} successfully.`);
      await loadOverview();
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save phone & PIN.');
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyPin = async () => {
    setError('');
    setMessage('');
    setVerifying(true);
    try {
      await apiJson('/api/security/verify-pin', {
        method: 'POST',
        body: JSON.stringify({ pin: verifyPinInput }),
      });
      setVerifyPinInput('');
      setMessage('5-digit security PIN verified.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PIN verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  const handleRegenerateCodes = async () => {
    setError('');
    setMessage('');
    try {
      const res = await apiJson<{ recoveryCodes: string[] }>('/api/security/recovery-codes/regenerate', {
        method: 'POST',
        body: JSON.stringify({ currentPin: regenPin }),
      });
      setNewCodes(res.recoveryCodes);
      setRegenPin('');
      setMessage('Fresh recovery codes generated. Previous codes are now invalid.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to regenerate recovery codes.');
    }
  };

  const handleRevokeDevice = async (deviceId: string) => {
    try {
      await apiJson(`/api/security/devices/${encodeURIComponent(deviceId)}/revoke`, { method: 'POST' });
      if (!isManualAuth) {
        await deleteDoc(doc(db, 'users', userId, 'devices', deviceId)).catch(() => {});
      }
      await loadOverview();
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not revoke device.');
    }
  };

  const downloadCodes = () => {
    if (!newCodes) return;
    const text = [
      'ACNOBASE Account Recovery Codes',
      'Created by THATA',
      '',
      ...newCodes.map((c, i) => `${i + 1}. ${c}`),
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

  const maskedPhone = overview?.phoneMasked || currentPhoneMasked;

  return (
    <div className="space-y-8 max-w-5xl">
      {/* Privacy Promise Hero */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-7 p-6 lg:p-8 flex flex-col justify-center">
          <div className="flex items-center gap-2 text-blue-600 text-xs font-semibold mb-2">
            <ShieldCheck className="w-4 h-4" />
            Your documents. Your privacy. Your control.
          </div>
          <h2 className="font-display text-2xl font-bold text-slate-900 mb-3">
            Your Documents Belong to You
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed mb-3">
            ACNOBASE is designed around private-by-default document storage. Your documents are not publicly visible. Files are accessible only to their owners and people who have been granted valid sharing permissions.
          </p>
          <p className="text-sm text-slate-600 leading-relaxed">
            Administrative dashboards are designed to operate using account information, payment information and necessary storage and security metadata, rather than routine access to private document contents.
          </p>
        </div>
        <div className="lg:col-span-5 bg-slate-100 min-h-[220px] relative">
          {!imgFailed ? (
            <img
              src="/src/assets/images/acnobase_privacy_vault_1797829395526.jpg"
              alt="ACNOBASE private modular storage vault"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-slate-200 text-slate-500">
              <ShieldCheck className="w-12 h-12" />
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700" role="alert">
          {error}
        </div>
      )}
      {message && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
          {message}
        </div>
      )}

      {/* Pending New-Device Approval Requests */}
      {overview && overview.pendingApprovals.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-amber-900 font-semibold text-sm">
            <AlertTriangle className="w-4 h-4" />
            Pending login approval requests
          </div>
          {overview.pendingApprovals.map((ap) => (
            <div key={ap.approvalId} className="bg-white border border-amber-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-slate-900">{ap.deviceName}</div>
                <div className="text-xs text-slate-600">
                  {ap.riskReason} · Network ID {ap.ipHashShort}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleApprovalDecision(ap.approvalId, 'approved')}
                  className="px-3.5 py-1.5 bg-emerald-600 text-white text-xs font-semibold rounded-lg hover:bg-emerald-700 cursor-pointer"
                >
                  Approve
                </button>
                <button
                  onClick={() => handleApprovalDecision(ap.approvalId, 'rejected')}
                  className="px-3.5 py-1.5 bg-red-600 text-white text-xs font-semibold rounded-lg hover:bg-red-700 cursor-pointer"
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Security Protection Toggles */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <h3 className="font-display text-lg font-bold text-slate-900">Device & IP Protection Settings</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Control how ACNOBASE protects your account across devices and changing networks.
          </p>
        </div>

        <div className="divide-y divide-slate-100">
          {[
            {
              key: 'singleDeviceEnabled' as const,
              title: 'Single-device active session',
              desc: 'Automatically sign out the previous device whenever you log in on a new device.',
              value: overview?.singleDeviceEnabled ?? true,
            },
            {
              key: 'deviceApprovalEnabled' as const,
              title: 'Require owner approval for new devices',
              desc: 'Block unfamiliar devices until you click Approve from your active trusted device.',
              value: overview?.deviceApprovalEnabled ?? false,
            },
            {
              key: 'ipRiskProtectionEnabled' as const,
              title: 'First-IP & suspicious network verification',
              desc: 'Treat logins from changed IP addresses on unfamiliar devices as high risk and request approval.',
              value: overview?.ipRiskProtectionEnabled ?? true,
            },
            {
              key: 'loginNotificationsEnabled' as const,
              title: 'Login & session security notifications',
              desc: 'Notify you immediately when a new device signs in or replaces a prior session.',
              value: overview?.loginNotificationsEnabled ?? true,
            },
          ].map((item) => (
            <label key={item.key} className="py-3.5 flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-slate-900">{item.title}</div>
                <div className="text-xs text-slate-500">{item.desc}</div>
              </div>
              <input
                type="checkbox"
                checked={item.value}
                onChange={(e) => handleToggleSetting(item.key, e.target.checked)}
                className="w-4 h-4 accent-blue-600 shrink-0"
              />
            </label>
          ))}
        </div>
        {overview?.initialIpHashShort && (
          <p className="text-[11px] font-mono text-slate-400">
            Initial registration network fingerprint (hashed): {overview.initialIpHashShort}
          </p>
        )}
      </div>

      {/* Recovery Codes Panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-blue-600" />
              PIN Recovery Codes
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Unused codes remaining: <strong className="font-mono text-slate-900">{overview?.recoveryCodesRemaining ?? 0}</strong>. Only secure hashes are stored.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isManualAuth && overview?.pinConfigured && (
              <input
                type="password"
                inputMode="numeric"
                value={regenPin}
                onChange={(e) => setRegenPin(e.target.value.replace(/\D/g, '').slice(0, 5))}
                placeholder="Current PIN"
                maxLength={5}
                className="w-28 px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
              />
            )}
            <button
              onClick={handleRegenerateCodes}
              className="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              Regenerate 8 codes
            </button>
          </div>
        </div>

        {newCodes && (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <p className="text-xs font-medium text-slate-700">
              Save these codes now — they are shown only once:
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
              {newCodes.map((c) => (
                <div key={c} className="bg-white border border-slate-200 rounded py-1.5 text-center">
                  {c}
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                onClick={async () => {
                  await navigator.clipboard.writeText(newCodes.join('\n')).catch(() => {});
                  setCopiedCodes(true);
                  setTimeout(() => setCopiedCodes(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-slate-200 bg-white rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                {copiedCodes ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedCodes ? 'Copied' : 'Copy'}
              </button>
              <button
                onClick={downloadCodes}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-slate-200 bg-white rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download .txt
              </button>
            </div>
          </div>
        )}
      </div>

      {/* International Phone Number & 5-digit PIN */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              International Phone Number & Security PIN
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Link your international phone number (normalized to E.164) to receive phone-number shares and configure a 5-digit PIN.
            </p>
          </div>
          {maskedPhone && (
            <div className="text-xs font-mono text-emerald-700">
              Linked: {maskedPhone} {overview?.pinConfigured ? '· PIN active' : ''}
            </div>
          )}
        </div>

        <form onSubmit={handleSavePhonePin} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <CountryPhoneInput
            country={phoneCountry}
            onCountryChange={setPhoneCountry}
            value={phoneInput}
            onChange={setPhoneInput}
            label="Phone number"
            showValidation={false}
          />
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">5-digit PIN (optional)</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                inputMode="numeric"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 5))}
                placeholder="•••••"
                maxLength={5}
                className="w-full pl-9 pr-3 py-2.5 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white text-sm font-medium rounded-lg cursor-pointer"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Save phone & PIN
          </button>
        </form>

        {overview?.pinConfigured && (
          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
            <input
              type="password"
              inputMode="numeric"
              value={verifyPinInput}
              onChange={(e) => setVerifyPinInput(e.target.value.replace(/\D/g, '').slice(0, 5))}
              placeholder="Test 5-digit PIN"
              maxLength={5}
              className="w-40 px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
            />
            <button
              onClick={handleVerifyPin}
              disabled={verifying || verifyPinInput.length !== 5}
              className="px-4 py-2 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-slate-300 cursor-pointer"
            >
              Verify PIN
            </button>
          </div>
        )}
      </div>

      {/* Active Devices */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="font-display text-base font-bold text-slate-900">Active Sessions & Devices</h3>
        </div>
        {(overview?.devices?.length || 0) === 0 && devices.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">No additional devices recorded yet.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {(overview?.devices?.length
              ? overview.devices
              : devices.map((d) => ({
                  deviceId: d.id,
                  deviceName: d.deviceName,
                  browser: d.platform || 'Web',
                  os: '',
                  ipHashShort: '',
                  status: d.sessionStatus,
                  lastActiveAt: d.lastActiveAt?.toMillis?.() || Date.now(),
                }))
            ).map((d) => (
              <div key={d.deviceId} className="px-6 py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <Laptop className="w-5 h-5 text-slate-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">{d.deviceName}</div>
                    <div className="text-xs text-slate-500 font-mono">
                      {d.status}
                      {d.ipHashShort ? ` · IP ${d.ipHashShort}` : ''} · {new Date(d.lastActiveAt).toLocaleString()}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => handleRevokeDevice(d.deviceId)}
                  className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-700 font-medium cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Revoke
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Login & Security History */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="font-display text-base font-bold text-slate-900">Login & Security History</h3>
        </div>
        {(overview?.loginHistory?.length || 0) === 0 && securityEvents.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">No login events recorded yet.</div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            {overview?.loginHistory?.map((ev) => (
              <div key={ev.id} className="px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <span className="font-semibold text-slate-900">{ev.status.replace('_', ' ')}</span>
                  <span className="text-slate-600 ml-2">{ev.deviceName} — {ev.detail}</span>
                </div>
                <span className="text-slate-400 font-mono">
                  IP {ev.ipHashShort} · {ev.riskLevel} risk · {new Date(ev.createdAt).toLocaleDateString()}
                </span>
              </div>
            ))}
            {securityEvents.map((ev) => (
              <div key={ev.id} className="px-6 py-3 flex items-center justify-between gap-4 text-xs">
                <div>
                  <span className="font-semibold text-slate-900">{ev.eventType}</span>
                  <span className="text-slate-600 ml-2">{ev.detail}</span>
                </div>
                <span className="text-slate-400 font-mono">{formatTimestamp(ev.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Privacy Policy Statements */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8 space-y-6">
        <h3 className="font-display text-xl font-bold text-slate-900">Privacy Policy Highlights</h3>
        <div className="space-y-2">
          <h4 className="text-sm font-bold text-slate-900">Account Security and Device Protection</h4>
          <p className="text-sm text-slate-600 leading-relaxed">
            ACNOBASE provides account protection features designed to help users safeguard their documents and account access. These may include verified phone or email authentication, PIN protection, recovery codes, device management, suspicious-login detection and new-device approval.
          </p>
          <p className="text-sm text-slate-600 leading-relaxed">
            Users can review their active sessions and configure available device-security preferences. When single-device protection is enabled, signing in on a new device can revoke the previous active session. We may process limited security information, such as login timestamps, device information and IP-related risk signals, to detect unauthorized access and protect accounts. This information is handled under our privacy and retention policies.
          </p>
        </div>
        <div className="space-y-2 pt-4 border-t border-slate-100">
          <h4 className="text-sm font-bold text-slate-900">Your Documents Belong to You</h4>
          <p className="text-sm text-slate-600 leading-relaxed">
            ACNOBASE is designed around private-by-default document storage. Your documents are not publicly visible. Files are accessible only to their owners and people who have been granted valid sharing permissions. Administrative dashboards are designed to operate using account information, payment information and necessary storage and security metadata, rather than routine access to private document contents. We use access controls, database security rules and private storage permissions to protect stored documents.
          </p>
        </div>
      </div>
    </div>
  );
}
