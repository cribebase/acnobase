import { useEffect, useMemo, useRef, useState, DragEvent } from 'react';
import {
  HardDrive,
  FolderPlus,
  Upload,
  Users,
  Send,
  Clock,
  Star,
  Trash2,
  UploadCloud,
  PieChart,
  CreditCard,
  ShieldCheck,
  Settings,
  LifeBuoy,
  Shield,
  Search,
  Bell,
  LayoutGrid,
  List,
  LogOut,
  Menu,
  X,
  Folder,
  FileVideo,
  FileText,
  FileImage,
  FileAudio,
  FileArchive,
  File as FileIcon,
  ChevronRight,
  ArrowLeft,
  Download,
  Share2,
  Pencil,
  FolderInput,
  RotateCcw,
  Check,
  Loader2,
  Eye,
  RefreshCw,
  AlertTriangle,
  Archive,
} from 'lucide-react';
import JSZip from 'jszip';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType, testConnection } from './lib/firebase';
import {
  apiJson,
  requestFileAccessToken,
  setManualSessionToken,
  setSessionRevokedHandler,
  uploadChunkBinary,
} from './lib/api';
import {
  ADMIN_EMAIL,
  AnnouncementRecord,
  detectFileCategory,
  FileCategory,
  FileRecord,
  FolderRecord,
  formatBytes,
  formatDuration,
  formatTimestamp,
  NavSection,
  NotificationRecord,
  PaymentApplicationRecord,
  PLANS,
  SecurityEventRecord,
  SharePermission,
  ShareRecord,
  StorageEventRecord,
  StorageUsageRecord,
  SUPPORT_EMAIL,
  SUPPORT_EMAIL_URL,
  SUPPORT_WHATSAPP_INTL,
  SUPPORT_WHATSAPP_URL,
  SupportTicketRecord,
  SystemSettingRecord,
  UploadTaskItem,
  UserDeviceRecord,
  UserProfile,
} from './lib/types';
import { LoginView, ManualAuthSession } from './components/LoginView';
import { FilePreviewModal } from './components/FilePreviewModal';
import { ShareModal } from './components/ShareModal';
import { UploadQueueDrawer } from './components/UploadQueueDrawer';
import { SubscriptionView } from './components/SubscriptionView';
import { SecurityPrivacyView } from './components/SecurityPrivacyView';
import { SupportView } from './components/SupportView';
import { AdminConsoleView } from './components/AdminConsoleView';
import { PublicSite } from './components/public/PublicSite';

const FREE_QUOTA_BYTES = 5 * 1024 * 1024 * 1024;

function renderFileIcon(category: FileCategory, className = 'w-5 h-5') {
  switch (category) {
    case 'video':
      return <FileVideo className={`${className} text-indigo-600`} />;
    case 'pdf':
      return <FileText className={`${className} text-red-600`} />;
    case 'image':
      return <FileImage className={`${className} text-emerald-600`} />;
    case 'audio':
      return <FileAudio className={`${className} text-amber-600`} />;
    case 'archive':
      return <FileArchive className={`${className} text-slate-600`} />;
    case 'document':
      return <FileText className={`${className} text-blue-600`} />;
    default:
      return <FileIcon className={`${className} text-slate-500`} />;
  }
}

async function extractVideoMetadata(file: File): Promise<{ duration?: number; resolution?: string }> {
  if (!file.type.startsWith('video/')) return {};
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    const timer = setTimeout(() => {
      URL.revokeObjectURL(url);
      resolve({});
    }, 3500);
    video.onloadedmetadata = () => {
      clearTimeout(timer);
      const duration = Number.isFinite(video.duration) ? Math.round(video.duration) : undefined;
      const resolution =
        video.videoWidth && video.videoHeight ? `${video.videoWidth}x${video.videoHeight}` : undefined;
      URL.revokeObjectURL(url);
      resolve({ duration, resolution });
    };
    video.onerror = () => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve({});
    };
    video.src = url;
  });
}

