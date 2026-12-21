import { useState } from 'react';
import { X, UserPlus, Trash2, Loader2, Shield, Users } from 'lucide-react';
import {
  doc,
  setDoc,
  updateDoc,
  addDoc,
  collection,
  serverTimestamp,
  getDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { apiJson } from '../lib/api';
import { SharePermission, ShareRecord } from '../lib/types';
import { parseAndValidatePhone } from '../lib/countries';

interface ShareResource {
  id: string;
  name: string;
  type: 'file' | 'folder';
  mimeType?: string;
  fileType?: string;
  fileSize?: number;
}

interface ShareModalProps {
  resource: ShareResource;
  existingShares: ShareRecord[];
  ownerId: string;
  ownerName: string;
  isManualAuth?: boolean;
  onClose: () => void;
  onSharesChanged: () => Promise<void>;
}

export function ShareModal({
  resource,
  existingShares,
  ownerId,
  ownerName,
  isManualAuth = false,
  onClose,
  onSharesChanged,
}: ShareModalProps) {
  const [recipientInput, setRecipientInput] = useState('');
  const [permission, setPermission] = useState<SharePermission>('viewer');
  const [expiry, setExpiry] = useState<'never' | '24h' | '7d' | '30d'>('never');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const itemShares = existingShares.filter(
    (s) => s.resourceId === resource.id && s.status !== 'revoked',
  );

  const computeExpiryMs = (): number | undefined => {
    const now = Date.now();
    if (expiry === '24h') return now + 24 * 60 * 60 * 1000;
    if (expiry === '7d') return now + 7 * 24 * 60 * 60 * 1000;
    if (expiry === '30d') return now + 30 * 24 * 60 * 60 * 1000;
    return undefined;
  };

  const handleShare = async () => {
    setError('');
    setSuccess('');
    const clean = recipientInput.trim();
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean.toLowerCase());
    const phoneCheck = isEmail ? null : parseAndValidatePhone(clean, 'BD');
    if (!isEmail && !phoneCheck?.valid) {
      setError('Enter a valid international phone number (e.g., +447400123456) or registered email address.');
      return;
    }

    setBusy(true);
    try {
      const resolved = await apiJson<{ recipientId: string; recipientMasked: string; phoneMasked: string }>(
        '/api/shares/resolve-recipient',
        {
          method: 'POST',
          body: JSON.stringify({
            recipient: isEmail ? clean.toLowerCase() : phoneCheck!.e164,
            countryCode: phoneCheck?.country || 'BD',
          }),
        },
      );
      const masked = resolved.recipientMasked || resolved.phoneMasked;
      const shareId = `${resource.id}__${resolved.recipientId}`;
      const expiresAt = computeExpiryMs();

      if (!isManualAuth) {
        const shareRef = doc(db, 'shares', shareId);
        const existingSnap = await getDoc(shareRef);
        if (existingSnap.exists()) {
          await updateDoc(shareRef, {
            permission,
            status: 'pending',
            resourceName: resource.name,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(shareRef, {
            ownerId,
            ownerName,
            recipientId: resolved.recipientId,
            recipientPhoneMasked: masked,
            resourceType: resource.type,
            resourceId: resource.id,
            resourceName: resource.name,
            resourceMimeType: resource.mimeType || '',
            resourceFileType: resource.fileType || '',
            resourceFileSize: resource.fileSize || 0,
            permission,
            status: 'pending',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await addDoc(collection(db, 'notifications'), {
          recipientId: resolved.recipientId,
          type: 'share',
          title: 'New shared item',
          message: `${ownerName} shared "${resource.name}" with you as ${permission}.`,
          read: false,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }

      await apiJson('/api/shares/sync', {
        method: 'POST',
        body: JSON.stringify({
          shareId,
          resourceId: resource.id,
          resourceType: resource.type,
          resourceName: resource.name,
          recipientId: resolved.recipientId,
          recipientMasked: masked,
          permission,
          status: 'pending',
          expiresAt,
        }),
      });

      setRecipientInput('');
      setSuccess(
        `Shared with ${masked} as ${permission}${expiresAt ? ` (expires in ${expiry})` : ''}.`,
      );
      await onSharesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to share item.');
    } finally {
      setBusy(false);
    }
  };

  const handlePermissionChange = async (share: ShareRecord, nextPerm: SharePermission) => {
    setError('');
    try {
      if (!isManualAuth) {
        await updateDoc(doc(db, 'shares', share.id), {
          permission: nextPerm,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      await apiJson('/api/shares/sync', {
        method: 'POST',
        body: JSON.stringify({
          shareId: share.id,
          resourceId: share.resourceId,
          resourceType: share.resourceType,
          resourceName: share.resourceName,
          recipientId: share.recipientId,
          recipientMasked: share.recipientPhoneMasked,
          permission: nextPerm,
          status: share.status,
        }),
      });
      await onSharesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update permission.');
    }
  };

  const handleRevoke = async (share: ShareRecord) => {
    setError('');
    try {
      if (!isManualAuth) {
        await updateDoc(doc(db, 'shares', share.id), {
          status: 'revoked',
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      await apiJson(`/api/shares/${encodeURIComponent(share.id)}`, { method: 'DELETE' });
      await onSharesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke access.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Share ${resource.name}`}
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 truncate">Share "{resource.name}"</h2>
            <p className="text-xs text-slate-500">Share by ACNOBASE phone number or registered email</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
            aria-label="Close share dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700" role="alert">
              {error}
            </div>
          )}
          {success && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              {success}
            </div>
          )}

          <div className="space-y-3">
            <label className="block text-xs font-semibold text-slate-700">
              Recipient phone number or email
            </label>
            <div className="relative">
              <Users className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={recipientInput}
                onChange={(e) => setRecipientInput(e.target.value)}
                placeholder="+447400123456 or name@example.com"
                className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <select
                value={permission}
                onChange={(e) => setPermission(e.target.value as SharePermission)}
                className="flex-1 min-w-[120px] px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="viewer">Viewer (preview & read)</option>
                <option value="commenter">Commenter (view & comment)</option>
                <option value="editor">Editor (manage item)</option>
              </select>
              <select
                value={expiry}
                onChange={(e) => setExpiry(e.target.value as 'never' | '24h' | '7d' | '30d')}
                className="flex-1 min-w-[120px] px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="never">Never expires</option>
                <option value="24h">Expires in 24 hours</option>
                <option value="7d">Expires in 7 days</option>
                <option value="30d">Expires in 30 days</option>
              </select>
              <button
                onClick={handleShare}
                disabled={busy}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
                Send
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <h3 className="text-xs font-semibold text-slate-700 mb-3">People with access</h3>
            {itemShares.length === 0 ? (
              <p className="text-xs text-slate-500">Only you have access to this {resource.type}.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {itemShares.map((s) => (
                  <div key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-mono text-slate-900">{s.recipientPhoneMasked}</div>
                      <div className="text-xs text-slate-500 capitalize">
                        {s.status} · {s.permission}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={s.permission}
                        onChange={(e) => handlePermissionChange(s, e.target.value as SharePermission)}
                        className="px-2 py-1 text-xs border border-slate-200 rounded-md bg-white"
                      >
                        <option value="viewer">Viewer</option>
                        <option value="commenter">Commenter</option>
                        <option value="editor">Editor</option>
                      </select>
                      <button
                        onClick={() => handleRevoke(s)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-red-50 cursor-pointer"
                        title="Revoke access"
                        aria-label={`Revoke access for ${s.recipientPhoneMasked}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-start gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100">
            <Shield className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <span>
              Revoking access blocks private preview links immediately. Recipient phone numbers and emails remain masked.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
