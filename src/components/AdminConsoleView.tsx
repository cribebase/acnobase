import { useCallback, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Bell,
  CreditCard,
  FileClock,
  Globe,
  HardDrive,
  LayoutTemplate,
  LayoutDashboard,
  LifeBuoy,
  Loader2,
  LogOut,
  Megaphone,
  Menu,
  Settings,
  Share2,
  Shield,
  ShieldAlert,
  ShieldBan,
  Smartphone,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  AdminSectionId,
  AdminToast,
  ConfirmState,
} from './admin/adminTypes';
import {
  AdminDevicesSection,
  AdminIpsSection,
  AdminOverviewSection,
  AdminRestrictionsSection,
  AdminUsersSection,
} from './admin/AdminCoreSections';
import {
  AdminPaymentsSection,
  AdminSharesSection,
  AdminStorageSection,
  AdminSubscriptionsSection,
  AdminTicketsSection,
} from './admin/AdminOpsSections';
import {
  AdminAnnouncementsSection,
  AdminHealthSection,
  AdminLogsSection,
  AdminNotificationsSection,
  AdminSecuritySection,
  AdminSettingsSection,
} from './admin/AdminSystemSections';
import { AdminSiteContentSection } from './admin/AdminSiteContentSection';

interface AdminConsoleViewProps {
  adminUid: string;
  adminEmail?: string;
  onSystemSettingsChanged: () => Promise<void>;
  onExitToDrive: () => void;
  onSignOut: () => Promise<void>;
}

const ADMIN_NAV: Array<{ id: AdminSectionId; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'restrictions', label: 'User Restrictions', icon: ShieldBan },
  { id: 'ips', label: 'IP Management', icon: Globe },
  { id: 'devices', label: 'Device Management', icon: Smartphone },
  { id: 'subscriptions', label: 'Subscriptions', icon: CreditCard },
  { id: 'payments', label: 'Payment Applications', icon: Wallet },
  { id: 'storage', label: 'Storage Management', icon: HardDrive },
  { id: 'shares', label: 'File Sharing Oversight', icon: Share2 },
  { id: 'tickets', label: 'Support Tickets', icon: LifeBuoy },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'announcements', label: 'Announcements', icon: Megaphone },
  { id: 'security', label: 'Security Center', icon: ShieldAlert },
  { id: 'health', label: 'System Health', icon: Activity },
  { id: 'logs', label: 'Audit Logs', icon: FileClock },
  { id: 'site_content', label: 'Public Site & Inbox', icon: LayoutTemplate },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function AdminConsoleView({
  adminUid,
  adminEmail,
  onSystemSettingsChanged,
  onExitToDrive,
  onSignOut,
}: AdminConsoleViewProps) {
  const [active, setActive] = useState<AdminSectionId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<AdminToast | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const notify = useCallback((text: string, type: AdminToast['type'] = 'info') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const openConfirm = useCallback((state: ConfirmState) => {
    setConfirmState(state);
  }, []);

  const handleConfirm = async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    try {
      await confirmState.onConfirm();
      setConfirmState(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed.', 'error');
    } finally {
      setConfirmBusy(false);
    }
  };

  const activeLabel = ADMIN_NAV.find((n) => n.id === active)?.label || 'Overview';

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* 16-Section Admin Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-slate-900 text-slate-200 flex flex-col shrink-0 transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-sm font-bold text-white tracking-tight truncate">ACNOBASE</div>
              <div className="text-[11px] font-mono text-blue-300 uppercase">Control Center</div>
            </div>
          </div>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-white cursor-pointer"
            aria-label="Close admin menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActive(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800 space-y-1.5">
          <button
            onClick={onExitToDrive}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Switch to My Drive
          </button>
          <button
            onClick={onSignOut}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-red-300 hover:bg-red-950/60 hover:text-red-200 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
          <div className="px-3 pt-1.5 text-[10px] font-mono text-slate-500 truncate">
            Admin · {adminEmail || adminUid}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label="Open admin menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-[11px] font-mono uppercase text-slate-400">Admin Control Center</div>
              <div className="text-sm font-bold text-slate-900 truncate">{activeLabel}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-block px-2 py-1 border border-blue-200 bg-blue-50 text-blue-800 rounded text-[11px] font-mono font-semibold">
              SERVER VERIFIED ADMIN
            </span>
            <button
              onClick={onExitToDrive}
              className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              My Drive
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {active === 'overview' && <AdminOverviewSection onNavigate={setActive} notify={notify} />}
          {active === 'users' && <AdminUsersSection notify={notify} confirm={openConfirm} />}
          {active === 'restrictions' && <AdminRestrictionsSection notify={notify} confirm={openConfirm} />}
          {active === 'ips' && <AdminIpsSection notify={notify} confirm={openConfirm} />}
          {active === 'devices' && <AdminDevicesSection notify={notify} confirm={openConfirm} />}
          {active === 'subscriptions' && <AdminSubscriptionsSection notify={notify} confirm={openConfirm} />}
          {active === 'payments' && <AdminPaymentsSection notify={notify} confirm={openConfirm} />}
          {active === 'storage' && <AdminStorageSection notify={notify} confirm={openConfirm} />}
          {active === 'shares' && <AdminSharesSection notify={notify} confirm={openConfirm} />}
          {active === 'tickets' && <AdminTicketsSection notify={notify} />}
          {active === 'notifications' && <AdminNotificationsSection notify={notify} confirm={openConfirm} />}
          {active === 'announcements' && (
            <AdminAnnouncementsSection notify={notify} confirm={openConfirm} onChanged={onSystemSettingsChanged} />
          )}
          {active === 'security' && (
            <AdminSecuritySection notify={notify} confirm={openConfirm} onSettingsChanged={onSystemSettingsChanged} />
          )}
          {active === 'health' && <AdminHealthSection notify={notify} />}
          {active === 'logs' && <AdminLogsSection notify={notify} />}
          {active === 'site_content' && (
            <AdminSiteContentSection notify={notify} onChanged={onSystemSettingsChanged} />
          )}
          {active === 'settings' && (
            <AdminSettingsSection notify={notify} confirm={openConfirm} onSettingsChanged={onSystemSettingsChanged} />
          )}
        </main>
      </div>

      {/* Confirmation Modal */}
      {confirmState && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">{confirmState.title}</h2>
            <p className="text-xs text-slate-600 leading-relaxed">{confirmState.message}</p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setConfirmState(null)}
                disabled={confirmBusy}
                className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirm}
                disabled={confirmBusy}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-lg cursor-pointer disabled:opacity-60 ${
                  confirmState.danger ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {confirmBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {confirmState.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-lg text-xs font-medium shadow-lg ${
            toast.type === 'error'
              ? 'bg-red-700 text-white'
              : toast.type === 'success'
                ? 'bg-emerald-700 text-white'
                : 'bg-slate-900 text-white'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
