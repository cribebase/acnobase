import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Unlock,
  X,
} from 'lucide-react';
import { apiJson } from '../../lib/api';
import { formatBytes } from '../../lib/types';
import {
  AdminDeviceApprovalItem,
  AdminIpListEntry,
  AdminIpRecord,
  AdminOverviewData,
  AdminRestrictionItem,
  AdminSectionId,
  AdminSessionItem,
  AdminUserDetail,
  AdminUserSummary,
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
// 1. Admin Overview
// ------------------------------------------------------------------
export function AdminOverviewSection({
  onNavigate,
  notify,
}: {
  onNavigate: (s: AdminSectionId) => void;
  notify: NotifyFn;
}) {
  const [days, setDays] = useState<'7' | '30' | '90' | 'all'>('30');
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiJson<AdminOverviewData>(`/api/admin/overview?days=${days}`);
      setData(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load overview metrics.';
      setError(msg);
      notify(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [days, notify]);

  useEffect(() => {
    load();
  }, [load]);

  const metrics = data
    ? [
        { label: 'Total users', value: data.totalUsers.toLocaleString(), sub: `${data.verifiedUsers} verified`, target: 'users' as AdminSectionId },
        { label: 'Active users', value: data.activeUsers.toLocaleString(), sub: `${data.suspendedUsers} suspended`, target: 'users' as AdminSectionId },
        { label: 'Restricted users', value: data.restrictedUsers.toLocaleString(), sub: 'Active rules', target: 'restrictions' as AdminSectionId },
        { label: 'New registrations', value: data.newRegistrations.toLocaleString(), sub: days === 'all' ? 'All time' : `Last ${days} days`, target: 'users' as AdminSectionId },
        { label: 'Storage used', value: formatBytes(data.totalStoredBytes), sub: `${data.totalFiles} files`, target: 'storage' as AdminSectionId },
        { label: 'Paid / Free users', value: `${data.paidUsers} / ${data.freeUsers}`, sub: `${data.activeSubscriptions} active paid`, target: 'subscriptions' as AdminSectionId },
        { label: 'Pending payments', value: data.pendingPayments.toLocaleString(), sub: `${data.approvedPayments} approved`, target: 'payments' as AdminSectionId, alert: data.pendingPayments > 0 },
        { label: 'Verified revenue', value: `${data.totalRevenueBDT.toLocaleString()} BDT`, sub: `${data.rejectedPayments} rejected`, target: 'payments' as AdminSectionId },
        { label: 'Pending approvals', value: data.pendingDeviceApprovals.toLocaleString(), sub: 'Owner-controlled', target: 'devices' as AdminSectionId },
        { label: 'Open tickets', value: data.openTickets.toLocaleString(), sub: 'Support queue', target: 'tickets' as AdminSectionId, alert: data.openTickets > 0 },
        { label: 'Active sessions', value: data.activeSessions.toLocaleString(), sub: `${data.blockedIps} blocked IPs`, target: 'devices' as AdminSectionId },
        { label: 'Security alerts', value: data.securityAlerts.toLocaleString(), sub: `${data.uploadFailures} failed uploads`, target: 'security' as AdminSectionId, alert: data.securityAlerts > 0 },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Control Center Overview</h1>
          <p className="text-sm text-slate-600 mt-0.5">Live operational telemetry from the ACNOBASE backend registry.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex border border-slate-200 rounded-lg overflow-hidden bg-white">
            {(['7', '30', '90', 'all'] as const).map((d) => (
              <button
                key={d}
                onClick={() => setDays(d)}
                className={`px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  days === d ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {d === 'all' ? 'All time' : `${d}d`}
              </button>
            ))}
          </div>
          <button
            onClick={load}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 bg-white rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">{error}</div>
      )}

      {loading && !data ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
          Loading metrics...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            {metrics.map((m) => (
              <button
                key={m.label}
                onClick={() => onNavigate(m.target)}
                className={`text-left bg-white border rounded-xl p-4 hover:border-blue-400 transition-colors cursor-pointer ${
                  m.alert ? 'border-amber-300' : 'border-slate-200'
                }`}
              >
                <div className="text-xs font-medium text-slate-500">{m.label}</div>
                <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-1">{m.value}</div>
                <div className={`text-[11px] mt-1 ${m.alert ? 'text-amber-700 font-semibold' : 'text-slate-400'}`}>
                  {m.sub}
                </div>
              </button>
            ))}
          </div>

          {data && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-sm font-semibold text-slate-900">Platform Safeguard Status</div>
                <div className="text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                  <span>Maintenance: <strong>{data.settings.maintenanceMode ? 'ON' : 'OFF'}</strong></span>
                  <span>Registration: <strong>{data.settings.registrationEnabled ? 'OPEN' : 'PAUSED'}</strong></span>
                  <span>Uploads: <strong>{data.settings.uploadsEnabled ? 'OPEN' : 'PAUSED'}</strong></span>
                  <span>One-account/IP: <strong>{data.settings.ipStrictOneAccountPerIp ? 'ENFORCED' : 'OFF'}</strong></span>
                </div>
              </div>
              <button
                onClick={() => onNavigate('settings')}
                className="px-3.5 py-2 text-xs font-semibold border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-800 cursor-pointer"
              >
                Manage controls
              </button>
            </div>
          )}

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-600 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <span>
              Privacy guarantee enforced server-side: Administrators oversee operational metadata, quotas, payments, and security rules only. Private user file contents cannot be browsed or previewed from this console.
            </span>
          </div>
        </>
      )}
    </div>
  );
}

// ------------------------------------------------------------------
// 2. Users Management
// ------------------------------------------------------------------
export function AdminUsersSection({
  notify,
  confirm,
}: {
  notify: NotifyFn;
  confirm: ConfirmFn;
}) {
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [planFilter, setPlanFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [notifyTarget, setNotifyTarget] = useState<AdminUserSummary | null>(null);
  const [msgTitle, setMsgTitle] = useState('');
  const [msgBody, setMsgBody] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ q, status: statusFilter, plan: planFilter });
      const res = await apiJson<{ users: AdminUserSummary[] }>(`/api/admin/users?${params.toString()}`);
      setUsers(res.users || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load users.', 'error');
    } finally {
      setLoading(false);
    }
  }, [q, statusFilter, planFilter, notify]);

  useEffect(() => {
    load();
  }, [load]);

  const openDetail = async (uid: string) => {
    setDetailLoading(true);
    try {
      const res = await apiJson<AdminUserDetail>(`/api/admin/users/${encodeURIComponent(uid)}`);
      setDetail(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load user details.', 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  const toggleStatus = (u: AdminUserSummary) => {
    const next = u.accountStatus === 'active' ? 'suspended' : 'active';
    confirm({
      title: next === 'suspended' ? `Suspend ${u.displayName}?` : `Reactivate ${u.displayName}?`,
      message:
        next === 'suspended'
          ? 'This immediately blocks sign-in and revokes all active sessions for this user. Their files remain untouched.'
          : 'This restores sign-in access for this user account.',
      confirmLabel: next === 'suspended' ? 'Suspend account' : 'Reactivate account',
      danger: next === 'suspended',
      onConfirm: async () => {
        await apiJson(`/api/admin/users/${encodeURIComponent(u.uid)}/status`, {
          method: 'POST',
          body: JSON.stringify({ status: next, reason: `Admin ${next} action` }),
        });
        notify(`Account ${next}.`, 'success');
        await load();
      },
    });
  };

  const revokeSessions = (u: AdminUserSummary) => {
    confirm({
      title: `Force logout ${u.displayName}?`,
      message: 'All active browser and device sessions for this account will be terminated immediately.',
      confirmLabel: 'Revoke sessions',
      danger: true,
      onConfirm: async () => {
        const res = await apiJson<{ revokedCount: number }>(`/api/admin/users/${encodeURIComponent(u.uid)}/revoke-sessions`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
        notify(`Revoked ${res.revokedCount} active session(s).`, 'success');
        await load();
      },
    });
  };

  const runBulk = (action: 'suspend' | 'reactivate' | 'disable_uploads' | 'restore_uploads' | 'force_logout') => {
    if (selected.length === 0) return;
    confirm({
      title: `Apply "${action.replace(/_/g, ' ')}" to ${selected.length} user(s)?`,
      message: 'Admin accounts are automatically protected and skipped. This action is recorded in the audit log.',
      confirmLabel: 'Apply bulk action',
      danger: action === 'suspend' || action === 'disable_uploads' || action === 'force_logout',
      onConfirm: async () => {
        const res = await apiJson<{ affected: number }>('/api/admin/users/bulk-action', {
          method: 'POST',
          body: JSON.stringify({ uids: selected, action, reason: `Bulk ${action} from Admin Console` }),
        });
        notify(`Applied to ${res.affected} account(s).`, 'success');
        setSelected([]);
        await load();
      },
    });
  };

  const sendDirectNotification = async () => {
    if (!notifyTarget || !msgTitle.trim() || !msgBody.trim()) return;
    try {
      await apiJson(`/api/admin/users/${encodeURIComponent(notifyTarget.uid)}/notify`, {
        method: 'POST',
        body: JSON.stringify({ title: msgTitle.trim(), message: msgBody.trim(), type: 'announcement' }),
      });
      notify(`Notification sent to ${notifyTarget.displayName}.`, 'success');
      setNotifyTarget(null);
      setMsgTitle('');
      setMsgBody('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to send notification.', 'error');
    }
  };

  const toggleSelect = (uid: string) => {
    setSelected((prev) => (prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Users</h1>
          <p className="text-sm text-slate-600 mt-0.5">Search accounts, manage status, revoke sessions, and run bulk safeguards.</p>
        </div>
        <button
          onClick={load}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 bg-white rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, UID, masked email or phone..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="restricted">Restricted</option>
        </select>
        <select value={planFilter} onChange={(e) => setPlanFilter(e.target.value)} className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
          <option value="all">All plans</option>
          <option value="free">Free (5 GB)</option>
          <option value="basic_20">Basic (20 GB)</option>
          <option value="pro_30">Pro (30 GB)</option>
        </select>
      </div>

      {selected.length > 0 && (
        <div className="bg-slate-900 text-white rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-mono">{selected.length} selected</span>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => runBulk('suspend')} className="px-2.5 py-1.5 bg-red-600 hover:bg-red-700 rounded-md cursor-pointer">Suspend</button>
            <button onClick={() => runBulk('reactivate')} className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 rounded-md cursor-pointer">Reactivate</button>
            <button onClick={() => runBulk('disable_uploads')} className="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-700 rounded-md cursor-pointer">Pause uploads</button>
            <button onClick={() => runBulk('restore_uploads')} className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 rounded-md cursor-pointer">Restore uploads</button>
            <button onClick={() => runBulk('force_logout')} className="px-2.5 py-1.5 bg-slate-700 hover:bg-slate-600 rounded-md cursor-pointer">Force logout</button>
            <button onClick={() => setSelected([])} className="px-2 py-1.5 text-slate-300 hover:text-white cursor-pointer">Clear</button>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="w-10 px-4 py-3" />
              <th className="px-4 py-3 font-medium">User</th>
              <th className="px-4 py-3 font-medium">Plan</th>
              <th className="px-4 py-3 font-medium text-right">Storage</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Risk</th>
              <th className="px-4 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin inline mr-2 text-blue-600" />
                  Loading accounts...
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-slate-500">No user accounts match the current filters.</td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.uid} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      disabled={u.isAdmin}
                      checked={selected.includes(u.uid)}
                      onChange={() => toggleSelect(u.uid)}
                      className="accent-blue-600"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">
                      {u.displayName}{' '}
                      {u.isAdmin && <span className="ml-1 px-1.5 py-0.5 text-[10px] border border-blue-200 bg-blue-50 text-blue-700 rounded">ADMIN</span>}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">{u.email || u.phoneMasked || u.uid}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-700">{u.planId}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                    {formatBytes(u.usedBytes)} / {formatBytes(u.quotaBytes)}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-block px-2 py-0.5 border rounded text-[11px] font-medium capitalize ${statusTextClass(u.accountStatus)}`}>
                      {u.accountStatus}
                    </span>
                    {u.restrictions.length > 0 && (
                      <div className="text-[10px] text-amber-700 mt-0.5">{u.restrictions.length} rule(s)</div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-block px-2 py-0.5 border rounded text-[11px] font-medium uppercase ${statusTextClass(u.riskLevel)}`}>
                      {u.riskLevel}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button onClick={() => openDetail(u.uid)} className="p-1.5 text-slate-500 hover:text-blue-600 cursor-pointer" title="View details">
                        <Eye className="w-4 h-4" />
                      </button>
                      <button onClick={() => { setNotifyTarget(u); setMsgTitle(''); setMsgBody(''); }} className="p-1.5 text-slate-500 hover:text-blue-600 cursor-pointer" title="Send notification">
                        <Send className="w-4 h-4" />
                      </button>
                      {!u.isAdmin && (
                        <>
                          <button onClick={() => revokeSessions(u)} className="p-1.5 text-slate-500 hover:text-amber-700 cursor-pointer" title="Force logout">
                            <LogOut className="w-4 h-4" />
                          </button>
                          <button onClick={() => toggleStatus(u)} className="p-1.5 text-slate-500 hover:text-red-600 cursor-pointer" title={u.accountStatus === 'active' ? 'Suspend' : 'Reactivate'}>
                            {u.accountStatus === 'active' ? <ShieldOff className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* User Detail Modal */}
      {(detail || detailLoading) && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[85vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {detail ? detail.account.displayName : 'Loading user...'}
              </h2>
              <button onClick={() => setDetail(null)} className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {detailLoading ? (
              <div className="py-10 text-center text-sm text-slate-500"><Loader2 className="w-5 h-5 animate-spin inline mr-2 text-blue-600" />Loading...</div>
            ) : detail && (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                  <div><div className="text-slate-500">UID</div><div className="font-mono break-all text-slate-900">{detail.account.uid}</div></div>
                  <div><div className="text-slate-500">Contact</div><div className="font-mono text-slate-900">{detail.account.email || detail.account.phoneMasked || '—'}</div></div>
                  <div><div className="text-slate-500">Auth mode</div><div className="uppercase text-slate-900">{detail.account.authMode}</div></div>
                  <div><div className="text-slate-500">Plan</div><div className="font-mono text-slate-900">{detail.account.planId} ({detail.account.subscriptionStatus})</div></div>
                  <div><div className="text-slate-500">Storage</div><div className="font-mono tabular-nums text-slate-900">{formatBytes(detail.account.usedBytes)} / {formatBytes(detail.account.quotaBytes)}</div></div>
                  <div><div className="text-slate-500">Files</div><div className="font-mono text-slate-900">{detail.account.fileCount} (metadata only)</div></div>
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900 mb-2">Restrictions ({detail.restrictions.length})</h3>
                  {detail.restrictions.length === 0 ? <p className="text-slate-500">No restrictions on record.</p> : (
                    <div className="space-y-1.5">{detail.restrictions.slice(0, 6).map((r) => (
                      <div key={r.id} className="border border-slate-200 rounded-lg p-2.5 flex justify-between gap-2">
                        <span><strong>{r.type}</strong> — {r.reason}</span>
                        <span className="font-mono text-slate-500">{r.active ? 'ACTIVE' : 'RELEASED'}</span>
                      </div>
                    ))}</div>
                  )}
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900 mb-2">Recent Payments ({detail.payments.length})</h3>
                  {detail.payments.length === 0 ? <p className="text-slate-500">No payment applications submitted.</p> : (
                    <div className="space-y-1.5">{detail.payments.slice(0, 5).map((p) => (
                      <div key={p.id} className="border border-slate-200 rounded-lg p-2.5 flex justify-between gap-2">
                        <span className="font-mono">{p.transactionId} · {p.method} · {p.amountBDT} BDT</span>
                        <span className="uppercase font-semibold text-slate-700">{p.status}</span>
                      </div>
                    ))}</div>
                  )}
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900 mb-2">Recent Logins ({detail.loginHistory.length})</h3>
                  {detail.loginHistory.length === 0 ? <p className="text-slate-500">No login events recorded.</p> : (
                    <div className="space-y-1">{detail.loginHistory.slice(0, 6).map((l) => (
                      <div key={l.id} className="border-b border-slate-100 py-1.5 flex justify-between gap-2">
                        <span>{l.status.toUpperCase()} {l.deviceName ? `· ${l.deviceName}` : ''} {l.reason ? `(${l.reason})` : ''}</span>
                        <span className="font-mono text-slate-400">{fmtDateTime(l.createdAt)}</span>
                      </div>
                    ))}</div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Direct User Notification Modal */}
      {notifyTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">Notify {notifyTarget.displayName}</h2>
            <input
              type="text"
              value={msgTitle}
              onChange={(e) => setMsgTitle(e.target.value)}
              placeholder="Notification title"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
            <textarea
              rows={3}
              value={msgBody}
              onChange={(e) => setMsgBody(e.target.value)}
              placeholder="Message body..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setNotifyTarget(null)} className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer">Cancel</button>
              <button onClick={sendDirectNotification} disabled={!msgTitle.trim() || !msgBody.trim()} className="px-4 py-2 text-xs font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-slate-300 cursor-pointer">Send notification</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------
// 3. User Restrictions
// ------------------------------------------------------------------
export function AdminRestrictionsSection({
  notify,
  confirm,
}: {
  notify: NotifyFn;
  confirm: ConfirmFn;
}) {
  const [restrictions, setRestrictions] = useState<AdminRestrictionItem[]>([]);
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [targetUid, setTargetUid] = useState('');
  const [type, setType] = useState<AdminRestrictionItem['type']>('upload_restricted');
  const [expiresHours, setExpiresHours] = useState('24');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [rRes, uRes] = await Promise.all([
        apiJson<{ restrictions: AdminRestrictionItem[] }>('/api/admin/restrictions'),
        apiJson<{ users: AdminUserSummary[] }>('/api/admin/users'),
      ]);
      setRestrictions(rRes.restrictions || []);
      setUsers((uRes.users || []).filter((u) => !u.isAdmin));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load restrictions.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const applyRestriction = async () => {
    if (!targetUid || !reason.trim()) {
      notify('Select a user and provide a clear reason.', 'error');
      return;
    }
    confirm({
      title: `Apply ${type.replace(/_/g, ' ')}?`,
      message: 'This rule is enforced server-side immediately and notifies the affected user.',
      confirmLabel: 'Apply restriction',
      danger: true,
      onConfirm: async () => {
        setSubmitting(true);
        try {
          await apiJson('/api/admin/restrictions', {
            method: 'POST',
            body: JSON.stringify({
              uid: targetUid,
              type,
              reason: reason.trim(),
              expiresHours: Number(expiresHours) > 0 ? Number(expiresHours) : 0,
            }),
          });
          setReason('');
          notify('Restriction applied and logged.', 'success');
          await load();
        } finally {
          setSubmitting(false);
        }
      },
    });
  };

  const releaseRestriction = (r: AdminRestrictionItem) => {
    confirm({
      title: 'Release this restriction?',
      message: `Remove "${r.type.replace(/_/g, ' ')}" from ${r.displayName || r.uid}.`,
      confirmLabel: 'Release',
      onConfirm: async () => {
        await apiJson(`/api/admin/restrictions/${encodeURIComponent(r.id)}/release`, {
          method: 'POST',
          body: JSON.stringify({ note: 'Released via Admin Control Center' }),
        });
        notify('Restriction released.', 'success');
        await load();
      },
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">User Restrictions</h1>
        <p className="text-sm text-slate-600 mt-0.5">Apply or release time-bound or permanent server-enforced restrictions.</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-bold text-slate-900">Apply Restriction</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <select value={targetUid} onChange={(e) => setTargetUid(e.target.value)} className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
            <option value="">Select user account...</option>
            {users.map((u) => (
              <option key={u.uid} value={u.uid}>{u.displayName} ({u.email || u.phoneMasked || u.uid})</option>
            ))}
          </select>
          <select value={type} onChange={(e) => setType(e.target.value as AdminRestrictionItem['type'])} className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
            <option value="upload_restricted">Block uploads</option>
            <option value="sharing_restricted">Block sharing</option>
            <option value="login_restricted">Block sign-in</option>
            <option value="new_session_restricted">Block new sessions</option>
            <option value="suspended">Suspend account</option>
          </select>
          <input
            type="number"
            min={0}
            value={expiresHours}
            onChange={(e) => setExpiresHours(e.target.value)}
            placeholder="Hours (0 = permanent)"
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
          />
          <button
            onClick={applyRestriction}
            disabled={submitting || !targetUid || !reason.trim()}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-slate-300 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            Apply rule
          </button>
        </div>
        <input
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Mandatory reason (visible in audit log and user alert)..."
          className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">User</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 font-medium">Reason</th>
              <th className="px-4 py-3 font-medium">Expires</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={6} className="p-8 text-center text-slate-500">Loading restrictions...</td></tr>
            ) : restrictions.length === 0 ? (
              <tr><td colSpan={6} className="p-8 text-center text-slate-500">No restrictions recorded.</td></tr>
            ) : (
              restrictions.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{r.displayName || r.uid}</td>
                  <td className="px-4 py-3 font-mono text-slate-700">{r.type}</td>
                  <td className="px-4 py-3 text-slate-600 max-w-xs">{r.reason}</td>
                  <td className="px-4 py-3 font-mono text-slate-500">{r.expiresAt ? fmtDateTime(r.expiresAt) : 'Permanent'}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-block px-2 py-0.5 border rounded text-[11px] font-medium ${r.active ? 'bg-red-50 border-red-200 text-red-700' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>
                      {r.active ? 'Active' : 'Released'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {r.active ? (
                      <button onClick={() => releaseRestriction(r)} className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline cursor-pointer">
                        <Unlock className="w-3.5 h-3.5" /> Release
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400">{fmtDateTime(r.releasedAt)}</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// 4. IP Management
// ------------------------------------------------------------------
export function AdminIpsSection({
  notify,
  confirm,
}: {
  notify: NotifyFn;
  confirm: ConfirmFn;
}) {
  const [ipRecords, setIpRecords] = useState<AdminIpRecord[]>([]);
  const [allowlist, setAllowlist] = useState<AdminIpListEntry[]>([]);
  const [blocklist, setBlocklist] = useState<AdminIpListEntry[]>([]);
  const [strictPolicy, setStrictPolicy] = useState(true);
  const [loading, setLoading] = useState(true);
  const [allowInput, setAllowInput] = useState('');
  const [allowReason, setAllowReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiJson<{
        ipRecords: AdminIpRecord[];
        allowlist: AdminIpListEntry[];
        blocklist: AdminIpListEntry[];
        ipStrictOneAccountPerIp: boolean;
      }>('/api/admin/ips');
      setIpRecords(res.ipRecords || []);
      setAllowlist(res.allowlist || []);
      setBlocklist(res.blocklist || []);
      setStrictPolicy(Boolean(res.ipStrictOneAccountPerIp));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load IP records.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const togglePolicy = () => {
    const next = !strictPolicy;
    confirm({
      title: next ? 'Enable one-account-per-IP restriction?' : 'Disable one-account-per-IP restriction?',
      message: 'Applies only to regular user registrations. Administrators and allowlisted IPs are exempt.',
      confirmLabel: next ? 'Enable policy' : 'Disable policy',
      onConfirm: async () => {
        await apiJson('/api/admin/ip-policy', { method: 'POST', body: JSON.stringify({ ipStrictOneAccountPerIp: next }) });
        setStrictPolicy(next);
        notify(`IP policy ${next ? 'enabled' : 'disabled'}.`, 'success');
      },
    });
  };

  const blockIp = (rec: AdminIpRecord) => {
    confirm({
      title: `Temporarily block ${rec.ipMasked}?`,
      message: 'Blocks sign-in and new account registration from this network for 24 hours.',
      confirmLabel: 'Block 24h',
      danger: true,
      onConfirm: async () => {
        await apiJson('/api/admin/ips/block', {
          method: 'POST',
          body: JSON.stringify({ ipHash: rec.ipHash, ipMasked: rec.ipMasked, reason: 'Blocked via Admin IP Management', expiresHours: 24 }),
        });
        notify('IP blocked for 24 hours.', 'success');
        await load();
      },
    });
  };

  const unblockIp = async (id: string) => {
    await apiJson('/api/admin/ips/unblock', { method: 'POST', body: JSON.stringify({ id }) });
    notify('IP unblocked.', 'success');
    await load();
  };

  const toggleFlag = async (rec: AdminIpRecord) => {
    await apiJson('/api/admin/ips/flag', {
      method: 'POST',
      body: JSON.stringify({ ipHash: rec.ipHash, flagged: !rec.flagged, reason: !rec.flagged ? 'Flagged for review' : '' }),
    });
    notify(rec.flagged ? 'Flag cleared.' : 'IP flagged.', 'info');
    await load();
  };

  const addAllow = async () => {
    if (!allowInput.trim()) return;
    await apiJson('/api/admin/ips/allow', {
      method: 'POST',
      body: JSON.stringify({ ipHash: allowInput.trim(), reason: allowReason.trim() || 'Trusted network' }),
    });
    setAllowInput('');
    setAllowReason('');
    notify('Added to allowlist.', 'success');
    await load();
  };

  const removeAllow = async (id: string) => {
    await apiJson(`/api/admin/ips/allow/${encodeURIComponent(id)}`, { method: 'DELETE' });
    notify('Removed from allowlist.', 'info');
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">IP Management</h1>
          <p className="text-sm text-slate-600 mt-0.5">Masked IP activity, multi-account risk controls, blocklist, and allowlist.</p>
        </div>
        <button onClick={togglePolicy} className={`px-3.5 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${strictPolicy ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-700 border-slate-200'}`}>
          One-account/IP: {strictPolicy ? 'ENFORCED' : 'OFF'}
        </button>
      </div>

      {/* Add Allowlist */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap gap-3">
        <input
          type="text"
          value={allowInput}
          onChange={(e) => setAllowInput(e.target.value)}
          placeholder="IP address or SHA-256 hash to allowlist..."
          className="flex-1 min-w-[200px] px-3 py-2 text-xs border border-slate-200 rounded-lg"
        />
        <input
          type="text"
          value={allowReason}
          onChange={(e) => setAllowReason(e.target.value)}
          placeholder="Reason (e.g., Office network)"
          className="flex-1 min-w-[180px] px-3 py-2 text-xs border border-slate-200 rounded-lg"
        />
        <button onClick={addAllow} disabled={!allowInput.trim()} className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 disabled:bg-slate-300 cursor-pointer">
          Add to allowlist
        </button>
      </div>

      {/* Observed IPs */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-bold text-slate-900">Observed Network Activity (Masked)</div>
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">Masked IP</th>
              <th className="px-4 py-3 font-medium">Accounts</th>
              <th className="px-4 py-3 font-medium">Failed logins</th>
              <th className="px-4 py-3 font-medium">Risk</th>
              <th className="px-4 py-3 font-medium">Last seen</th>
              <th className="px-4 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={6} className="p-8 text-center text-slate-500">Loading IP records...</td></tr>
            ) : ipRecords.length === 0 ? (
              <tr><td colSpan={6} className="p-8 text-center text-slate-500">No network records captured yet.</td></tr>
            ) : (
              ipRecords.map((rec) => (
                <tr key={rec.ipHash}>
                  <td className="px-4 py-3 font-mono text-slate-900">{rec.ipMasked}</td>
                  <td className="px-4 py-3 font-mono">{rec.associatedUids.length}</td>
                  <td className="px-4 py-3 font-mono">{rec.failedAttempts}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-block px-2 py-0.5 border rounded text-[11px] uppercase ${statusTextClass(rec.riskLevel)}`}>{rec.riskLevel}</span>
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-500">{fmtDateTime(rec.lastSeenAt)}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                    <button onClick={() => toggleFlag(rec)} className="text-amber-700 hover:underline cursor-pointer">{rec.flagged ? 'Clear flag' : 'Flag'}</button>
                    <button onClick={() => blockIp(rec)} className="text-red-600 font-semibold hover:underline cursor-pointer">Block 24h</button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Blocklist & Allowlist side-by-side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="text-sm font-bold text-slate-900">Active & Recent Blocklist ({blocklist.length})</div>
          {blocklist.length === 0 ? <p className="text-xs text-slate-500">No blocked entries.</p> : (
            <div className="divide-y divide-slate-100 text-xs">
              {blocklist.map((b) => (
                <div key={b.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-mono font-semibold text-slate-900">{b.ipMasked}</div>
                    <div className="text-slate-500">{b.reason} · Expires {fmtDateTime(b.expiresAt)}</div>
                  </div>
                  {b.active ? (
                    <button onClick={() => unblockIp(b.id)} className="text-blue-600 font-semibold hover:underline cursor-pointer">Unblock</button>
                  ) : (
                    <span className="text-slate-400">Inactive</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="text-sm font-bold text-slate-900">Trusted Allowlist ({allowlist.length})</div>
          {allowlist.length === 0 ? <p className="text-xs text-slate-500">No allowlisted entries.</p> : (
            <div className="divide-y divide-slate-100 text-xs">
              {allowlist.map((a) => (
                <div key={a.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-mono font-semibold text-slate-900">{a.ipMasked}</div>
                    <div className="text-slate-500">{a.reason}</div>
                  </div>
                  <button onClick={() => removeAllow(a.id)} className="text-red-600 hover:underline cursor-pointer">Remove</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// 5. Device & Session Management (Owner approval preserved!)
// ------------------------------------------------------------------
export function AdminDevicesSection({
  notify,
  confirm,
}: {
  notify: NotifyFn;
  confirm: ConfirmFn;
}) {
  const [approvals, setApprovals] = useState<AdminDeviceApprovalItem[]>([]);
  const [sessions, setSessions] = useState<AdminSessionItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiJson<{ pendingApprovals: AdminDeviceApprovalItem[]; sessions: AdminSessionItem[] }>('/api/admin/devices');
      setApprovals(res.pendingApprovals || []);
      setSessions(res.sessions || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load device sessions.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const revokeSession = (s: AdminSessionItem) => {
    confirm({
      title: `Revoke session for ${s.displayName}?`,
      message: 'This immediately logs out the device session.',
      confirmLabel: 'Revoke session',
      danger: true,
      onConfirm: async () => {
        await apiJson(`/api/admin/sessions/${encodeURIComponent(s.sessionId)}/revoke`, { method: 'POST' });
        notify('Session revoked.', 'success');
        await load();
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Device Management</h1>
          <p className="text-sm text-slate-600 mt-0.5">Monitor active sessions and pending device approvals. Only account owners can approve new-device logins.</p>
        </div>
        <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 bg-white rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <div className="p-3.5 rounded-lg border border-blue-200 bg-blue-50 text-xs text-blue-900 flex items-center gap-2">
        <ShieldAlert className="w-4 h-4 shrink-0" />
        Admins can review pending login requests as metadata and revoke suspicious sessions, but cannot bypass owner approval.
      </div>

      {/* Pending Owner Approvals */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-bold text-slate-900">Pending Owner Approvals ({approvals.length})</div>
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">User</th>
              <th className="px-4 py-3 font-medium">Device</th>
              <th className="px-4 py-3 font-medium">IP hash</th>
              <th className="px-4 py-3 font-medium">Risk reason</th>
              <th className="px-4 py-3 font-medium">Requested</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {approvals.length === 0 ? (
              <tr><td colSpan={5} className="p-6 text-center text-slate-500">No pending new-device approval requests.</td></tr>
            ) : (
              approvals.map((a) => (
                <tr key={a.approvalId}>
                  <td className="px-4 py-3 font-medium text-slate-900">{a.displayName}</td>
                  <td className="px-4 py-3 text-slate-700">{a.deviceName}</td>
                  <td className="px-4 py-3 font-mono text-slate-500">{a.ipHashShort}…</td>
                  <td className="px-4 py-3 text-amber-800">{a.riskReason || 'New device'}</td>
                  <td className="px-4 py-3 font-mono text-slate-500">{fmtDateTime(a.requestedAt)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Active & Revoked Sessions */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-bold text-slate-900">Sessions ({sessions.length})</div>
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">User</th>
              <th className="px-4 py-3 font-medium">Device / Mode</th>
              <th className="px-4 py-3 font-medium">IP hash</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Created</th>
              <th className="px-4 py-3 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sessions.length === 0 ? (
              <tr><td colSpan={6} className="p-6 text-center text-slate-500">No session records found.</td></tr>
            ) : (
              sessions.map((s) => (
                <tr key={s.sessionId}>
                  <td className="px-4 py-3 font-medium text-slate-900">{s.displayName}</td>
                  <td className="px-4 py-3 font-mono text-slate-600">{s.deviceId} · {s.authMode}</td>
                  <td className="px-4 py-3 font-mono text-slate-500">{s.ipHashShort}…</td>
                  <td className="px-4 py-3">
                    <span className={`inline-block px-2 py-0.5 border rounded text-[11px] capitalize ${statusTextClass(s.status)}`}>{s.status}</span>
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-500">{fmtDateTime(s.createdAt)}</td>
                  <td className="px-4 py-3 text-right">
                    {s.status === 'active' ? (
                      <button onClick={() => revokeSession(s)} className="text-red-600 font-semibold hover:underline cursor-pointer">
                        Revoke
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400">{s.revokedReason || 'Ended'}</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export { AlertTriangle };
