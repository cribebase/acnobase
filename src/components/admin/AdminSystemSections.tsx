import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Download,
  Loader2,
  Megaphone,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { apiJson } from '../../lib/api';
import { formatBytes } from '../../lib/types';
import {
  AdminAnnouncementItem,
  AdminAuditLogItem,
  AdminHealthData,
  AdminSecurityData,
  AdminSettingsData,
  AdminUserSummary,
  ConfirmState,
  csvCell,
  fmtDateTime,
  fmtUptime,
  statusTextClass,
} from './adminTypes';

interface NotifyFn {
  (text: string, type?: 'success' | 'error' | 'info'): void;
}

interface ConfirmFn {
  (state: ConfirmState): void;
}

// ------------------------------------------------------------------
// 11. Notifications Broadcast
// ------------------------------------------------------------------
export function AdminNotificationsSection({
  notify,
  confirm,
}: {
  notify: NotifyFn;
  confirm: ConfirmFn;
}) {
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [scope, setScope] = useState<'all' | 'target'>('all');
  const [targetUid, setTargetUid] = useState('');
  const [type, setType] = useState<'announcement' | 'security' | 'storage' | 'payment' | 'support'>('announcement');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    apiJson<{ users: AdminUserSummary[] }>('/api/admin/users')
      .then((res) => setUsers(res.users || []))
      .catch(() => {});
  }, []);

  const submitBroadcast = () => {
    if (!title.trim() || !message.trim()) return;
    if (scope === 'target' && !targetUid) {
      notify('Select a recipient user first.', 'error');
      return;
    }
    setPreviewOpen(false);
    confirm({
      title: scope === 'all' ? `Broadcast to all ${users.length} users?` : 'Send targeted notification?',
      message: `"${title.trim()}" will be delivered immediately to the recipient notification inbox.`,
      confirmLabel: 'Send now',
      onConfirm: async () => {
        const res = await apiJson<{ sentCount: number }>('/api/admin/notifications/broadcast', {
          method: 'POST',
          body: JSON.stringify({
            title: title.trim(),
            message: message.trim(),
            type,
            targetUids: scope === 'target' ? [targetUid] : [],
          }),
        });
        setTitle('');
        setMessage('');
        notify(`Delivered notification to ${res.sentCount} user(s).`, 'success');
      },
    });
  };

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Notifications</h1>
        <p className="text-sm text-slate-600 mt-0.5">Send targeted alerts or global broadcasts with preview before delivery.</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Audience</label>
            <select value={scope} onChange={(e) => setScope(e.target.value as 'all' | 'target')} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
              <option value="all">All registered users ({users.length})</option>
              <option value="target">Specific user</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Category</label>
            <select value={type} onChange={(e) => setType(e.target.value as typeof type)} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
              <option value="announcement">Announcement</option>
              <option value="security">Security</option>
              <option value="storage">Storage</option>
              <option value="payment">Payment</option>
              <option value="support">Support</option>
            </select>
          </div>
        </div>
        {scope === 'target' && (
          <select value={targetUid} onChange={(e) => setTargetUid(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
            <option value="">Choose recipient...</option>
            {users.map((u) => <option key={u.uid} value={u.uid}>{u.displayName} ({u.email || u.phoneMasked || u.uid})</option>)}
          </select>
        )}
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Notification headline..." className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg" />
        <textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Notification message..." className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg" />
        <div className="flex justify-end gap-2">
          <button
            onClick={() => setPreviewOpen(true)}
            disabled={!title.trim() || !message.trim() || (scope === 'target' && !targetUid)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-lg hover:bg-blue-700 disabled:bg-slate-300 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" /> Preview & send
          </button>
        </div>
      </div>

      {previewOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">Notification Preview</h2>
            <div className="border border-slate-200 bg-slate-50 rounded-lg p-4 space-y-1">
              <div className="text-[11px] font-mono uppercase text-blue-700">{type} · {scope === 'all' ? 'Global broadcast' : 'Targeted user'}</div>
              <div className="text-sm font-bold text-slate-900">{title}</div>
              <div className="text-xs text-slate-600 whitespace-pre-wrap">{message}</div>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setPreviewOpen(false)} className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer">Edit</button>
              <button onClick={submitBroadcast} className="px-4 py-2 text-xs font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 cursor-pointer">Continue to confirm</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------
// 12. Announcements
// ------------------------------------------------------------------
export function AdminAnnouncementsSection({
  notify,
  confirm,
  onChanged,
}: {
  notify: NotifyFn;
  confirm: ConfirmFn;
  onChanged: () => Promise<void>;
}) {
  const [items, setItems] = useState<AdminAnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [severity, setSeverity] = useState<'info' | 'warning' | 'emergency'>('info');
  const [active, setActive] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiJson<{ announcements: AdminAnnouncementItem[] }>('/api/admin/announcements');
      setItems(res.announcements || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load announcements.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    if (!title.trim() || !message.trim()) return;
    try {
      if (editingId) {
        await apiJson(`/api/admin/announcements/${encodeURIComponent(editingId)}`, {
          method: 'PATCH',
          body: JSON.stringify({ title: title.trim(), message: message.trim(), severity, active }),
        });
        notify('Announcement updated.', 'success');
      } else {
        await apiJson('/api/admin/announcements', {
          method: 'POST',
          body: JSON.stringify({ title: title.trim(), message: message.trim(), severity, active }),
        });
        notify('Announcement published.', 'success');
      }
      setEditingId(null);
      setTitle('');
      setMessage('');
      setSeverity('info');
      setActive(true);
      await load();
      await onChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Save failed.', 'error');
    }
  };

  const toggleActive = async (a: AdminAnnouncementItem) => {
    await apiJson(`/api/admin/announcements/${encodeURIComponent(a.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ active: !a.active }),
    });
    notify(a.active ? 'Announcement unpublished.' : 'Announcement published.', 'info');
    await load();
    await onChanged();
  };

  const remove = (a: AdminAnnouncementItem) => {
    confirm({
      title: `Delete "${a.title}"?`,
      message: 'This removes the announcement banner permanently.',
      confirmLabel: 'Delete',
      danger: true,
      onConfirm: async () => {
        await apiJson(`/api/admin/announcements/${encodeURIComponent(a.id)}`, { method: 'DELETE' });
        notify('Announcement deleted.', 'success');
        await load();
        await onChanged();
      },
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Announcements</h1>
        <p className="text-sm text-slate-600 mt-0.5">Publish maintenance banners, feature notices, and emergency alerts.</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Megaphone className="w-4 h-4 text-blue-600" /> {editingId ? 'Edit announcement' : 'Create announcement'}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="md:col-span-2 px-3 py-2 text-xs border border-slate-200 rounded-lg" />
          <select value={severity} onChange={(e) => setSeverity(e.target.value as typeof severity)} className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
            <option value="info">Info</option>
            <option value="warning">Warning</option>
            <option value="emergency">Emergency</option>
          </select>
        </div>
        <textarea rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Announcement message..." className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="accent-blue-600" />
            Published immediately
          </label>
          <div className="flex gap-2">
            {editingId && (
              <button onClick={() => { setEditingId(null); setTitle(''); setMessage(''); }} className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer">Cancel edit</button>
            )}
            <button onClick={save} disabled={!title.trim() || !message.trim()} className="px-4 py-1.5 bg-blue-600 text-white text-xs font-semibold rounded-lg hover:bg-blue-700 disabled:bg-slate-300 cursor-pointer">
              {editingId ? 'Save changes' : 'Create'}
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-2.5">
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">Loading announcements...</div>
        ) : items.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">No announcements created yet.</div>
        ) : items.map((a) => (
          <div key={a.id} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-slate-900">{a.title}</span>
                <span className={`px-2 py-0.5 border rounded text-[11px] uppercase ${statusTextClass(a.severity)}`}>{a.severity}</span>
                <span className={`px-2 py-0.5 border rounded text-[11px] ${a.active ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-slate-50 border-slate-200 text-slate-500'}`}>
                  {a.active ? 'Published' : 'Draft'}
                </span>
              </div>
              <p className="text-xs text-slate-600">{a.message}</p>
              <div className="text-[11px] font-mono text-slate-400">{fmtDateTime(a.updatedAt || a.createdAt)}</div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <button onClick={() => toggleActive(a)} className="text-blue-600 font-medium hover:underline cursor-pointer">{a.active ? 'Unpublish' : 'Publish'}</button>
              <button onClick={() => { setEditingId(a.id); setTitle(a.title); setMessage(a.message); setSeverity(a.severity); setActive(a.active); }} className="text-slate-700 hover:underline cursor-pointer">Edit</button>
              <button onClick={() => remove(a)} className="text-red-600 hover:text-red-800 p-1 cursor-pointer" title="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// 13. Security Center
// ------------------------------------------------------------------
export function AdminSecuritySection({
  notify,
  confirm,
  onSettingsChanged,
}: {
  notify: NotifyFn;
  confirm: ConfirmFn;
  onSettingsChanged: () => Promise<void>;
}) {
  const [data, setData] = useState<AdminSecurityData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiJson<AdminSecurityData>('/api/admin/security');
      setData(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load security center.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const resolveIncident = async (id: string) => {
    await apiJson(`/api/admin/security/incidents/${encodeURIComponent(id)}/resolve`, { method: 'POST' });
    notify('Incident resolved.', 'success');
    await load();
  };

  const quickToggle = (key: keyof AdminSettingsData, nextVal: boolean, label: string) => {
    confirm({
      title: `${nextVal ? 'Enable' : 'Disable'} ${label}?`,
      message: 'This emergency toggle takes effect immediately across ACNOBASE backend routes and is logged.',
      confirmLabel: 'Apply toggle',
      danger: key === 'maintenanceMode' ? nextVal : !nextVal,
      onConfirm: async () => {
        await apiJson('/api/admin/settings', { method: 'POST', body: JSON.stringify({ [key]: nextVal }) });
        notify(`${label} updated.`, 'success');
        await load();
        await onSettingsChanged();
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Security Center</h1>
          <p className="text-sm text-slate-600 mt-0.5">Incidents, lockouts, failed sign-ins, multi-account IPs, and emergency lockdown switches.</p>
        </div>
        <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 bg-white rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {data && (
        <>
          <div className="bg-white border border-red-200 rounded-xl p-5 space-y-3">
            <div className="text-sm font-bold text-red-900 flex items-center gap-2"><ShieldAlert className="w-4 h-4" /> Emergency Lockdown Switches</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
              <button onClick={() => quickToggle('maintenanceMode', !data.settings.maintenanceMode, 'Maintenance mode')} className={`p-3 border rounded-lg text-left cursor-pointer ${data.settings.maintenanceMode ? 'bg-red-600 text-white border-red-600' : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'}`}>
                <div className="font-semibold">Maintenance mode</div>
                <div className="opacity-80 mt-0.5">{data.settings.maintenanceMode ? 'ACTIVE' : 'OFF'}</div>
              </button>
              <button onClick={() => quickToggle('registrationEnabled', !data.settings.registrationEnabled, 'New registrations')} className={`p-3 border rounded-lg text-left cursor-pointer ${!data.settings.registrationEnabled ? 'bg-amber-600 text-white border-amber-600' : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'}`}>
                <div className="font-semibold">Registrations</div>
                <div className="opacity-80 mt-0.5">{data.settings.registrationEnabled ? 'OPEN' : 'PAUSED'}</div>
              </button>
              <button onClick={() => quickToggle('uploadsEnabled', !data.settings.uploadsEnabled, 'File uploads')} className={`p-3 border rounded-lg text-left cursor-pointer ${!data.settings.uploadsEnabled ? 'bg-amber-600 text-white border-amber-600' : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'}`}>
                <div className="font-semibold">Uploads</div>
                <div className="opacity-80 mt-0.5">{data.settings.uploadsEnabled ? 'OPEN' : 'PAUSED'}</div>
              </button>
              <button onClick={() => quickToggle('sharingEnabled', !data.settings.sharingEnabled, 'File sharing')} className={`p-3 border rounded-lg text-left cursor-pointer ${!data.settings.sharingEnabled ? 'bg-amber-600 text-white border-amber-600' : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'}`}>
                <div className="font-semibold">Sharing</div>
                <div className="opacity-80 mt-0.5">{data.settings.sharingEnabled ? 'OPEN' : 'PAUSED'}</div>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="text-sm font-bold text-slate-900">Security Incidents ({data.incidents.length})</div>
              {data.incidents.length === 0 ? <p className="text-xs text-slate-500">No security incidents recorded.</p> : (
                <div className="space-y-2 text-xs">
                  {data.incidents.map((inc) => (
                    <div key={inc.id} className="border border-slate-200 rounded-lg p-3 flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900">{inc.title}</div>
                        <div className="text-slate-600">{inc.detail}</div>
                        <div className="text-[11px] font-mono text-slate-400 mt-1">{inc.severity.toUpperCase()} · {fmtDateTime(inc.createdAt)}</div>
                      </div>
                      {inc.status === 'open' ? (
                        <button onClick={() => resolveIncident(inc.id)} className="text-blue-600 font-semibold hover:underline cursor-pointer shrink-0">Resolve</button>
                      ) : (
                        <span className="text-emerald-700 shrink-0">Resolved</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="text-sm font-bold text-slate-900">Locked Accounts ({data.lockedAccounts.length})</div>
              {data.lockedAccounts.length === 0 ? <p className="text-xs text-slate-500">No temporarily locked accounts.</p> : (
                <div className="divide-y divide-slate-100 text-xs">
                  {data.lockedAccounts.map((l) => (
                    <div key={l.uid} className="py-2 flex justify-between">
                      <span className="font-medium text-slate-900">{l.displayName}</span>
                      <span className="font-mono text-red-700">Until {fmtDateTime(l.lockUntil)}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="pt-3 border-t border-slate-100 text-sm font-bold text-slate-900">Multi-Account / Flagged IPs ({data.multiAccountIps.length})</div>
              {data.multiAccountIps.length === 0 ? <p className="text-xs text-slate-500">None flagged.</p> : (
                <div className="divide-y divide-slate-100 text-xs">
                  {data.multiAccountIps.map((ip) => (
                    <div key={ip.ipHash} className="py-2 flex justify-between">
                      <span className="font-mono text-slate-900">{ip.ipMasked}</span>
                      <span className="text-amber-800">{ip.associatedUids.length} accounts · {ip.failedAttempts} fails</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-bold text-slate-900">Recent Failed Logins ({data.failedLogins.length})</div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Time</th>
                  <th className="px-4 py-2.5 font-medium">Account</th>
                  <th className="px-4 py-2.5 font-medium">Reason</th>
                  <th className="px-4 py-2.5 font-medium">Device</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.failedLogins.length === 0 ? (
                  <tr><td colSpan={4} className="p-6 text-center text-slate-500">No failed login attempts recorded.</td></tr>
                ) : data.failedLogins.map((f) => (
                  <tr key={f.id}>
                    <td className="px-4 py-2.5 font-mono text-slate-500">{fmtDateTime(f.createdAt)}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-700">{f.uid}</td>
                    <td className="px-4 py-2.5 text-red-700">{f.reason || 'Failed verification'}</td>
                    <td className="px-4 py-2.5 text-slate-500">{f.deviceName || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

// ------------------------------------------------------------------
// 14. System Health (real runtime metrics only)
// ------------------------------------------------------------------
export function AdminHealthSection({ notify }: { notify: NotifyFn }) {
  const [data, setData] = useState<AdminHealthData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiJson<AdminHealthData>('/api/admin/health');
      setData(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to fetch system health.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">System Health</h1>
          <p className="text-sm text-slate-600 mt-0.5">Live runtime diagnostics measured directly from the ACNOBASE Express server.</p>
        </div>
        <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 bg-white rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Check now
        </button>
      </div>

      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Server uptime</div>
            <div className="font-mono text-xl font-bold text-slate-900 mt-1">{fmtUptime(data.uptimeSec)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Memory RSS</div>
            <div className="font-mono text-xl font-bold text-slate-900 mt-1">{formatBytes(data.memoryRssBytes)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Heap used / total</div>
            <div className="font-mono text-xl font-bold text-slate-900 mt-1">{formatBytes(data.memoryHeapUsedBytes)} / {formatBytes(data.memoryHeapTotalBytes)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Runtime version</div>
            <div className="font-mono text-xl font-bold text-slate-900 mt-1">{data.nodeVersion}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Private vault disk</div>
            <div className={`text-sm font-bold mt-1.5 ${data.vaultReady ? 'text-emerald-700' : 'text-red-700'}`}>{data.vaultReady ? 'READY' : 'UNAVAILABLE'}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">State registry</div>
            <div className={`text-sm font-bold mt-1.5 ${data.registryReady ? 'text-emerald-700' : 'text-red-700'}`}>{data.registryReady ? 'READY' : 'UNAVAILABLE'}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Active / failed uploads</div>
            <div className="font-mono text-xl font-bold text-slate-900 mt-1">{data.activeUploads} / {data.failedUploads}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Audit log entries</div>
            <div className="font-mono text-xl font-bold text-slate-900 mt-1">{data.totalAuditLogs}</div>
          </div>
        </div>
      )}

      <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-600 flex items-start gap-2.5">
        <Activity className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
        <span>
          External Cloud Functions latency, Cloud Storage bucket metrics, and Firebase Auth IAM quotas are not available in this starter-tier container runtime. Upgrade to durable cloud infrastructure for multi-instance telemetry.
        </span>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// 15. Audit Logs (+ CSV export)
// ------------------------------------------------------------------
export function AdminLogsSection({ notify }: { notify: NotifyFn }) {
  const [logs, setLogs] = useState<AdminAuditLogItem[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiJson<{ logs: AdminAuditLogItem[] }>(`/api/admin/audit-logs?q=${encodeURIComponent(q)}`);
      setLogs(res.logs || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load audit logs.', 'error');
    } finally {
      setLoading(false);
    }
  }, [q, notify]);

  useEffect(() => {
    load();
  }, [load]);

  const exportCsv = () => {
    const header = ['Timestamp', 'Admin UID', 'Action', 'Target', 'Summary'];
    const rows = logs.map((l) => [fmtDateTime(l.createdAt), l.adminId, l.action, l.targetId, l.summary].map(csvCell).join(','));
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `acnobase_audit_logs_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Audit Logs</h1>
          <p className="text-sm text-slate-600 mt-0.5">Immutable chronological record of every administrator action.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={exportCsv} disabled={logs.length === 0} className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 bg-white rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer">
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 bg-white rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      <input
        type="text"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Filter logs by action, admin UID, target, or summary..."
        className="w-full max-w-md px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
      />

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">Time</th>
              <th className="px-4 py-3 font-medium">Action</th>
              <th className="px-4 py-3 font-medium">Admin</th>
              <th className="px-4 py-3 font-medium">Target</th>
              <th className="px-4 py-3 font-medium">Summary</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={5} className="p-8 text-center text-slate-500">Loading logs...</td></tr>
            ) : logs.length === 0 ? (
              <tr><td colSpan={5} className="p-8 text-center text-slate-500">No audit entries match your filter.</td></tr>
            ) : logs.map((l) => (
              <tr key={l.id}>
                <td className="px-4 py-2.5 font-mono text-slate-500 whitespace-nowrap">{fmtDateTime(l.createdAt)}</td>
                <td className="px-4 py-2.5 font-mono text-blue-700 font-semibold whitespace-nowrap">{l.action}</td>
                <td className="px-4 py-2.5 font-mono text-slate-600">{l.adminId.slice(0, 14)}</td>
                <td className="px-4 py-2.5 font-mono text-slate-600">{l.targetId}</td>
                <td className="px-4 py-2.5 text-slate-700">{l.summary}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// 16. System Settings & Controls
// ------------------------------------------------------------------
export function AdminSettingsSection({
  notify,
  confirm,
  onSettingsChanged,
}: {
  notify: NotifyFn;
  confirm: ConfirmFn;
  onSettingsChanged: () => Promise<void>;
}) {
  const [form, setForm] = useState<AdminSettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiJson<{ settings: AdminSettingsData }>('/api/admin/settings');
      setForm(res.settings);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load settings.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const save = () => {
    if (!form) return;
    const isEmergency = form.maintenanceMode || !form.registrationEnabled || !form.uploadsEnabled || !form.paymentsEnabled;
    const performSave = async () => {
      setSaving(true);
      try {
        await apiJson('/api/admin/settings', { method: 'POST', body: JSON.stringify(form) });
        notify('Platform settings saved.', 'success');
        await onSettingsChanged();
      } finally {
        setSaving(false);
      }
    };
    if (isEmergency) {
      confirm({
        title: 'Save emergency platform restrictions?',
        message: 'One or more critical platform features (maintenance, registration, uploads, or payments) are paused or restricted.',
        confirmLabel: 'Save settings',
        danger: true,
        onConfirm: performSave,
      });
    } else {
      performSave().catch((err) => notify(err instanceof Error ? err.message : 'Save failed.', 'error'));
    }
  };

  if (loading || !form) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin inline mr-2 text-blue-600" /> Loading settings...
      </div>
    );
  }

  const toggles: Array<{ key: keyof AdminSettingsData; label: string; desc: string }> = [
    { key: 'maintenanceMode', label: 'Maintenance mode', desc: 'Blocks non-admin API access while keeping Admin Control Center online.' },
    { key: 'registrationEnabled', label: 'User registration enabled', desc: 'Allow new manual user sign-ups.' },
    { key: 'uploadsEnabled', label: 'Uploads enabled', desc: 'Allow users to start new chunked uploads.' },
    { key: 'paymentsEnabled', label: 'Payment submissions enabled', desc: 'Allow users to submit new subscription payment proofs.' },
    { key: 'sharingEnabled', label: 'File sharing enabled', desc: 'Allow users to create or update direct shares.' },
    { key: 'publicLinksEnabled', label: 'Public share links enabled', desc: 'Global toggle for link-based sharing features.' },
    { key: 'ipStrictOneAccountPerIp', label: 'One account per IP policy', desc: 'Restrict regular users to one account per network IP (admins exempt).' },
  ];

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Settings</h1>
        <p className="text-sm text-slate-600 mt-0.5">Configure platform limits, payment receiver details, and global operational switches.</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {toggles.map((t) => (
          <label key={t.key} className="p-4 flex items-center justify-between gap-4 cursor-pointer hover:bg-slate-50">
            <div>
              <div className="text-sm font-semibold text-slate-900">{t.label}</div>
              <div className="text-xs text-slate-500">{t.desc}</div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(form[t.key])}
              onChange={(e) => setForm({ ...form, [t.key]: e.target.checked })}
              className="w-4 h-4 accent-blue-600 shrink-0"
            />
          </label>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <div>
          <label className="block font-medium text-slate-700 mb-1">Max file size (MB)</label>
          <input type="number" min={10} max={51200} value={form.maxFileSizeMB} onChange={(e) => setForm({ ...form, maxFileSizeMB: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono" />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Max concurrent uploads</label>
          <input type="number" min={1} max={20} value={form.maxConcurrentUploads} onChange={(e) => setForm({ ...form, maxConcurrentUploads: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono" />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Expiry grace period (days)</label>
          <input type="number" min={0} max={30} value={form.gracePeriodDays} onChange={(e) => setForm({ ...form, gracePeriodDays: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono" />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
        <div>
          <label className="block font-medium text-slate-700 mb-1">Payment receiver number</label>
          <input type="text" value={form.receiverNumber} onChange={(e) => setForm({ ...form, receiverNumber: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono" />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Payment instructions shown to users</label>
          <textarea rows={3} value={form.paymentInstructions} onChange={(e) => setForm({ ...form, paymentInstructions: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
        </div>
      </div>

      <div className="flex justify-end">
        <button onClick={save} disabled={saving} className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg disabled:bg-slate-300 cursor-pointer">
          {saving ? 'Saving...' : 'Save platform settings'}
        </button>
      </div>
    </div>
  );
}