function getDeviceLabel(): { id: string; name: string; platform: string } {
  const ua = navigator.userAgent;
  const platform = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad/i.test(ua)
      ? 'iOS'
      : /Windows/i.test(ua)
        ? 'Windows'
        : /Mac/i.test(ua)
          ? 'macOS'
          : 'Web';
  const browser = /Chrome/i.test(ua) ? 'Chrome' : /Firefox/i.test(ua) ? 'Firefox' : /Safari/i.test(ua) ? 'Safari' : 'Browser';
  let id = '';
  try {
    id = localStorage.getItem('acnobase_device_id') || '';
    if (!id) {
      id = `dev_${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem('acnobase_device_id', id);
    }
  } catch {
    id = 'dev_browser';
  }
  return { id, name: `${browser} on ${platform}`, platform };
}

function asTimestampLike(val: unknown): { toDate: () => Date; toMillis: () => number } | undefined {
  if (!val) return undefined;
  if (typeof val === 'number') {
    return { toDate: () => new Date(val), toMillis: () => val };
  }
  if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as { toMillis: unknown }).toMillis === 'function') {
    return val as { toDate: () => Date; toMillis: () => number };
  }
  return undefined;
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [manualSession, setManualSession] = useState<ManualAuthSession | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [showAuthScreen, setShowAuthScreen] = useState(false);
  const [authEntryTab, setAuthEntryTab] = useState<'login' | 'register'>('login');
  const [pendingApprovalCount, setPendingApprovalCount] = useState(0);
  const manualSessionRef = useRef<ManualAuthSession | null>(null);
  manualSessionRef.current = manualSession;

  const isManualAuth = Boolean(manualSession);
  const activeUid = manualSession?.user.uid || user?.uid || '';
  const activeDisplayName = profile?.displayName || manualSession?.user.displayName || user?.displayName || 'User';
  const activeEmail = manualSession?.user.email || user?.email || '';

  // Navigation & UI state
  const [section, setSection] = useState<NavSection>('drive');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [currentFolderId, setCurrentFolderId] = useState<string>('root');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'date' | 'size' | 'type'>('date');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [draggingOver, setDraggingOver] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [toast, setToast] = useState<{ type: 'info' | 'success' | 'error'; text: string } | null>(null);

  // Domain records
  const [folders, setFolders] = useState<FolderRecord[]>([]);
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [sharesOut, setSharesOut] = useState<ShareRecord[]>([]);
  const [sharesIn, setSharesIn] = useState<ShareRecord[]>([]);
  const [storageUsage, setStorageUsage] = useState<StorageUsageRecord | null>(null);
  const [storageEvents, setStorageEvents] = useState<StorageEventRecord[]>([]);
  const [payments, setPayments] = useState<PaymentApplicationRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [devices, setDevices] = useState<UserDeviceRecord[]>([]);
  const [securityEvents, setSecurityEvents] = useState<SecurityEventRecord[]>([]);
  const [systemSettings, setSystemSettings] = useState<SystemSettingRecord | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [reconcileInfo, setReconcileInfo] = useState<{ diskBytes: number; fileCount: number; reconciledAt: string } | null>(null);

  // Modals
  const [previewTarget, setPreviewTarget] = useState<{ file: FileRecord; isOwner: boolean; permission?: SharePermission } | null>(null);
  const [shareTarget, setShareTarget] = useState<{ id: string; name: string; type: 'file' | 'folder'; mimeType?: string; fileType?: string; fileSize?: number } | null>(null);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [renameTarget, setRenameTarget] = useState<{ id: string; name: string; type: 'file' | 'folder' } | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [moveTarget, setMoveTarget] = useState<{ id: string; name: string; type: 'file' | 'folder' } | null>(null);
  const [moveDestFolderId, setMoveDestFolderId] = useState('root');
  const [displayNameDraft, setDisplayNameDraft] = useState('');

  // Upload Queue
  const [uploadTasks, setUploadTasks] = useState<UploadTaskItem[]>([]);
  const pauseFlagsRef = useRef<Record<string, boolean>>({});
  const abortControllersRef = useRef<Record<string, AbortController>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (text: string, type: 'info' | 'success' | 'error' = 'info') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    setSessionRevokedHandler((message) => {
      setManualSessionToken(null);
      setManualSession(null);
      setProfile(null);
      setIsAdmin(false);
      setFolders([]);
      setFiles([]);
      setSharesOut([]);
      setSharesIn([]);
      setStorageUsage(null);
      setUploadTasks([]);
      setPendingApprovalCount(0);
      setSection('drive');
      setCurrentFolderId('root');
      setAuthError(message || 'Your account was signed in on another device, so this session was logged out.');
    });
    return () => setSessionRevokedHandler(null);
  }, []);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        // Switching to Google Sign-In supersedes any manual session
        if (manualSessionRef.current) {
          setManualSessionToken(null);
          setManualSession(null);
        }
        const verifiedAdminEmail =
          Boolean(nextUser.emailVerified) &&
          (nextUser.email || '').toLowerCase() === ADMIN_EMAIL;
        let activeAdminDoc = false;
        try {
          const admSnap = await getDoc(doc(db, 'adminUsers', nextUser.uid));
          activeAdminDoc = admSnap.exists() && admSnap.data()?.active === true;
        } catch {
          activeAdminDoc = false;
        }
        const adminFlag = verifiedAdminEmail || activeAdminDoc;
        setIsAdmin(adminFlag);
        if (adminFlag) {
          setSection('admin');
        }
        await bootstrapAccount(nextUser);
      } else if (!manualSessionRef.current) {
        setProfile(null);
        setIsAdmin(false);
        setFolders([]);
        setFiles([]);
        setSharesOut([]);
        setSharesIn([]);
        setStorageUsage(null);
        setUploadTasks([]);
        setPendingApprovalCount(0);
      }
      setAuthReady(true);
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const bootstrapAccount = async (u: User) => {
    try {
      const userRef = doc(db, 'users', u.uid);
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        const newProfile = {
          uid: u.uid,
          displayName: (u.displayName || u.email?.split('@')[0] || 'ACNOBASE User').slice(0, 120),
          email: u.email || '',
          photoURL: u.photoURL || '',
          phoneMasked: '',
          accountStatus: 'active',
          planId: 'free',
          pinConfigured: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          lastLoginAt: serverTimestamp(),
        };
        await setDoc(userRef, newProfile);
      } else {
        await updateDoc(userRef, {
          lastLoginAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const usageRef = doc(db, 'storageUsage', u.uid);
      const usageSnap = await getDoc(usageRef);
      if (!usageSnap.exists()) {
        await setDoc(usageRef, {
          ownerId: u.uid,
          usedBytes: 0,
          reservedBytes: 0,
          quotaBytes: FREE_QUOTA_BYTES,
          planId: 'free',
          updatedAt: serverTimestamp(),
        });
      }

      const dev = getDeviceLabel();
      await setDoc(doc(db, 'users', u.uid, 'devices', dev.id), {
        ownerId: u.uid,
        deviceName: dev.name,
        platform: dev.platform,
        sessionStatus: 'active',
        createdAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
      });

      await refreshAllData(u.uid);

      // Load unfinished server upload sessions for recovery after browser refresh
      apiJson<{ sessions: Array<{ uploadId: string; fileId: string; fileName: string; mimeType: string; folderId: string; expectedSize: number; uploadedBytes: number; chunkSize: number; totalChunks: number; uploadedChunks: number[] }> }>('/api/uploads/active')
        .then((res) => {
          if (res.sessions?.length) {
            setUploadTasks((prev) => {
              const existingIds = new Set(prev.map((t) => t.id));
              const recovered: UploadTaskItem[] = res.sessions
                .filter((s) => !existingIds.has(s.uploadId))
                .map((s) => ({
                  id: s.uploadId,
                  localId: s.uploadId,
                  fileId: s.fileId,
                  fileName: s.fileName,
                  mimeType: s.mimeType,
                  folderId: s.folderId,
                  expectedSize: s.expectedSize,
                  uploadedBytes: s.uploadedBytes,
                  chunkSize: s.chunkSize,
                  totalChunks: s.totalChunks,
                  uploadedChunks: s.uploadedChunks || [],
                  status: 'needs_reselect',
                  speedBps: 0,
                  etaSec: 0,
                }));
              return [...recovered, ...prev];
            });
          }
        })
        .catch(() => {});
    } catch (err) {
      console.error('Account bootstrap error:', err);
    }
  };

  const loadActiveUploads = () => {
    apiJson<{ sessions: Array<{ uploadId: string; fileId: string; fileName: string; mimeType: string; folderId: string; expectedSize: number; uploadedBytes: number; chunkSize: number; totalChunks: number; uploadedChunks: number[] }> }>('/api/uploads/active')
      .then((res) => {
        if (res.sessions?.length) {
          setUploadTasks((prev) => {
            const existingIds = new Set(prev.map((t) => t.id));
            const recovered: UploadTaskItem[] = res.sessions
              .filter((s) => !existingIds.has(s.uploadId))
              .map((s) => ({
                id: s.uploadId,
                localId: s.uploadId,
                fileId: s.fileId,
                fileName: s.fileName,
                mimeType: s.mimeType,
                folderId: s.folderId,
                expectedSize: s.expectedSize,
                uploadedBytes: s.uploadedBytes,
                chunkSize: s.chunkSize,
                totalChunks: s.totalChunks,
                uploadedChunks: s.uploadedChunks || [],
                status: 'needs_reselect',
                speedBps: 0,
                etaSec: 0,
              }));
            return [...recovered, ...prev];
          });
        }
      })
      .catch(() => {});
  };

  const refreshSecurityAlerts = () => {
    apiJson<{ pendingApprovals?: Array<unknown> }>('/api/security/overview')
      .then((sec) => setPendingApprovalCount(sec.pendingApprovals?.length || 0))
      .catch(() => {});
  };

  const refreshManualWorkspace = async (sessionOverride?: ManualAuthSession) => {
    const sess = sessionOverride || manualSessionRef.current;
    if (!sess) return;
    setDataLoading(true);
    try {
      const snap = await apiJson<{
        folders: Array<Record<string, unknown>>;
        files: Array<Record<string, unknown>>;
        sharesOut: Array<Record<string, unknown>>;
        sharesIn: Array<Record<string, unknown>>;
        notifications: Array<Record<string, unknown>>;
        payments: Array<Record<string, unknown>>;
        tickets: Array<Record<string, unknown>>;
        storageEvents: Array<Record<string, unknown>>;
        announcements?: Array<Record<string, unknown>>;
        usage: StorageUsageRecord;
        settings: SystemSettingRecord;
      }>('/api/workspace/snapshot');

      setFolders(
        (snap.folders || []).map((f) => ({
          ...(f as unknown as FolderRecord),
          createdAt: asTimestampLike(f.createdAt) as FolderRecord['createdAt'],
          updatedAt: asTimestampLike(f.updatedAt) as FolderRecord['updatedAt'],
        })),
      );
      setFiles(
        (snap.files || []).map((f) => ({
          ...(f as unknown as FileRecord),
          createdAt: asTimestampLike(f.createdAt) as FileRecord['createdAt'],
          updatedAt: asTimestampLike(f.updatedAt) as FileRecord['updatedAt'],
        })),
      );
      setSharesOut(
        (snap.sharesOut || []).map((s) => ({
          ...(s as unknown as ShareRecord),
          createdAt: asTimestampLike(s.createdAt) as ShareRecord['createdAt'],
          updatedAt: asTimestampLike(s.updatedAt) as ShareRecord['updatedAt'],
        })),
      );
      setSharesIn(
        (snap.sharesIn || []).map((s) => ({
          ...(s as unknown as ShareRecord),
          createdAt: asTimestampLike(s.createdAt) as ShareRecord['createdAt'],
          updatedAt: asTimestampLike(s.updatedAt) as ShareRecord['updatedAt'],
        })),
      );
      setNotifications(
        (snap.notifications || []).map((n) => ({
          ...(n as unknown as NotificationRecord),
          createdAt: asTimestampLike(n.createdAt) as NotificationRecord['createdAt'],
        })),
      );
      setPayments(
        (snap.payments || []).map((p) => ({
          ...(p as unknown as PaymentApplicationRecord),
          createdAt: asTimestampLike(p.createdAt) as PaymentApplicationRecord['createdAt'],
          updatedAt: asTimestampLike(p.updatedAt) as PaymentApplicationRecord['updatedAt'],
        })),
      );
      setTickets(
        (snap.tickets || []).map((t) => ({
          ...(t as unknown as SupportTicketRecord),
          createdAt: asTimestampLike(t.createdAt) as SupportTicketRecord['createdAt'],
          updatedAt: asTimestampLike(t.updatedAt) as SupportTicketRecord['updatedAt'],
        })),
      );
      setStorageEvents(
        (snap.storageEvents || []).map((e) => ({
          ...(e as unknown as StorageEventRecord),
          createdAt: asTimestampLike(e.createdAt) as StorageEventRecord['createdAt'],
        })),
      );
      if (Array.isArray(snap.announcements)) {
        setAnnouncements(
          snap.announcements.map((a) => ({
            ...(a as unknown as AnnouncementRecord),
            createdAt: asTimestampLike(a.createdAt) as AnnouncementRecord['createdAt'],
          })),
        );
      }
      if (snap.usage) setStorageUsage(snap.usage);
      if (snap.settings) setSystemSettings(snap.settings);
      refreshSecurityAlerts();
    } catch (err) {
      console.error('Manual workspace refresh error:', err);
    } finally {
      setDataLoading(false);
    }
  };

  const refreshAllData = async (uidParam?: string) => {
    if (manualSessionRef.current) {
      await refreshManualWorkspace();
      return;
    }
    const uid = uidParam || user?.uid;
    if (!uid) return;
    setDataLoading(true);
    try {
      const [
        profSnap,
        usageSnap,
        foldersSnap,
        filesSnap,
        outSnap,
        inSnap,
        eventsSnap,
        paySnap,
        notifSnap,
        tickSnap,
        annSnap,
        devSnap,
        secSnap,
        sysSnap,
      ] = await Promise.all([
        getDoc(doc(db, 'users', uid)),
        getDoc(doc(db, 'storageUsage', uid)),
        getDocs(query(collection(db, 'folders'), where('ownerId', '==', uid), limit(200))),
        getDocs(query(collection(db, 'files'), where('ownerId', '==', uid), limit(300))),
        getDocs(query(collection(db, 'shares'), where('ownerId', '==', uid), limit(100))),
        getDocs(query(collection(db, 'shares'), where('recipientId', '==', uid), limit(100))),
        getDocs(query(collection(db, 'storageEvents'), where('ownerId', '==', uid), orderBy('createdAt', 'desc'), limit(50))),
        getDocs(query(collection(db, 'paymentApplications'), where('ownerId', '==', uid), orderBy('createdAt', 'desc'), limit(30))),
        getDocs(query(collection(db, 'notifications'), where('recipientId', '==', uid), orderBy('createdAt', 'desc'), limit(40))),
        getDocs(query(collection(db, 'supportTickets'), where('ownerId', '==', uid), orderBy('createdAt', 'desc'), limit(30))),
        getDocs(query(collection(db, 'announcements'), where('active', '==', true), limit(5))),
        getDocs(query(collection(db, 'users', uid, 'devices'), limit(20))),
        getDocs(query(collection(db, 'securityEvents'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(30))),
        getDoc(doc(db, 'systemSettings', 'global')).catch(() => null),
      ]);

      if (profSnap.exists()) {
        const p = profSnap.data() as UserProfile;
        setProfile(p);
        setDisplayNameDraft(p.displayName);
      }
      if (usageSnap.exists()) {
        const u = usageSnap.data() as StorageUsageRecord;
        setStorageUsage(u);
        apiJson('/api/storage/reconcile', {
          method: 'POST',
          body: JSON.stringify({ quotaBytes: u.quotaBytes }),
        }).catch(() => {});
      }
      setFolders(foldersSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FolderRecord, 'id'>) })));
      setFiles(filesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FileRecord, 'id'>) })));
      setSharesOut(outSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ShareRecord, 'id'>) })));
      setSharesIn(inSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ShareRecord, 'id'>) })));
      setStorageEvents(eventsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StorageEventRecord, 'id'>) })));
      setPayments(paySnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentApplicationRecord, 'id'>) })));
      setNotifications(notifSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationRecord, 'id'>) })));
      setTickets(tickSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicketRecord, 'id'>) })));
      setAnnouncements(annSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AnnouncementRecord, 'id'>) })));
      setDevices(devSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserDeviceRecord, 'id'>) })));
      setSecurityEvents(secSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SecurityEventRecord, 'id'>) })));
      if (sysSnap && sysSnap.exists()) {
        setSystemSettings(sysSnap.data() as SystemSettingRecord);
      }
      refreshSecurityAlerts();
    } catch (err) {
      console.error('Data refresh error:', err);
    } finally {
      setDataLoading(false);
    }
  };

  const handleManualAuthenticated = async (session: ManualAuthSession) => {
    setAuthError('');
    setManualSessionToken(session.token);
    setManualSession(session);
    manualSessionRef.current = session;
    setIsAdmin(session.user.isAdmin);
    setProfile({
      uid: session.user.uid,
      displayName: session.user.displayName,
      email: session.user.email,
      phoneMasked: session.user.phoneMasked,
      accountStatus: 'active',
      planId: session.user.planId,
      pinConfigured: true,
    });
    setDisplayNameDraft(session.user.displayName);
    setStorageUsage({
      ownerId: session.user.uid,
      usedBytes: 0,
      reservedBytes: 0,
      quotaBytes: session.user.quotaBytes || FREE_QUOTA_BYTES,
      planId: session.user.planId,
    });
    if (session.user.isAdmin) {
      setSection('admin');
    } else {
      setSection('drive');
    }
    await refreshManualWorkspace(session);
    loadActiveUploads();
  };

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed. Please try again.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (manualSessionRef.current) {
      await apiJson('/api/auth/logout', { method: 'POST' }).catch(() => {});
      setManualSessionToken(null);
      setManualSession(null);
      manualSessionRef.current = null;
      setProfile(null);
      setIsAdmin(false);
      setFolders([]);
      setFiles([]);
      setSharesOut([]);
      setSharesIn([]);
      setStorageUsage(null);
      setUploadTasks([]);
      setPendingApprovalCount(0);
    } else {
      await signOut(auth);
    }
    setSection('drive');
    setCurrentFolderId('root');
  };

  // ------------------------------------------------------------------
  // Chunked Resumable Upload Engine
  // ------------------------------------------------------------------
  const runUploadTask = async (task: UploadTaskItem, file: File) => {
    if (!activeUid) return;
    const localId = task.localId;
    pauseFlagsRef.current[localId] = false;
    const abortController = new AbortController();
    abortControllersRef.current[localId] = abortController;

    let uploadId = task.id;
    let fileId = task.fileId || '';
    let chunkSize = task.chunkSize || 2 * 1024 * 1024;
    let totalChunks = task.totalChunks || Math.max(1, Math.ceil(file.size / chunkSize));
    const doneSet = new Set<number>(task.uploadedChunks || []);

    const updateTask = (patch: Partial<UploadTaskItem>) => {
      setUploadTasks((prev) => prev.map((t) => (t.localId === localId ? { ...t, ...patch } : t)));
    };

    try {
      updateTask({ status: 'uploading', error: undefined, file });

      if (!uploadId || uploadId === localId && !uploadId.startsWith('up_')) {
        const init = await apiJson<{
          uploadId: string;
          fileId: string;
          chunkSize: number;
          totalChunks: number;
        }>('/api/uploads/init', {
          method: 'POST',
          body: JSON.stringify({
            fileName: file.name,
            mimeType: file.type || 'application/octet-stream',
            expectedSize: file.size,
            folderId: task.folderId,
          }),
        });
        uploadId = init.uploadId;
        fileId = init.fileId;
        chunkSize = init.chunkSize;
        totalChunks = init.totalChunks;
        updateTask({ id: uploadId, fileId, chunkSize, totalChunks });
      }

      const startTime = Date.now();
      let bytesSentThisRun = 0;

      for (let i = 0; i < totalChunks; i++) {
        if (doneSet.has(i)) continue;
        if (pauseFlagsRef.current[localId]) {
          updateTask({ status: 'paused', speedBps: 0, etaSec: 0 });
          return;
        }

        const start = i * chunkSize;
        const end = Math.min(start + chunkSize, file.size);
        const blob = file.slice(start, end);

        let lastErr: Error | null = null;
        for (let attempt = 1; attempt <= 3; attempt++) {
          try {
            const res = await uploadChunkBinary(uploadId, i, blob, abortController.signal);
            doneSet.add(i);
            bytesSentThisRun += blob.size;
            const elapsedSec = Math.max(0.2, (Date.now() - startTime) / 1000);
            const speedBps = bytesSentThisRun / elapsedSec;
            const remaining = Math.max(0, file.size - res.uploadedBytes);
            const etaSec = speedBps > 0 ? remaining / speedBps : 0;

            updateTask({
              uploadedBytes: res.uploadedBytes,
              uploadedChunks: res.uploadedChunks,
              speedBps,
              etaSec,
            });
            lastErr = null;
            break;
          } catch (err) {
            if (abortController.signal.aborted) {
              return;
            }
            lastErr = err instanceof Error ? err : new Error('Chunk upload failed');
            if (attempt < 3) {
              await new Promise((r) => setTimeout(r, attempt * 600));
            }
          }
        }
        if (lastErr) throw lastErr;
      }

      // Extract video metadata cleanly before committing metadata
      const meta = await extractVideoMetadata(file);

      const completed = await apiJson<{
        file: {
          fileId: string;
          fileName: string;
          mimeType: string;
          fileSize: number;
          sha256: string;
          storageRelPath: string;
        };
      }>(`/api/uploads/${encodeURIComponent(uploadId)}/complete`, { method: 'POST' });

      const category = detectFileCategory(completed.file.mimeType, completed.file.fileName);

      // Save file record & update ledger in Firestore when using Firebase Auth;
      // server.ts already persists manual-account file metadata on /complete
      if (!isManualAuth && user) {
        const filePayload: Record<string, unknown> = {
          ownerId: user.uid,
          folderId: task.folderId,
          fileName: completed.file.fileName.slice(0, 240),
          originalName: file.name.slice(0, 240),
          storagePath: completed.file.storageRelPath.slice(0, 400),
          mimeType: completed.file.mimeType.slice(0, 140),
          fileSize: completed.file.fileSize,
          fileType: category,
          sha256: completed.file.sha256,
          starred: false,
          trashed: false,
          uploadStatus: 'completed',
          versionNumber: 1,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (meta.duration !== undefined) filePayload.duration = meta.duration;
        if (meta.resolution) filePayload.resolution = meta.resolution;

        await setDoc(doc(db, 'files', completed.file.fileId), filePayload);

        const nextUsed = (storageUsage?.usedBytes || 0) + completed.file.fileSize;
        await updateDoc(doc(db, 'storageUsage', user.uid), {
          usedBytes: nextUsed,
          updatedAt: serverTimestamp(),
        });
        await addDoc(collection(db, 'storageEvents'), {
          ownerId: user.uid,
          fileId: completed.file.fileId,
          eventType: 'upload_completed',
          deltaBytes: completed.file.fileSize,
          note: `Uploaded ${completed.file.fileName}`.slice(0, 240),
          createdAt: serverTimestamp(),
        });
      }

      updateTask({
        status: 'completed',
        uploadedBytes: completed.file.fileSize,
        speedBps: 0,
        etaSec: 0,
      });

      showToast(`Uploaded "${completed.file.fileName}"`, 'success');
      await refreshAllData(activeUid);
    } catch (err) {
      updateTask({
        status: 'failed',
        speedBps: 0,
        etaSec: 0,
        error: err instanceof Error ? err.message : 'Upload failed',
      });
      showToast(err instanceof Error ? err.message : 'Upload failed', 'error');
    }
  };

  const enqueueFiles = (fileList: FileList | File[]) => {
    if (!activeUid) return;
    if (systemSettings && !systemSettings.uploadsEnabled && !isAdmin) {
      showToast('New uploads are temporarily paused by administrators.', 'error');
      return;
    }
    const arr = Array.from(fileList);
    if (arr.length === 0) return;

    const targetFolder = section === 'drive' ? currentFolderId : 'root';
    arr.forEach((file) => {
      const localId = `loc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const task: UploadTaskItem = {
        id: localId,
        localId,
        file,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        folderId: targetFolder,
        expectedSize: file.size,
        uploadedBytes: 0,
        chunkSize: 2 * 1024 * 1024,
        totalChunks: Math.max(1, Math.ceil(file.size / (2 * 1024 * 1024))),
        uploadedChunks: [],
        status: 'queued',
        speedBps: 0,
        etaSec: 0,
      };
      setUploadTasks((prev) => [task, ...prev]);
      runUploadTask(task, file);
    });
  };

  const handlePauseUpload = (localId: string) => {
    pauseFlagsRef.current[localId] = true;
    setUploadTasks((prev) => prev.map((t) => (t.localId === localId ? { ...t, status: 'paused', speedBps: 0 } : t)));
  };

  const handleResumeUpload = (localId: string) => {
    const task = uploadTasks.find((t) => t.localId === localId);
    if (task && task.file) {
      runUploadTask(task, task.file);
    }
  };

  const handleCancelUpload = async (localId: string) => {
    pauseFlagsRef.current[localId] = true;
    abortControllersRef.current[localId]?.abort();
    const task = uploadTasks.find((t) => t.localId === localId);
    if (task?.id && task.id.startsWith('up_')) {
      await apiJson(`/api/uploads/${encodeURIComponent(task.id)}`, { method: 'DELETE' }).catch(() => {});
    }
    setUploadTasks((prev) => prev.filter((t) => t.localId !== localId));
  };

  const handleReselectUpload = (localId: string, file: File) => {
    const task = uploadTasks.find((t) => t.localId === localId);
    if (!task) return;
    if (file.name !== task.fileName || file.size !== task.expectedSize) {
      showToast('Please select the exact same file to resume upload.', 'error');
      return;
    }
    runUploadTask({ ...task, file }, file);
  };

  // ------------------------------------------------------------------
  // Folder & File Operations
  // ------------------------------------------------------------------
  const handleCreateFolder = async () => {
    if (!activeUid || !newFolderName.trim()) return;
    if (isManualAuth) {
      try {
        await apiJson('/api/workspace/folders', {
          method: 'POST',
          body: JSON.stringify({
            name: newFolderName.trim().slice(0, 160),
            parentFolderId: currentFolderId,
          }),
        });
        setNewFolderName('');
        setNewFolderOpen(false);
        showToast('Folder created.', 'success');
        await refreshAllData(activeUid);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to create folder.', 'error');
      }
      return;
    }
    const folderId = `fld_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    try {
      await setDoc(doc(db, 'folders', folderId), {
        ownerId: activeUid,
        name: newFolderName.trim().slice(0, 160),
        parentFolderId: currentFolderId,
        starred: false,
        trashed: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewFolderName('');
      setNewFolderOpen(false);
      showToast('Folder created.', 'success');
      await refreshAllData(activeUid);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `folders/${folderId}`);
    }
  };

  const handleRenameSubmit = async () => {
    if (!activeUid || !renameTarget || !renameValue.trim()) return;
    const clean = renameValue.trim().slice(0, 200);
    if (isManualAuth) {
      try {
        if (renameTarget.type === 'folder') {
          await apiJson(`/api/workspace/folders/${encodeURIComponent(renameTarget.id)}`, {
            method: 'PATCH',
            body: JSON.stringify({ name: clean }),
          });
        } else {
          await apiJson(`/api/workspace/files/${encodeURIComponent(renameTarget.id)}`, {
            method: 'PATCH',
            body: JSON.stringify({ fileName: clean }),
          });
        }
        setRenameTarget(null);
        showToast('Renamed successfully.', 'success');
        await refreshAllData(activeUid);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Rename failed.', 'error');
      }
      return;
    }
    const col = renameTarget.type === 'folder' ? 'folders' : 'files';
    const field = renameTarget.type === 'folder' ? 'name' : 'fileName';
    try {
      await updateDoc(doc(db, col, renameTarget.id), {
        [field]: clean,
        updatedAt: serverTimestamp(),
      });
      setRenameTarget(null);
      showToast('Renamed successfully.', 'success');
      await refreshAllData(activeUid);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `${col}/${renameTarget.id}`);
    }
  };

  const isDescendantFolder = (candidateId: string, folderId: string): boolean => {
    let cursor = candidateId;
    const visited = new Set<string>();
    while (cursor && cursor !== 'root' && !visited.has(cursor)) {
      if (cursor === folderId) return true;
      visited.add(cursor);
      const found = folders.find((f) => f.id === cursor);
      cursor = found?.parentFolderId || 'root';
    }
    return false;
  };

  const handleMoveSubmit = async () => {
    if (!activeUid || !moveTarget) return;
    if (moveTarget.type === 'folder' && (moveDestFolderId === moveTarget.id || isDescendantFolder(moveDestFolderId, moveTarget.id))) {
      showToast('Cannot move a folder into itself or its subfolder.', 'error');
      return;
    }
    if (isManualAuth) {
      if (moveTarget.type === 'folder') {
        await apiJson(`/api/workspace/folders/${encodeURIComponent(moveTarget.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ parentFolderId: moveDestFolderId }),
        });
      } else {
        await apiJson(`/api/workspace/files/${encodeURIComponent(moveTarget.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ folderId: moveDestFolderId }),
        });
      }
    } else if (moveTarget.type === 'folder') {
      await updateDoc(doc(db, 'folders', moveTarget.id), {
        parentFolderId: moveDestFolderId,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'files', moveTarget.id), {
        folderId: moveDestFolderId,
        updatedAt: serverTimestamp(),
      });
    }
    setMoveTarget(null);
    showToast('Moved successfully.', 'success');
    await refreshAllData(activeUid);
  };

  const handleToggleStar = async (type: 'file' | 'folder', id: string, current: boolean) => {
    if (isManualAuth) {
      const endpoint = type === 'folder' ? `/api/workspace/folders/${encodeURIComponent(id)}` : `/api/workspace/files/${encodeURIComponent(id)}`;
      await apiJson(endpoint, { method: 'PATCH', body: JSON.stringify({ starred: !current }) });
    } else {
      const col = type === 'folder' ? 'folders' : 'files';
      await updateDoc(doc(db, col, id), {
        starred: !current,
        updatedAt: serverTimestamp(),
      });
    }
    await refreshAllData();
  };

  const handleTrashToggle = async (type: 'file' | 'folder', id: string, trashed: boolean) => {
    if (isManualAuth) {
      const endpoint = type === 'folder' ? `/api/workspace/folders/${encodeURIComponent(id)}` : `/api/workspace/files/${encodeURIComponent(id)}`;
      await apiJson(endpoint, { method: 'PATCH', body: JSON.stringify({ trashed }) });
    } else {
      const col = type === 'folder' ? 'folders' : 'files';
      await updateDoc(doc(db, col, id), {
        trashed,
        updatedAt: serverTimestamp(),
      });
    }
    setSelectedIds((prev) => prev.filter((x) => x !== id));
    showToast(trashed ? 'Moved to Trash.' : 'Restored to Drive.', 'info');
    await refreshAllData();
  };

  const handlePermanentDeleteFile = async (file: FileRecord) => {
    if (!activeUid) return;
    try {
      await apiJson(`/api/files/${encodeURIComponent(file.id)}/blob`, { method: 'DELETE' });
      if (!isManualAuth) {
        await deleteDoc(doc(db, 'files', file.id));
        const nextUsed = Math.max(0, (storageUsage?.usedBytes || 0) - file.fileSize);
        await updateDoc(doc(db, 'storageUsage', activeUid), {
          usedBytes: nextUsed,
          updatedAt: serverTimestamp(),
        });
        await addDoc(collection(db, 'storageEvents'), {
          ownerId: activeUid,
          fileId: file.id,
          eventType: 'file_deleted',
          deltaBytes: -file.fileSize,
          note: `Permanently deleted ${file.fileName}`.slice(0, 240),
          createdAt: serverTimestamp(),
        });
      }
      showToast(`Deleted "${file.fileName}" and released ${formatBytes(file.fileSize)}.`, 'success');
      await refreshAllData(activeUid);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete file.', 'error');
    }
  };

  const handlePermanentDeleteFolder = async (folder: FolderRecord) => {
    if (isManualAuth) {
      await apiJson(`/api/workspace/folders/${encodeURIComponent(folder.id)}`, { method: 'DELETE' });
    } else {
      await deleteDoc(doc(db, 'folders', folder.id));
    }
    showToast(`Deleted folder "${folder.name}".`, 'success');
    await refreshAllData();
  };

  const handleDownloadFile = async (fileId: string) => {
    try {
      const token = await requestFileAccessToken(fileId);
      const a = document.createElement('a');
      a.href = token.downloadUrl;
      a.download = token.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Download failed.', 'error');
    }
  };

  const handleBulkZipDownload = async () => {
    const selectedFiles = files.filter((f) => selectedIds.includes(f.id));
    if (selectedFiles.length === 0) return;
    showToast(`Preparing ZIP for ${selectedFiles.length} file(s)...`, 'info');
    try {
      const zip = new JSZip();
      for (const f of selectedFiles) {
        const token = await requestFileAccessToken(f.id);
        const res = await fetch(token.downloadUrl);
        if (res.ok) {
          zip.file(f.fileName, await res.blob());
        }
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ACNOBASE_files_${Date.now()}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ZIP download failed.', 'error');
    }
  };

  const handleRespondShare = async (share: ShareRecord, decision: 'accepted' | 'declined') => {
    try {
      if (!isManualAuth) {
        await updateDoc(doc(db, 'shares', share.id), {
          status: decision,
          updatedAt: serverTimestamp(),
        });
      }
      await apiJson('/api/shares/sync', {
        method: 'POST',
        body: JSON.stringify({
          shareId: share.id,
          resourceId: share.resourceId,
          resourceType: share.resourceType,
          recipientId: share.recipientId,
          permission: share.permission,
          status: decision,
        }),
      });
      showToast(`Invitation ${decision}.`, 'success');
      await refreshAllData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update share status.', 'error');
    }
  };

  const handleOpenSharedItem = async (share: ShareRecord) => {
    if (share.resourceType !== 'file') {
      showToast('Folder share accepted. Individual shared files open directly from here.', 'info');
      return;
    }
    try {
      if (isManualAuth) {
        setPreviewTarget({
          file: {
            id: share.resourceId,
            ownerId: share.ownerId,
            folderId: 'root',
            fileName: share.resourceName,
            originalName: share.resourceName,
            storagePath: '',
            mimeType: share.resourceMimeType || 'application/octet-stream',
            fileSize: share.resourceFileSize || 0,
            fileType: (share.resourceFileType as FileCategory) || detectFileCategory(share.resourceMimeType || '', share.resourceName),
            starred: false,
            trashed: false,
            uploadStatus: 'completed',
          },
          isOwner: false,
          permission: share.permission,
        });
        return;
      }
      const snap = await getDoc(doc(db, 'files', share.resourceId));
      if (!snap.exists()) {
        showToast('Shared file is no longer available.', 'error');
        return;
      }
      setPreviewTarget({
        file: { id: snap.id, ...(snap.data() as Omit<FileRecord, 'id'>) },
        isOwner: false,
        permission: share.permission,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'You do not have access to this file.', 'error');
    }
  };

  const handleReconcile = async () => {
    try {
      const res = await apiJson<{ diskBytes: number; fileCount: number; reconciledAt: string }>(
        '/api/storage/reconcile',
        {
          method: 'POST',
          body: JSON.stringify({ quotaBytes: storageUsage?.quotaBytes || FREE_QUOTA_BYTES }),
        },
      );
      setReconcileInfo(res);
      if (!isManualAuth && user && storageUsage && Math.abs(storageUsage.usedBytes - res.diskBytes) > 0) {
        await updateDoc(doc(db, 'storageUsage', user.uid), {
          usedBytes: res.diskBytes,
          updatedAt: serverTimestamp(),
        });
        await addDoc(collection(db, 'storageEvents'), {
          ownerId: user.uid,
          eventType: 'reconciled',
          deltaBytes: res.diskBytes - storageUsage.usedBytes,
          note: `Reconciled disk usage (${res.fileCount} files)`,
          createdAt: serverTimestamp(),
        });
      }
      await refreshAllData(activeUid);
      showToast('Storage reconciled with private vault disk.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Reconciliation failed.', 'error');
    }
  };

  const handleMarkAllNotifsRead = async () => {
    if (isManualAuth) {
      await apiJson('/api/workspace/notifications/read-all', { method: 'POST' });
    } else {
      const unread = notifications.filter((n) => !n.read);
      await Promise.all(unread.map((n) => updateDoc(doc(db, 'notifications', n.id), { read: true })));
    }
    await refreshAllData();
  };

  const handleSaveProfileName = async () => {
    if (!activeUid || !displayNameDraft.trim()) return;
    if (isManualAuth) {
      setProfile((prev) => (prev ? { ...prev, displayName: displayNameDraft.trim().slice(0, 120) } : prev));
      showToast('Profile display name updated for this session.', 'success');
      return;
    }
    await updateDoc(doc(db, 'users', activeUid), {
      displayName: displayNameDraft.trim().slice(0, 120),
      updatedAt: serverTimestamp(),
    });
    showToast('Profile updated.', 'success');
    await refreshAllData(activeUid);
  };

  // Drag & Drop handlers
  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!draggingOver) setDraggingOver(true);
  };
  const onDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (e.currentTarget === e.target) setDraggingOver(false);
  };
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDraggingOver(false);
    if (e.dataTransfer.files?.length) {
      enqueueFiles(e.dataTransfer.files);
    }
  };

  // Derived Breadcrumbs & Filtered Lists
  const breadcrumbs = useMemo(() => {
    const trail: Array<{ id: string; name: string }> = [];
    let cur = currentFolderId;
    const seen = new Set<string>();
    while (cur && cur !== 'root' && !seen.has(cur)) {
      seen.add(cur);
      const found = folders.find((f) => f.id === cur);
      if (!found) break;
      trail.unshift({ id: found.id, name: found.name });
      cur = found.parentFolderId;
    }
    return [{ id: 'root', name: 'My Drive' }, ...trail];
  }, [currentFolderId, folders]);

  const q = searchQuery.trim().toLowerCase();

  const visibleFolders = useMemo(() => {
    let list = folders;
    if (section === 'drive') list = list.filter((f) => !f.trashed && (q ? true : f.parentFolderId === currentFolderId));
    else if (section === 'starred') list = list.filter((f) => !f.trashed && f.starred);
    else if (section === 'trash') list = list.filter((f) => f.trashed);
    else return [];

    if (q) list = list.filter((f) => f.name.toLowerCase().includes(q));
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [folders, section, currentFolderId, q]);

  const visibleFiles = useMemo(() => {
    let list = files;
    if (section === 'drive') list = list.filter((f) => !f.trashed && (q ? true : f.folderId === currentFolderId));
    else if (section === 'recent') list = list.filter((f) => !f.trashed);
    else if (section === 'starred') list = list.filter((f) => !f.trashed && f.starred);
    else if (section === 'trash') list = list.filter((f) => f.trashed);
    else return [];

    if (q) list = list.filter((f) => f.fileName.toLowerCase().includes(q) || f.fileType.toLowerCase().includes(q));

    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.fileName.localeCompare(b.fileName);
      if (sortBy === 'size') return b.fileSize - a.fileSize;
      if (sortBy === 'type') return a.fileType.localeCompare(b.fileType);
      const tsMs = (v: unknown) =>
        typeof v === 'number'
          ? v
          : v && typeof v === 'object' && 'toMillis' in v && typeof (v as { toMillis: () => number }).toMillis === 'function'
            ? (v as { toMillis: () => number }).toMillis()
            : 0;
      return tsMs(b.updatedAt) - tsMs(a.updatedAt);
    });
  }, [files, section, currentFolderId, q, sortBy]);

  const categoryBreakdown = useMemo(() => {
    const map: Record<FileCategory, number> = {
      video: 0,
      pdf: 0,
      image: 0,
      audio: 0,
      document: 0,
      archive: 0,
      other: 0,
    };
    files.filter((f) => !f.trashed).forEach((f) => {
      map[f.fileType] = (map[f.fileType] || 0) + f.fileSize;
    });
    return map;
  }, [files]);

  const usedBytes = storageUsage?.usedBytes || 0;
  const quotaBytes = storageUsage?.quotaBytes || FREE_QUOTA_BYTES;
  const usagePct = Math.min(100, Math.round((usedBytes / quotaBytes) * 100));
  const unreadNotifs = notifications.filter((n) => !n.read).length;

  // Loading gate
  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex items-center gap-3 text-slate-600 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          Loading ACNOBASE...
        </div>
      </div>
    );
  }

  // Public Homepage & Multi-Page Website shown before Sign In / Registration
  if (!activeUid) {
    if (!showAuthScreen) {
      return (
        <PublicSite
          onStartAuth={(tab) => {
            setAuthEntryTab(tab);
            setAuthError('');
            setShowAuthScreen(true);
          }}
        />
      );
    }
    return (
      <LoginView
        initialTab={authEntryTab}
        onBackToHome={() => {
          setAuthError('');
          setShowAuthScreen(false);
        }}
        onGoogleSignIn={handleGoogleSignIn}
        onManualAuthenticated={handleManualAuthenticated}
        authError={authError}
        loading={authLoading}
      />
    );
  }

  // Dedicated full-screen Admin Control Center for server-verified administrators
  if (section === 'admin' && isAdmin) {
    return (
      <AdminConsoleView
        adminUid={activeUid}
        adminEmail={activeEmail}
        onSystemSettingsChanged={() => refreshAllData(activeUid)}
        onExitToDrive={() => setSection('drive')}
        onSignOut={handleSignOut}
      />
    );
  }

  const navItems: Array<{ id: NavSection; label: string; icon: typeof HardDrive; count?: number }> = [
    { id: 'drive', label: 'My Drive', icon: HardDrive },
    { id: 'shared-with-me', label: 'Shared with me', icon: Users, count: sharesIn.filter((s) => s.status === 'pending').length || undefined },
    { id: 'shared-by-me', label: 'Shared by me', icon: Send },
    { id: 'recent', label: 'Recent', icon: Clock },
    { id: 'starred', label: 'Starred', icon: Star },
    { id: 'trash', label: 'Trash', icon: Trash2 },
    { id: 'uploads', label: 'Upload Center', icon: UploadCloud, count: uploadTasks.filter((t) => t.status === 'uploading' || t.status === 'needs_reselect').length || undefined },
    { id: 'storage', label: 'Storage', icon: PieChart },
    { id: 'subscription', label: 'Subscription', icon: CreditCard },
    { id: 'security', label: 'Security & Privacy', icon: ShieldCheck },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'support', label: 'Help & Support', icon: LifeBuoy },
  ];

  // Admin navigation item strictly visible ONLY after backend-verified role check
  if (isAdmin) {
    navItems.push({ id: 'admin', label: 'Admin Console', icon: Shield });
  }

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div
      className="min-h-screen bg-slate-50 flex"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {/* Hidden global multi-file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) enqueueFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Drag-and-drop overlay */}
      {draggingOver && (
        <div className="fixed inset-0 z-50 bg-blue-600/15 border-4 border-dashed border-blue-600 flex items-center justify-center pointer-events-none">
          <div className="bg-white rounded-2xl px-8 py-6 border border-blue-200 text-center">
            <UploadCloud className="w-10 h-10 text-blue-600 mx-auto mb-2" />
            <div className="font-display text-lg font-bold text-slate-900">Drop files to upload to ACNOBASE</div>
            <div className="text-xs text-slate-500 mt-0.5">Supports videos, PDFs, images, audio, docs & archives</div>
          </div>
        </div>
      )}

      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-white border-r border-slate-200 flex flex-col shrink-0 transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-4 flex items-center justify-between border-b border-slate-100">
          <button
            onClick={() => {
              setSection('drive');
              setCurrentFolderId('root');
              setSidebarOpen(false);
            }}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center">
              <HardDrive className="w-4 h-4" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">ACNOBASE</span>
          </button>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-slate-900"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Primary Action Buttons */}
        <div className="p-4 flex gap-2">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Upload
          </button>
          <button
            onClick={() => {
              setNewFolderName('');
              setNewFolderOpen(true);
            }}
            className="inline-flex items-center justify-center px-3 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            title="New folder"
          >
            <FolderPlus className="w-4 h-4" />
          </button>
        </div>

        {/* Nav List */}
        <nav className="flex-1 overflow-y-auto px-3 space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setSection(item.id);
                  setSelectedIds([]);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.count ? (
                  <span className="text-xs font-mono tabular-nums text-blue-700 font-semibold">{item.count}</span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Storage Quota Meter & Credit */}
        <div className="p-4 border-t border-slate-100 space-y-3">
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-slate-600 font-medium">Storage</span>
              <span className="font-mono tabular-nums text-slate-900">{usagePct}%</span>
            </div>
            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${usagePct > 90 ? 'bg-red-600' : 'bg-blue-600'}`}
                style={{ width: `${usagePct}%` }}
              />
            </div>
            <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-1.5">
              {formatBytes(usedBytes)} of {formatBytes(quotaBytes)} used
            </p>
            <button
              onClick={() => setSection('subscription')}
              className="mt-2 text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
            >
              Upgrade storage
            </button>
          </div>
          <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-400 flex items-center justify-between">
            <span>Created by THATA</span>
            <a href={SUPPORT_WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="hover:text-slate-700">
              Support
            </a>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search files, videos, PDFs, folders..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 relative">
            <button
              onClick={() => refreshAllData()}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              title="Refresh Drive"
            >
              <RefreshCw className={`w-4 h-4 ${dataLoading ? 'animate-spin' : ''}`} />
            </button>

            <button
              onClick={() => setShowNotifs((v) => !v)}
              className="relative p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifs > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 text-[10px] font-mono bg-blue-600 text-white rounded-full flex items-center justify-center">
                  {unreadNotifs > 9 ? '9+' : unreadNotifs}
                </span>
              )}
            </button>

            {showNotifs && (
              <div className="absolute right-0 top-12 w-80 max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-xl shadow-lg z-40 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">Notifications</span>
                  {unreadNotifs > 0 && (
                    <button onClick={handleMarkAllNotifsRead} className="text-[11px] text-blue-600 hover:underline cursor-pointer">
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {notifications.length === 0 ? (
                    <div className="p-5 text-xs text-slate-500 text-center">No notifications yet.</div>
                  ) : (
                    notifications.map((n) => (
                      <div key={n.id} className={`p-3.5 text-xs ${n.read ? 'bg-white' : 'bg-blue-50/40'}`}>
                        <div className="font-semibold text-slate-900">{n.title}</div>
                        <div className="text-slate-600 mt-0.5">{n.message}</div>
                        <div className="text-[11px] font-mono text-slate-400 mt-1">{formatTimestamp(n.createdAt)}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-200">
              <div className="text-right min-w-0">
                <div className="text-xs font-semibold text-slate-900 truncate max-w-[140px]">
                  {activeDisplayName}
                </div>
                <div className="text-[11px] text-slate-500 font-mono truncate max-w-[140px]">
                  {profile?.phoneMasked || PLANS[profile?.planId || 'free'].name}
                </div>
              </div>
              <button
                onClick={handleSignOut}
                className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Pending new-device or new-IP login approval banner */}
        {pendingApprovalCount > 0 && (
          <div className="px-4 sm:px-6 pt-4">
            <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-950 text-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  <span className="font-semibold">
                    {pendingApprovalCount} pending login {pendingApprovalCount === 1 ? 'request' : 'requests'}.
                  </span>{' '}
                  Review and approve or reject this device before it can sign in.
                </span>
              </div>
              <button
                onClick={() => setSection('security')}
                className="px-3 py-1.5 bg-amber-900 text-white font-semibold rounded-md hover:bg-amber-800 cursor-pointer whitespace-nowrap"
              >
                Review request
              </button>
            </div>
          </div>
        )}

        {/* System Announcements Banner */}
        {announcements.length > 0 && (
          <div className="px-4 sm:px-6 pt-4 space-y-2">
            {announcements.slice(0, 2).map((a) => (
              <div
                key={a.id}
                className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
                  a.severity === 'emergency'
                    ? 'bg-red-50 border-red-200 text-red-900'
                    : a.severity === 'warning'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-blue-50 border-blue-200 text-blue-900'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">{a.title}:</span> {a.message}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Toast banner */}
        {toast && (
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-lg text-xs font-medium shadow-lg bg-slate-900 text-white">
            {toast.text}
          </div>
        )}

        {/* Workspace Viewport */}
        <main className="flex-1 p-4 sm:p-6">
          {(section === 'drive' || section === 'recent' || section === 'starred' || section === 'trash') && (
            <div className="space-y-5">
              {/* Header & Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                  {section === 'drive' && currentFolderId !== 'root' && (
                    <button
                      onClick={() => {
                        const parent = folders.find((f) => f.id === currentFolderId)?.parentFolderId || 'root';
                        setCurrentFolderId(parent);
                      }}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer"
                      aria-label="Go back"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                  )}
                  {section === 'drive' ? (
                    <nav className="flex items-center gap-1 text-lg font-display font-bold text-slate-900 flex-wrap">
                      {breadcrumbs.map((crumb, idx) => (
                        <span key={crumb.id} className="flex items-center gap-1">
                          {idx > 0 && <ChevronRight className="w-4 h-4 text-slate-400" />}
                          <button
                            onClick={() => setCurrentFolderId(crumb.id)}
                            className={`hover:text-blue-600 cursor-pointer ${
                              idx === breadcrumbs.length - 1 ? 'text-slate-900' : 'text-slate-500 font-medium'
                            }`}
                          >
                            {crumb.name}
                          </button>
                        </span>
                      ))}
                    </nav>
                  ) : (
                    <h1 className="font-display text-2xl font-bold text-slate-900 capitalize">{section}</h1>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {selectedIds.length > 0 && (
                    <div className="flex items-center gap-2 pr-2 border-r border-slate-200">
                      <span className="text-xs font-mono text-slate-600">{selectedIds.length} selected</span>
                      <button
                        onClick={handleBulkZipDownload}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        Download ZIP
                      </button>
                      <button
                        onClick={() => setSelectedIds([])}
                        className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  )}

                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as 'name' | 'date' | 'size' | 'type')}
                    className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
                  >
                    <option value="date">Sort: Recent</option>
                    <option value="name">Sort: Name</option>
                    <option value="size">Sort: Size</option>
                    <option value="type">Sort: Type</option>
                  </select>

                  <div className="flex items-center bg-slate-100 p-0.5 rounded-lg">
                    <button
                      onClick={() => setViewMode('list')}
                      className={`p-1.5 rounded-md cursor-pointer ${viewMode === 'list' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
                      aria-label="List view"
                    >
                      <List className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setViewMode('grid')}
                      className={`p-1.5 rounded-md cursor-pointer ${viewMode === 'grid' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
                      aria-label="Grid view"
                    >
                      <LayoutGrid className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Empty state */}
              {visibleFolders.length === 0 && visibleFiles.length === 0 ? (
                <div className="bg-white border border-dashed border-slate-300 rounded-xl py-20 px-6 text-center">
                  <UploadCloud className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                  <h2 className="font-display text-lg font-bold text-slate-900 mb-1">
                    {section === 'trash'
                      ? 'Trash is empty'
                      : section === 'starred'
                        ? 'No starred items yet'
                        : 'This folder is ready for your files'}
                  </h2>
                  <p className="text-sm text-slate-500 max-w-md mx-auto mb-6">
                    {section === 'trash'
                      ? 'Deleted files and folders stay here until you restore or permanently remove them.'
                      : 'Drag and drop long videos, large PDFs, photos, audio, or ZIP archives here, or create a nested folder.'}
                  </p>
                  {section !== 'trash' && (
                    <div className="flex items-center justify-center gap-3 flex-wrap">
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-lg hover:bg-blue-700 cursor-pointer"
                      >
                        <Upload className="w-4 h-4" />
                        Upload files
                      </button>
                      <button
                        onClick={() => {
                          setNewFolderName('');
                          setNewFolderOpen(true);
                        }}
                        className="inline-flex items-center gap-2 px-5 py-2.5 border border-slate-200 bg-white text-slate-800 text-sm font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        <FolderPlus className="w-4 h-4" />
                        New folder
                      </button>
                    </div>
                  )}
                </div>
              ) : viewMode === 'grid' ? (
                <div className="space-y-6">
                  {visibleFolders.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                      {visibleFolders.map((fld) => (
                        <div
                          key={fld.id}
                          className="bg-white border border-slate-200 hover:border-blue-300 rounded-xl p-4 flex flex-col justify-between gap-3 transition-colors"
                        >
                          <button
                            onClick={() => {
                              setSection('drive');
                              setCurrentFolderId(fld.id);
                            }}
                            className="flex items-center gap-3 text-left min-w-0 cursor-pointer"
                          >
                            <Folder className="w-7 h-7 text-blue-600 shrink-0 fill-blue-50" />
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 truncate">{fld.name}</div>
                              <div className="text-[11px] text-slate-500">Folder · {formatTimestamp(fld.updatedAt)}</div>
                            </div>
                          </button>
                          <div className="flex items-center justify-end gap-1 pt-2 border-t border-slate-100">
                            {!fld.trashed ? (
                              <>
                                <button onClick={() => handleToggleStar('folder', fld.id, fld.starred)} className="p-1.5 text-slate-400 hover:text-amber-500 cursor-pointer" title="Star">
                                  <Star className={`w-3.5 h-3.5 ${fld.starred ? 'fill-amber-400 text-amber-500' : ''}`} />
                                </button>
                                <button onClick={() => setShareTarget({ id: fld.id, name: fld.name, type: 'folder' })} className="p-1.5 text-slate-400 hover:text-blue-600 cursor-pointer" title="Share">
                                  <Share2 className="w-3.5 h-3.5" />
                                </button>
                                <button onClick={() => { setRenameTarget({ id: fld.id, name: fld.name, type: 'folder' }); setRenameValue(fld.name); }} className="p-1.5 text-slate-400 hover:text-slate-900 cursor-pointer" title="Rename">
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button onClick={() => { setMoveTarget({ id: fld.id, name: fld.name, type: 'folder' }); setMoveDestFolderId('root'); }} className="p-1.5 text-slate-400 hover:text-slate-900 cursor-pointer" title="Move">
                                  <FolderInput className="w-3.5 h-3.5" />
                                </button>
                                <button onClick={() => handleTrashToggle('folder', fld.id, true)} className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer" title="Move to trash">
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button onClick={() => handleTrashToggle('folder', fld.id, false)} className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded cursor-pointer" title="Restore">
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                                <button onClick={() => handlePermanentDeleteFolder(fld)} className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer" title="Delete permanently">
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {visibleFiles.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                      {visibleFiles.map((file) => (
                        <div
                          key={file.id}
                          className={`bg-white border rounded-xl p-4 flex flex-col justify-between gap-3 transition-colors ${
                            selectedIds.includes(file.id) ? 'border-blue-600' : 'border-slate-200 hover:border-blue-300'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              onClick={() => setPreviewTarget({ file, isOwner: true })}
                              className="flex items-center gap-3 text-left min-w-0 cursor-pointer flex-1"
                            >
                              {renderFileIcon(file.fileType, 'w-7 h-7 shrink-0')}
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-slate-900 truncate">{file.fileName}</div>
                                <div className="text-[11px] font-mono tabular-nums text-slate-500">
                                  {formatBytes(file.fileSize)}
                                  {file.duration ? ` · ${formatDuration(file.duration)}` : ''}
                                  {file.resolution ? ` · ${file.resolution}` : ''}
                                </div>
                              </div>
                            </button>
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(file.id)}
                              onChange={() => toggleSelect(file.id)}
                              className="mt-1 accent-blue-600"
                              aria-label={`Select ${file.fileName}`}
                            />
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                            <span className="text-[11px] text-slate-400">{formatTimestamp(file.updatedAt)}</span>
                            <div className="flex items-center gap-0.5">
                              {!file.trashed ? (
                                <>
                                  <button onClick={() => setPreviewTarget({ file, isOwner: true })} className="p-1.5 text-slate-400 hover:text-blue-600 cursor-pointer" title="Preview">
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  <button onClick={() => handleDownloadFile(file.id)} className="p-1.5 text-slate-400 hover:text-slate-900 cursor-pointer" title="Download">
                                    <Download className="w-3.5 h-3.5" />
                                  </button>
                                  <button onClick={() => setShareTarget({ id: file.id, name: file.fileName, type: 'file', mimeType: file.mimeType, fileType: file.fileType, fileSize: file.fileSize })} className="p-1.5 text-slate-400 hover:text-blue-600 cursor-pointer" title="Share">
                                    <Share2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button onClick={() => handleToggleStar('file', file.id, file.starred)} className="p-1.5 text-slate-400 hover:text-amber-500 cursor-pointer" title="Star">
                                    <Star className={`w-3.5 h-3.5 ${file.starred ? 'fill-amber-400 text-amber-500' : ''}`} />
                                  </button>
                                  <button onClick={() => handleTrashToggle('file', file.id, true)} className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer" title="Trash">
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button onClick={() => handleTrashToggle('file', file.id, false)} className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded cursor-pointer" title="Restore">
                                    <RotateCcw className="w-3.5 h-3.5" />
                                  </button>
                                  <button onClick={() => handlePermanentDeleteFile(file)} className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer" title="Delete permanently">
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                      <tr>
                        <th className="w-10 px-4 py-3" />
                        <th className="px-4 py-3 font-medium">Name</th>
                        <th className="px-4 py-3 font-medium hidden md:table-cell">Type</th>
                        <th className="px-4 py-3 font-medium text-right hidden sm:table-cell">Size</th>
                        <th className="px-4 py-3 font-medium hidden lg:table-cell">Modified</th>
                        <th className="px-4 py-3 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleFolders.map((fld) => (
                        <tr key={fld.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3" />
                          <td className="px-4 py-3">
                            <button
                              onClick={() => {
                                setSection('drive');
                                setCurrentFolderId(fld.id);
                              }}
                              className="flex items-center gap-2.5 text-left font-medium text-slate-900 hover:text-blue-600 cursor-pointer"
                            >
                              <Folder className="w-5 h-5 text-blue-600 fill-blue-50 shrink-0" />
                              <span className="truncate max-w-xs">{fld.name}</span>
                            </button>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500 hidden md:table-cell">Folder</td>
                          <td className="px-4 py-3 text-xs font-mono text-right text-slate-400 hidden sm:table-cell">—</td>
                          <td className="px-4 py-3 text-xs text-slate-500 hidden lg:table-cell">{formatTimestamp(fld.updatedAt)}</td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {!fld.trashed ? (
                              <div className="inline-flex items-center gap-1">
                                <button onClick={() => handleToggleStar('folder', fld.id, fld.starred)} className="p-1.5 text-slate-400 hover:text-amber-500 cursor-pointer" title="Star">
                                  <Star className={`w-4 h-4 ${fld.starred ? 'fill-amber-400 text-amber-500' : ''}`} />
                                </button>
                                <button onClick={() => setShareTarget({ id: fld.id, name: fld.name, type: 'folder' })} className="p-1.5 text-slate-400 hover:text-blue-600 cursor-pointer" title="Share">
                                  <Share2 className="w-4 h-4" />
                                </button>
                                <button onClick={() => { setRenameTarget({ id: fld.id, name: fld.name, type: 'folder' }); setRenameValue(fld.name); }} className="p-1.5 text-slate-400 hover:text-slate-900 cursor-pointer" title="Rename">
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button onClick={() => { setMoveTarget({ id: fld.id, name: fld.name, type: 'folder' }); setMoveDestFolderId('root'); }} className="p-1.5 text-slate-400 hover:text-slate-900 cursor-pointer" title="Move">
                                  <FolderInput className="w-4 h-4" />
                                </button>
                                <button onClick={() => handleTrashToggle('folder', fld.id, true)} className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer" title="Move to Trash">
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button onClick={() => handleTrashToggle('folder', fld.id, false)} className="text-xs font-medium text-emerald-700 hover:underline px-2 cursor-pointer">
                                  Restore
                                </button>
                                <button onClick={() => handlePermanentDeleteFolder(fld)} className="text-xs font-medium text-red-600 hover:underline px-2 cursor-pointer">
                                  Delete
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}

                      {visibleFiles.map((file) => (
                        <tr key={file.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(file.id)}
                              onChange={() => toggleSelect(file.id)}
                              className="accent-blue-600"
                              aria-label={`Select ${file.fileName}`}
                            />
                          </td>
                          <td className="px-4 py-3">
                            <button
                              onClick={() => setPreviewTarget({ file, isOwner: true })}
                              className="flex items-center gap-2.5 text-left font-medium text-slate-900 hover:text-blue-600 cursor-pointer"
                            >
                              {renderFileIcon(file.fileType, 'w-5 h-5 shrink-0')}
                              <div className="min-w-0">
                                <div className="truncate max-w-xs">{file.fileName}</div>
                                {(file.duration || file.resolution) && (
                                  <div className="text-[11px] font-mono text-slate-400">
                                    {[formatDuration(file.duration), file.resolution].filter(Boolean).join(' · ')}
                                  </div>
                                )}
                              </div>
                            </button>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500 capitalize hidden md:table-cell">{file.fileType}</td>
                          <td className="px-4 py-3 text-xs font-mono tabular-nums text-right text-slate-700 hidden sm:table-cell">
                            {formatBytes(file.fileSize)}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500 hidden lg:table-cell">{formatTimestamp(file.updatedAt)}</td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {!file.trashed ? (
                              <div className="inline-flex items-center gap-1">
                                <button onClick={() => setPreviewTarget({ file, isOwner: true })} className="p-1.5 text-slate-400 hover:text-blue-600 cursor-pointer" title="Preview">
                                  <Eye className="w-4 h-4" />
                                </button>
                                <button onClick={() => handleDownloadFile(file.id)} className="p-1.5 text-slate-400 hover:text-slate-900 cursor-pointer" title="Download">
                                  <Download className="w-4 h-4" />
                                </button>
                                <button onClick={() => setShareTarget({ id: file.id, name: file.fileName, type: 'file', mimeType: file.mimeType, fileType: file.fileType, fileSize: file.fileSize })} className="p-1.5 text-slate-400 hover:text-blue-600 cursor-pointer" title="Share">
                                  <Share2 className="w-4 h-4" />
                                </button>
                                <button onClick={() => handleToggleStar('file', file.id, file.starred)} className="p-1.5 text-slate-400 hover:text-amber-500 cursor-pointer" title="Star">
                                  <Star className={`w-4 h-4 ${file.starred ? 'fill-amber-400 text-amber-500' : ''}`} />
                                </button>
                                <button onClick={() => { setRenameTarget({ id: file.id, name: file.fileName, type: 'file' }); setRenameValue(file.fileName); }} className="p-1.5 text-slate-400 hover:text-slate-900 cursor-pointer" title="Rename">
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button onClick={() => { setMoveTarget({ id: file.id, name: file.fileName, type: 'file' }); setMoveDestFolderId(file.folderId || 'root'); }} className="p-1.5 text-slate-400 hover:text-slate-900 cursor-pointer" title="Move">
                                  <FolderInput className="w-4 h-4" />
                                </button>
                                <button onClick={() => handleTrashToggle('file', file.id, true)} className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer" title="Move to Trash">
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button onClick={() => handleTrashToggle('file', file.id, false)} className="text-xs font-medium text-emerald-700 hover:underline px-2 cursor-pointer">
                                  Restore
                                </button>
                                <button onClick={() => handlePermanentDeleteFile(file)} className="text-xs font-medium text-red-600 hover:underline px-2 cursor-pointer">
                                  Delete forever
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {section === 'shared-with-me' && (
            <div className="space-y-5 max-w-5xl">
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900">Shared with me</h1>
                <p className="text-sm text-slate-600 mt-0.5">
                  Files and folders shared directly with your registered ACNOBASE phone number or email address.
                </p>
              </div>
              {sharesIn.filter((s) => s.status !== 'revoked').length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
                  Nothing has been shared with your account yet. People can share with your registered email or linked international phone number under Security & Privacy.
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {sharesIn
                    .filter((s) => s.status !== 'revoked')
                    .map((s) => (
                      <div key={s.id} className="p-5 flex flex-wrap items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">{s.resourceName}</div>
                          <div className="text-xs text-slate-500">
                            From {s.ownerName || 'ACNOBASE user'} · {s.resourceType} · {s.permission} · {s.status}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {s.status === 'pending' ? (
                            <>
                              <button
                                onClick={() => handleRespondShare(s, 'accepted')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-600 text-white text-xs font-medium rounded-lg hover:bg-blue-700 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Accept
                              </button>
                              <button
                                onClick={() => handleRespondShare(s, 'declined')}
                                className="px-3 py-1.5 border border-slate-200 text-xs font-medium text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
                              >
                                Decline
                              </button>
                            </>
                          ) : s.status === 'accepted' ? (
                            <button
                              onClick={() => handleOpenSharedItem(s)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Open preview
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          {section === 'shared-by-me' && (
            <div className="space-y-5 max-w-5xl">
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900">Shared by me</h1>
                <p className="text-sm text-slate-600 mt-0.5">
                  Manage active invitations, permissions, and instant access revocations.
                </p>
              </div>
              {sharesOut.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
                  You have not shared any files or folders yet.
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                      <tr>
                        <th className="px-5 py-3 font-medium">Resource</th>
                        <th className="px-5 py-3 font-medium">Recipient</th>
                        <th className="px-5 py-3 font-medium">Permission</th>
                        <th className="px-5 py-3 font-medium">Status</th>
                        <th className="px-5 py-3 font-medium text-right">Manage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sharesOut.map((s) => (
                        <tr key={s.id}>
                          <td className="px-5 py-3 text-xs font-semibold text-slate-900">{s.resourceName}</td>
                          <td className="px-5 py-3 text-xs font-mono text-slate-700">{s.recipientPhoneMasked}</td>
                          <td className="px-5 py-3 text-xs capitalize text-slate-700">{s.permission}</td>
                          <td className="px-5 py-3 text-xs capitalize text-slate-600">{s.status}</td>
                          <td className="px-5 py-3 text-right">
                            <button
                              onClick={() =>
                                setShareTarget({
                                  id: s.resourceId,
                                  name: s.resourceName,
                                  type: s.resourceType,
                                  mimeType: s.resourceMimeType,
                                  fileType: s.resourceFileType,
                                  fileSize: s.resourceFileSize,
                                })
                              }
                              className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
                            >
                              Manage access
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {section === 'uploads' && (
            <div className="space-y-5 max-w-4xl">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-bold text-slate-900">Upload Center</h1>
                  <p className="text-sm text-slate-600 mt-0.5">
                    Chunked resumable uploads with automatic retry, pause/resume, and browser-refresh recovery.
                  </p>
                </div>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded-lg hover:bg-blue-700 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  Add files
                </button>
              </div>
              {uploadTasks.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
                  No active or recent uploads in this session.
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {uploadTasks.map((t) => {
                    const pct = t.expectedSize > 0 ? Math.min(100, Math.round((t.uploadedBytes / t.expectedSize) * 100)) : 100;
                    return (
                      <div key={t.localId} className="p-5 space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-sm font-semibold text-slate-900 truncate">{t.fileName}</span>
                          <span className="text-xs font-mono text-slate-500 capitalize">
                            {t.status} · {pct}%
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full bg-blue-600" style={{ width: `${pct}%` }} />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 font-mono">
                          <span>
                            {formatBytes(t.uploadedBytes)} / {formatBytes(t.expectedSize)}
                          </span>
                          <div className="flex items-center gap-3 font-sans">
                            {t.status === 'uploading' && (
                              <button onClick={() => handlePauseUpload(t.localId)} className="text-blue-600 hover:underline cursor-pointer">
                                Pause
                              </button>
                            )}
                            {t.status === 'paused' && (
                              <button onClick={() => handleResumeUpload(t.localId)} className="text-blue-600 hover:underline cursor-pointer">
                                Resume
                              </button>
                            )}
                            {t.status === 'needs_reselect' && (
                              <label className="text-blue-600 font-medium hover:underline cursor-pointer">
                                Re-select file to resume
                                <input
                                  type="file"
                                  className="hidden"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) handleReselectUpload(t.localId, f);
                                  }}
                                />
                              </label>
                            )}
                            {t.status !== 'completed' && (
                              <button onClick={() => handleCancelUpload(t.localId)} className="text-red-600 hover:underline cursor-pointer">
                                Cancel
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {section === 'storage' && (
            <div className="space-y-6 max-w-5xl">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-bold text-slate-900">Storage & Ledger</h1>
                  <p className="text-sm text-slate-600 mt-0.5">
                    Real byte accounting verified against private disk storage.
                  </p>
                </div>
                <button
                  onClick={handleReconcile}
                  className="inline-flex items-center gap-2 px-4 py-2 border border-slate-200 bg-white text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reconcile storage
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <span className="font-mono tabular-nums text-3xl font-bold text-slate-900">{formatBytes(usedBytes)}</span>
                    <span className="text-sm text-slate-500 ml-2">used of {formatBytes(quotaBytes)}</span>
                  </div>
                  <span className="text-xs font-medium text-blue-600">{PLANS[storageUsage?.planId || 'free'].name}</span>
                </div>
                <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-blue-600" style={{ width: `${usagePct}%` }} />
                </div>
                {reconcileInfo && (
                  <p className="text-xs text-emerald-700 font-mono">
                    Last reconciled: {formatBytes(reconcileInfo.diskBytes)} across {reconcileInfo.fileCount} stored objects.
                  </p>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-4 border-t border-slate-100">
                  {(['video', 'pdf', 'image', 'audio', 'document', 'archive'] as FileCategory[]).map((cat) => (
                    <div key={cat}>
                      <div className="text-xs text-slate-500 capitalize">{cat}</div>
                      <div className="font-mono tabular-nums text-sm font-bold text-slate-900 mt-0.5">
                        {formatBytes(categoryBreakdown[cat] || 0)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 font-display text-base font-bold text-slate-900">
                  Storage Usage Ledger
                </div>
                {storageEvents.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">No ledger events recorded yet.</div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {storageEvents.map((ev) => (
                      <div key={ev.id} className="px-6 py-3 flex items-center justify-between gap-4 text-xs">
                        <div>
                          <div className="font-medium text-slate-900">{ev.note || ev.eventType}</div>
                          <div className="text-slate-400">{formatTimestamp(ev.createdAt)}</div>
                        </div>
                        <span className={`font-mono tabular-nums font-semibold ${ev.deltaBytes >= 0 ? 'text-slate-900' : 'text-emerald-700'}`}>
                          {ev.deltaBytes >= 0 ? '+' : ''}
                          {formatBytes(Math.abs(ev.deltaBytes))}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {section === 'subscription' && (
            <SubscriptionView
              currentPlanId={profile?.planId || 'free'}
              userId={activeUid}
              userDisplayName={activeDisplayName}
              userEmail={activeEmail}
              isManualAuth={isManualAuth}
              applications={payments}
              systemSettings={systemSettings}
              onRefresh={() => refreshAllData(activeUid)}
            />
          )}

          {section === 'security' && (
            <SecurityPrivacyView
              userId={activeUid}
              isManualAuth={isManualAuth}
              currentPhoneMasked={profile?.phoneMasked || ''}
              devices={devices}
              securityEvents={securityEvents}
              onRefresh={() => refreshAllData(activeUid)}
            />
          )}

          {section === 'settings' && (
            <div className="max-w-2xl space-y-6">
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900">Account Settings</h1>
                <p className="text-sm text-slate-600 mt-0.5">Manage your profile identity and workspace defaults.</p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Display name</label>
                  <input
                    type="text"
                    value={displayNameDraft}
                    onChange={(e) => setDisplayNameDraft(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Signed-in identity</label>
                  <input
                    type="text"
                    value={activeEmail || profile?.phoneMasked || ''}
                    disabled
                    className="w-full px-3 py-2.5 text-sm bg-slate-50 text-slate-500 border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="flex items-center justify-between pt-2">
                  <button
                    onClick={handleSaveProfileName}
                    className="px-5 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-lg hover:bg-blue-700 cursor-pointer"
                  >
                    Save changes
                  </button>
                  <button
                    onClick={handleSignOut}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign out
                  </button>
                </div>
              </div>
              <div className="text-xs text-slate-500 flex flex-wrap gap-3">
                <span>ACNOBASE · Created by THATA</span>
                <span>·</span>
                <a href={SUPPORT_WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="hover:text-blue-600">
                  WhatsApp {SUPPORT_WHATSAPP_INTL}
                </a>
                <span>·</span>
                <a href={SUPPORT_EMAIL_URL} className="hover:text-blue-600">
                  {SUPPORT_EMAIL}
                </a>
              </div>
            </div>
          )}

          {section === 'support' && (
            <SupportView
              userId={activeUid}
              userDisplayName={activeDisplayName}
              userEmail={activeEmail}
              isManualAuth={isManualAuth}
              tickets={tickets}
              onRefresh={() => refreshAllData(activeUid)}
            />
          )}
        </main>
      </div>

      {/* New Folder Modal */}
      {newFolderOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">Create new folder</h2>
            <input
              type="text"
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreateFolder()}
              placeholder="Folder name"
              className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setNewFolderOpen(false)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer">
                Cancel
              </button>
              <button
                onClick={handleCreateFolder}
                disabled={!newFolderName.trim()}
                className="px-4 py-2 text-sm font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-slate-300 cursor-pointer"
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rename Modal */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">Rename {renameTarget.type}</h2>
            <input
              type="text"
              autoFocus
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleRenameSubmit()}
              className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setRenameTarget(null)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer">
                Cancel
              </button>
              <button onClick={handleRenameSubmit} className="px-4 py-2 text-sm font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 cursor-pointer">
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Move Modal */}
      {moveTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">Move "{moveTarget.name}"</h2>
            <select
              value={moveDestFolderId}
              onChange={(e) => setMoveDestFolderId(e.target.value)}
              className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="root">My Drive (root)</option>
              {folders
                .filter((f) => !f.trashed && f.id !== moveTarget.id)
                .map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
            </select>
            <div className="flex justify-end gap-2">
              <button onClick={() => setMoveTarget(null)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer">
                Cancel
              </button>
              <button onClick={handleMoveSubmit} className="px-4 py-2 text-sm font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 cursor-pointer">
                Move here
              </button>
            </div>
          </div>
        </div>
      )}

      {/* File Preview Modal */}
      {previewTarget && (
        <FilePreviewModal
          file={previewTarget.file}
          currentUserId={activeUid}
          currentUserName={activeDisplayName}
          isManualAuth={isManualAuth}
          isOwner={previewTarget.isOwner}
          permission={previewTarget.permission}
          onClose={() => setPreviewTarget(null)}
        />
      )}

      {/* Enhanced Phone / Email Share Modal */}
      {shareTarget && (
        <ShareModal
          resource={shareTarget}
          existingShares={sharesOut}
          ownerId={activeUid}
          ownerName={activeDisplayName}
          isManualAuth={isManualAuth}
          onClose={() => setShareTarget(null)}
          onSharesChanged={() => refreshAllData(activeUid)}
        />
      )}

      {/* Floating Upload Queue */}
      <UploadQueueDrawer
        tasks={uploadTasks}
        onPause={handlePauseUpload}
        onResume={handleResumeUpload}
        onRetry={handleResumeUpload}
        onCancel={handleCancelUpload}
        onClearFinished={() => setUploadTasks((prev) => prev.filter((t) => t.status !== 'completed'))}
        onReselectFile={handleReselectUpload}
      />
    </div>
  );
}
