import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { apiJson } from '../../lib/api';
import { formatBytes } from '../../lib/types';
import {
  AdminPaymentItem,
  AdminShareItem,
  AdminStorageData,
  AdminSubHistoryItem,
  AdminSubRow,
  AdminTicketItem,
  ConfirmState,
  fmtDateTime,
  statusTextClass,
} from './adminTypes';

interface NotifyFn {
  (text: string, type?: 'success' | 'error' | 'info'): void;
}

interface ConfirmFn {
  (state: ConfirmState): void;
}

// ------------------------------------------------------------------
// 6. Subscription Management
// ------------------------------------------------------------------
export function AdminSubscriptionsSection({
  notify,
  confirm,
}: {
  notify: NotifyFn;
  confirm: ConfirmFn;
}) {
  const [subs, setSubs] = useState<AdminSubRow[]>([]);
  const [history, setHistory] = useState<AdminSubHistoryItem[]>([]);
  const [search, setSearch] = useState('');
  const [planFilter, setPlanFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<AdminSubRow | null>(null);
  const [action, setAction] = useState<'upgrade' | 'downgrade' | 'activate' | 'renew' | 'assign_free' | 'cancel' | 'extend' | 'custom_quota'>('upgrade');
  const [planId, setPlanId] = useState<'free' | 'basic_20' | 'pro_30'>('basic_20');
  const [extendDays, setExtendDays] = useState('30');
  const [customQuotaGB, setCustomQuotaGB] = useState('25');
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiJson<{ subscriptions: AdminSubRow[]; history: AdminSubHistoryItem[] }>('/api/admin/subscriptions');
      setSubs(res.subscriptions || []);
      setHistory(res.history || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load subscriptions.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = subs.filter((s) => {
    if (planFilter !== 'all' && s.planId !== planFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return s.displayName.toLowerCase().includes(q) || s.email.toLowerCase().includes(q) || s.phoneMasked.toLowerCase().includes(q) || s.uid.toLowerCase().includes(q);
  });

  const applyChange = () => {
    if (!editing || !reason.trim()) {
      notify('A clear reason is required for every subscription change.', 'error');
      return;
    }
    confirm({
      title: `Update subscription for ${editing.displayName}?`,
      message: 'Existing user files are never deleted on downgrade or expiry; over-quota only blocks new uploads.',
      confirmLabel: 'Confirm update',
      onConfirm: async () => {
        await apiJson('/api/admin/subscriptions/update', {
          method: 'POST',
          body: JSON.stringify({
            uid: editing.uid,
            action,
            planId,
            extendDays: Number(extendDays),
            customQuotaGB: Number(customQuotaGB),
            reason: reason.trim(),
          }),
        });
        setEditing(null);
        setReason('');
        notify('Subscription updated and recorded in history ledger.', 'success');
        await load();
      },
    });
  };

  const recalculate = async (uid: string) => {
    const res = await apiJson<{ usedBytes: number; fileCount: number }>(`/api/admin/subscriptions/${encodeURIComponent(uid)}/recalculate`, {
      method: 'POST',
    });
    notify(`Recalculated: ${formatBytes(res.usedBytes)} across ${res.fileCount} files.`, 'info');
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Subscription Management</h1>
          <p className="text-sm text-slate-600 mt-0.5">Free 5 GB · Basic 20 GB (700 BDT) · Pro 30 GB (1,400 BDT). Never deletes files on downgrade.</p>
        </div>
        <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 bg-white rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-3">
        <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search user..." className="flex-1 min-w-[200px] px-3 py-2 text-xs border border-slate-200 rounded-lg" />
        <select value={planFilter} onChange={(e) => setPlanFilter(e.target.value)} className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
          <option value="all">All plans</option>
          <option value="free">Free (5 GB)</option>
          <option value="basic_20">Basic (20 GB)</option>
          <option value="pro_30">Pro (30 GB)</option>
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">User</th>
              <th className="px-4 py-3 font-medium">Plan</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium text-right">Usage / Quota</th>
              <th className="px-4 py-3 font-medium">Expires</th>
              <th className="px-4 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={6} className="p-8 text-center text-slate-500">Loading subscriptions...</td></tr>
            ) : filtered.map((s) => (
              <tr key={s.uid}>
                <td className="px-4 py-3">
                  <div className="font-semibold text-slate-900">{s.displayName}</div>
                  <div className="text-[11px] font-mono text-slate-500">{s.email || s.phoneMasked || s.uid}</div>
                </td>
                <td className="px-4 py-3 font-mono">{s.planId}</td>
                <td className="px-4 py-3">
                  <span className={`inline-block px-2 py-0.5 border rounded text-[11px] capitalize ${statusTextClass(s.status)}`}>{s.status}</span>
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">
                  <span className={s.overQuota ? 'text-red-700 font-bold' : 'text-slate-700'}>
                    {formatBytes(s.usedBytes)} / {formatBytes(s.quotaBytes)}
                  </span>
                </td>
                <td className="px-4 py-3 font-mono text-slate-500">{s.expiresAt ? fmtDateTime(s.expiresAt) : '—'}</td>
                <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                  <button onClick={() => recalculate(s.uid)} className="text-slate-600 hover:underline cursor-pointer">Recalc</button>
                  <button onClick={() => { setEditing(s); setPlanId(s.planId); setAction('upgrade'); setReason(''); }} className="text-blue-600 font-semibold hover:underline cursor-pointer">Manage</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Subscription History Ledger */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-bold text-slate-900">Subscription History Ledger ({history.length})</div>
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">Date</th>
              <th className="px-4 py-3 font-medium">User</th>
              <th className="px-4 py-3 font-medium">Action</th>
              <th className="px-4 py-3 font-medium">Change</th>
              <th className="px-4 py-3 font-medium">Reason</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {history.length === 0 ? (
              <tr><td colSpan={5} className="p-6 text-center text-slate-500">No subscription changes recorded yet.</td></tr>
            ) : history.slice(0, 40).map((h) => (
              <tr key={h.id}>
                <td className="px-4 py-2.5 font-mono text-slate-500">{fmtDateTime(h.createdAt)}</td>
                <td className="px-4 py-2.5 font-mono text-slate-700">{h.uid}</td>
                <td className="px-4 py-2.5 font-mono">{h.action}</td>
                <td className="px-4 py-2.5 font-mono">{h.previousPlan} → {h.newPlan} ({formatBytes(h.newQuotaBytes)})</td>
                <td className="px-4 py-2.5 text-slate-600">{h.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Manage Subscription Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">Manage {editing.displayName}</h2>
              <button onClick={() => setEditing(null)} className="text-slate-400 hover:text-slate-900 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Action</label>
                <select value={action} onChange={(e) => setAction(e.target.value as typeof action)} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
                  <option value="upgrade">Upgrade plan</option>
                  <option value="downgrade">Downgrade plan</option>
                  <option value="activate">Activate plan</option>
                  <option value="renew">Renew 30 days</option>
                  <option value="extend">Extend expiry days</option>
                  <option value="assign_free">Assign Free (5 GB)</option>
                  <option value="custom_quota">Set custom quota (GB)</option>
                  <option value="cancel">Cancel subscription</option>
                </select>
              </div>
              {(['upgrade', 'downgrade', 'activate', 'renew'].includes(action)) && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Target Plan</label>
                  <select value={planId} onChange={(e) => setPlanId(e.target.value as typeof planId)} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
                    <option value="free">Free — 5 GB</option>
                    <option value="basic_20">Basic — 20 GB (700 BDT)</option>
                    <option value="pro_30">Pro — 30 GB (1,400 BDT)</option>
                  </select>
                </div>
              )}
              {action === 'extend' && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Days to extend (1–365)</label>
                  <input type="number" min={1} max={365} value={extendDays} onChange={(e) => setExtendDays(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
                </div>
              )}
              {action === 'custom_quota' && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Custom Quota (GB)</label>
                  <input type="number" min={1} max={2000} value={customQuotaGB} onChange={(e) => setCustomQuotaGB(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
                </div>
              )}
              <div>
                <label className="block font-medium text-slate-700 mb-1">Mandatory reason</label>
                <textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain why this change is made..." className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setEditing(null)} className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer">Cancel</button>
              <button onClick={applyChange} disabled={!reason.trim()} className="px-4 py-2 text-xs font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-slate-300 cursor-pointer">Apply</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------
// 7. Payment Applications
// ------------------------------------------------------------------
export function AdminPaymentsSection({
  notify,
  confirm,
}: {
  notify: NotifyFn;
  confirm: ConfirmFn;
}) {
  const [payments, setPayments] = useState<AdminPaymentItem[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiJson<{ payments: AdminPaymentItem[] }>('/api/admin/payments');
      setPayments(res.payments || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load payment applications.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const decide = (p: AdminPaymentItem, decision: 'approved' | 'rejected' | 'needs_info') => {
    const note = notes[p.id] || '';
    const run = async () => {
      await apiJson(`/api/admin/payments/${encodeURIComponent(p.id)}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision, reviewNote: note }),
      });
      notify(`Payment marked ${decision}.`, 'success');
      await load();
    };
    if (decision === 'needs_info') {
      run().catch((err) => notify(err instanceof Error ? err.message : 'Action failed.', 'error'));
      return;
    }
    confirm({
      title: decision === 'approved' ? `Approve TxID ${p.transactionId}?` : `Reject TxID ${p.transactionId}?`,
      message:
        decision === 'approved'
          ? `Atomically activates ${p.planId} for ${p.userDisplayName}, writes the unique transaction ledger, and sends a user notification.`
          : 'Marks this application rejected and notifies the user with your review note.',
      confirmLabel: decision === 'approved' ? 'Approve & upgrade' : 'Reject payment',
      danger: decision === 'rejected',
      onConfirm: run,
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Payment Applications</h1>
          <p className="text-sm text-slate-600 mt-0.5">Atomic approval workflow with duplicate transaction protection and exact-amount verification.</p>
        </div>
        <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 bg-white rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin inline mr-2 text-blue-600" /> Loading applications...
        </div>
      ) : payments.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">No payment applications submitted yet.</div>
      ) : (
        <div className="space-y-3">
          {payments.map((p) => {
            const canAct = p.status === 'pending' || p.status === 'needs_info';
            return (
              <div key={p.id} className={`bg-white border rounded-xl p-5 space-y-3 ${p.duplicateFlag ? 'border-red-300' : 'border-slate-200'}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{p.userDisplayName}</span>
                      <span className={`px-2 py-0.5 border rounded text-[11px] font-medium uppercase ${statusTextClass(p.status)}`}>{p.status}</span>
                      {p.duplicateFlag && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-red-300 bg-red-50 text-red-700 rounded text-[11px] font-semibold">
                          <AlertTriangle className="w-3 h-3" /> DUPLICATE TXID
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-600 font-mono">
                      TxID: <strong>{p.transactionId}</strong> · {p.method} · Sender {p.senderNumber} · Plan {p.planId}
                    </div>
                    <div className="text-xs text-slate-600">
                      Amount: <strong className="font-mono">{p.amountBDT} BDT</strong>{' '}
                      {p.amountMatches ? (
                        <span className="text-emerald-700 font-medium">(matches plan price)</span>
                      ) : (
                        <span className="text-red-700 font-semibold">(expected {p.expectedAmountBDT} BDT)</span>
                      )}
                      {' · '}Submitted {fmtDateTime(p.createdAt)}
                    </div>
                    {p.proofNote && <div className="text-xs text-slate-500">User note: {p.proofNote}</div>}
                  </div>
                </div>
                {canAct ? (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                    <input
                      type="text"
                      value={notes[p.id] ?? p.reviewNote ?? ''}
                      onChange={(e) => setNotes((prev) => ({ ...prev, [p.id]: e.target.value }))}
                      placeholder="Internal / user review note..."
                      className="flex-1 min-w-[200px] px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                    <button onClick={() => decide(p, 'needs_info')} className="px-3 py-1.5 border border-amber-300 bg-amber-50 text-amber-800 text-xs font-medium rounded-lg hover:bg-amber-100 cursor-pointer">
                      Request info
                    </button>
                    <button onClick={() => decide(p, 'rejected')} className="px-3 py-1.5 border border-red-200 text-red-700 text-xs font-semibold rounded-lg hover:bg-red-50 cursor-pointer">
                      Reject
                    </button>
                    <button
                      onClick={() => decide(p, 'approved')}
                      disabled={!p.amountMatches}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> Approve
                    </button>
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                    Reviewed {fmtDateTime(p.updatedAt)} {p.reviewNote ? `· Note: ${p.reviewNote}` : ''}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------
// 8. Storage Management (NO private file browser!)
// ------------------------------------------------------------------
export function AdminStorageSection({
  notify,
  confirm,
}: {
  notify: NotifyFn;
  confirm: ConfirmFn;
}) {
  const [data, setData] = useState<AdminStorageData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiJson<AdminStorageData>('/api/admin/storage');
      setData(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load storage metrics.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const cancelUpload = (uploadId: string) => {
    confirm({
      title: 'Cancel incomplete upload?',
      message: 'Removes temporary uploaded chunks from server storage.',
      confirmLabel: 'Cancel upload',
      danger: true,
      onConfirm: async () => {
        await apiJson(`/api/admin/storage/uploads/${encodeURIComponent(uploadId)}/cancel`, { method: 'POST' });
        notify('Upload session cancelled.', 'success');
        await load();
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Storage Management</h1>
          <p className="text-sm text-slate-600 mt-0.5">Aggregated capacity, category breakdown, and upload health without accessing private file contents.</p>
        </div>
        <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 bg-white rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Total used</div>
              <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-1">{formatBytes(data.totalStoredBytes)}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Total allocated quota</div>
              <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-1">{formatBytes(data.totalAllocatedBytes)}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Over-quota accounts</div>
              <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-1">{data.perUser.filter((u) => u.overQuota).length}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Active / failed uploads</div>
              <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-1">
                {data.uploads.filter((u) => u.status === 'active').length} / {data.uploads.filter((u) => u.status === 'failed').length}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-sm font-bold text-slate-900 mb-3">Category Breakdown</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {Object.entries(data.byCategory).length === 0 ? (
                <div className="text-xs text-slate-500 col-span-full">No stored bytes yet.</div>
              ) : Object.entries(data.byCategory).map(([cat, bytes]) => (
                <div key={cat} className="border border-slate-100 rounded-lg p-3 bg-slate-50">
                  <div className="text-[11px] uppercase text-slate-500">{cat}</div>
                  <div className="font-mono tabular-nums text-sm font-bold text-slate-900 mt-0.5">{formatBytes(bytes)}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-bold text-slate-900">Per-User Usage (Metadata Only)</div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-medium">User</th>
                  <th className="px-4 py-3 font-medium">Plan</th>
                  <th className="px-4 py-3 font-medium text-right">Files</th>
                  <th className="px-4 py-3 font-medium text-right">Used / Quota</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.perUser.map((u) => (
                  <tr key={u.uid}>
                    <td className="px-4 py-3 font-medium text-slate-900">{u.displayName}</td>
                    <td className="px-4 py-3 font-mono">{u.planId}</td>
                    <td className="px-4 py-3 text-right font-mono">{u.fileCount}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatBytes(u.usedBytes)} / {formatBytes(u.quotaBytes)}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 border rounded text-[11px] ${u.overQuota ? 'bg-red-50 border-red-200 text-red-700' : 'bg-emerald-50 border-emerald-200 text-emerald-700'}`}>
                        {u.overQuota ? 'Over quota' : 'Healthy'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-bold text-slate-900">Upload Sessions ({data.uploads.length})</div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-medium">Upload ID</th>
                  <th className="px-4 py-3 font-medium">MIME</th>
                  <th className="px-4 py-3 font-medium text-right">Progress</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.uploads.length === 0 ? (
                  <tr><td colSpan={5} className="p-6 text-center text-slate-500">No upload sessions recorded.</td></tr>
                ) : data.uploads.map((u) => (
                  <tr key={u.uploadId}>
                    <td className="px-4 py-2.5 font-mono text-slate-700">{u.uploadId}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-500">{u.mimeType}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatBytes(u.uploadedBytes)} / {formatBytes(u.expectedSize)}</td>
                    <td className="px-4 py-2.5"><span className={`px-2 py-0.5 border rounded text-[11px] capitalize ${statusTextClass(u.status)}`}>{u.status}</span></td>
                    <td className="px-4 py-2.5 text-right">
                      {(u.status === 'active' || u.status === 'failed') && (
                        <button onClick={() => cancelUpload(u.uploadId)} className="text-red-600 font-semibold hover:underline cursor-pointer">Cancel</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-600 flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
        File names, paths, previews, and binary streams are intentionally excluded from administrator storage oversight.
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// 9. File Sharing Oversight (metadata only)
// ------------------------------------------------------------------
export function AdminSharesSection({
  notify,
  confirm,
}: {
  notify: NotifyFn;
  confirm: ConfirmFn;
}) {
  const [shares, setShares] = useState<AdminShareItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiJson<{ shares: AdminShareItem[] }>('/api/admin/shares');
      setShares(res.shares || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load share metadata.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const revoke = (s: AdminShareItem) => {
    confirm({
      title: 'Revoke this share edge?',
      message: 'Immediately blocks recipient access to the shared resource. Original file remains private to its owner.',
      confirmLabel: 'Revoke share',
      danger: true,
      onConfirm: async () => {
        await apiJson(`/api/admin/shares/${encodeURIComponent(s.shareId)}/revoke`, { method: 'POST' });
        notify('Share revoked.', 'success');
        await load();
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">File Sharing Oversight</h1>
          <p className="text-sm text-slate-600 mt-0.5">Review share metadata and revoke abusive share links without viewing file contents.</p>
        </div>
        <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 bg-white rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">Share ID</th>
              <th className="px-4 py-3 font-medium">Owner</th>
              <th className="px-4 py-3 font-medium">Recipient</th>
              <th className="px-4 py-3 font-medium">Type / Role</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Created</th>
              <th className="px-4 py-3 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={7} className="p-8 text-center text-slate-500">Loading shares...</td></tr>
            ) : shares.length === 0 ? (
              <tr><td colSpan={7} className="p-8 text-center text-slate-500">No share records exist yet.</td></tr>
            ) : shares.map((s) => (
              <tr key={s.shareId}>
                <td className="px-4 py-3 font-mono text-slate-600">{s.shareId}</td>
                <td className="px-4 py-3 text-slate-900">{s.ownerName}</td>
                <td className="px-4 py-3 font-mono text-slate-600">{s.recipientMasked}</td>
                <td className="px-4 py-3 capitalize">{s.resourceType} · {s.permission}</td>
                <td className="px-4 py-3"><span className={`px-2 py-0.5 border rounded text-[11px] capitalize ${statusTextClass(s.status)}`}>{s.status}</span></td>
                <td className="px-4 py-3 font-mono text-slate-500">{fmtDateTime(s.createdAt)}</td>
                <td className="px-4 py-3 text-right">
                  {s.status !== 'revoked' ? (
                    <button onClick={() => revoke(s)} className="text-red-600 font-semibold hover:underline cursor-pointer">Revoke</button>
                  ) : (
                    <span className="text-slate-400">Revoked</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// 10. Support Tickets
// ------------------------------------------------------------------
export function AdminTicketsSection({ notify }: { notify: NotifyFn }) {
  const [tickets, setTickets] = useState<AdminTicketItem[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [drafts, setDrafts] = useState<Record<string, { reply: string; note: string; priority: string }>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiJson<{ tickets: AdminTicketItem[] }>('/api/admin/tickets');
      setTickets(res.tickets || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load support tickets.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const updateTicket = async (t: AdminTicketItem, status: AdminTicketItem['status']) => {
    const d = drafts[t.id];
    await apiJson(`/api/admin/tickets/${encodeURIComponent(t.id)}/update`, {
      method: 'POST',
      body: JSON.stringify({
        status,
        priority: d?.priority || t.priority || 'medium',
        adminReply: d?.reply ?? t.adminReply ?? '',
        internalNote: d?.note ?? t.internalNote ?? '',
      }),
    });
    notify(`Ticket updated to ${status}.`, 'success');
    await load();
  };

  const filtered = tickets.filter((t) => {
    if (statusFilter !== 'all' && t.status !== statusFilter) return false;
    if (priorityFilter !== 'all' && (t.priority || 'medium') !== priorityFilter) return false;
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Support Tickets</h1>
          <p className="text-sm text-slate-600 mt-0.5">Respond to customer requests, track internal notes, escalate, or resolve.</p>
        </div>
        <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 bg-white rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
          <option value="all">All statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In progress</option>
          <option value="escalated">Escalated</option>
          <option value="resolved">Resolved</option>
        </select>
        <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
          <option value="all">All priorities</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="urgent">Urgent</option>
        </select>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">Loading tickets...</div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">No tickets match these filters.</div>
      ) : (
        <div className="space-y-3">
          {filtered.map((t) => {
            const d = drafts[t.id] || { reply: t.adminReply || '', note: t.internalNote || '', priority: t.priority || 'medium' };
            return (
              <div key={t.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{t.subject}</span>
                      <span className={`px-2 py-0.5 border rounded text-[11px] uppercase ${statusTextClass(t.status)}`}>{t.status.replace('_', ' ')}</span>
                      <span className={`px-2 py-0.5 border rounded text-[11px] uppercase ${statusTextClass(d.priority)}`}>{d.priority}</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {t.fullName} ({t.email}{t.phone ? ` · ${t.phone}` : ''}) · {t.category} · {fmtDateTime(t.createdAt)}
                    </div>
                  </div>
                  <select
                    value={d.priority}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [t.id]: { ...d, priority: e.target.value } }))}
                    className="px-2 py-1 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <p className="text-xs text-slate-700 whitespace-pre-wrap bg-slate-50 border border-slate-100 rounded-lg p-3">{t.description}</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <textarea
                    rows={2}
                    value={d.reply}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [t.id]: { ...d, reply: e.target.value } }))}
                    placeholder="Reply to user (sent as notification)..."
                    className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                  <textarea
                    rows={2}
                    value={d.note}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [t.id]: { ...d, note: e.target.value } }))}
                    placeholder="Internal staff note (admin only)..."
                    className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-amber-50/40"
                  />
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <button onClick={() => updateTicket(t, 'in_progress')} className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer">In progress</button>
                  <button onClick={() => updateTicket(t, 'escalated')} className="px-3 py-1.5 text-xs border border-amber-300 text-amber-800 bg-amber-50 rounded-lg hover:bg-amber-100 cursor-pointer">Escalate</button>
                  <button onClick={() => updateTicket(t, 'resolved')} className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 cursor-pointer">Resolve</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
