import { Timestamp } from 'firebase/firestore';

export type NavSection =
  | 'drive'
  | 'shared-with-me'
  | 'shared-by-me'
  | 'recent'
  | 'starred'
  | 'trash'
  | 'uploads'
  | 'storage'
  | 'subscription'
  | 'security'
  | 'settings'
  | 'support'
  | 'admin';

export type FileCategory = 'video' | 'pdf' | 'image' | 'audio' | 'document' | 'archive' | 'other';
export type SharePermission = 'viewer' | 'commenter' | 'editor';
export type ShareStatus = 'pending' | 'accepted' | 'declined' | 'revoked';
export type PlanId = 'free' | 'basic_20' | 'pro_30';
export type PaymentMethodName =
  | 'bKash'
  | 'Nagad'
  | 'Rocket'
  | 'PathaoPay'
  | 'CellFin'
  | 'Muktopay'
  | 'TallyPay';

export interface PlanDefinition {
  id: PlanId;
  name: string;
  tagline: string;
  storageGB: number;
  quotaBytes: number;
  priceBDT: number;
  billingPeriod: string;
}

export const PLANS: Record<PlanId, PlanDefinition> = {
  free: {
    id: 'free',
    name: 'Free Space',
    tagline: 'For personal documents and everyday backups',
    storageGB: 5,
    quotaBytes: 5 * 1024 * 1024 * 1024,
    priceBDT: 0,
    billingPeriod: 'Forever free',
  },
  basic_20: {
    id: 'basic_20',
    name: 'Basic 20 GB',
    tagline: 'For creators storing longer videos and large PDFs',
    storageGB: 20,
    quotaBytes: 20 * 1024 * 1024 * 1024,
    priceBDT: 700,
    billingPeriod: 'Monthly · 30 days',
  },
  pro_30: {
    id: 'pro_30',
    name: 'Pro 30 GB',
    tagline: 'For teams sharing heavy media and archives',
    storageGB: 30,
    quotaBytes: 30 * 1024 * 1024 * 1024,
    priceBDT: 1400,
    billingPeriod: 'Monthly · 30 days',
  },
};

export const PAYMENT_METHODS: PaymentMethodName[] = [
  'bKash',
  'Nagad',
  'Rocket',
  'PathaoPay',
  'CellFin',
  'Muktopay',
  'TallyPay',
];

export const ADMIN_EMAIL = 'cribebase@gmail.com';
export const SUPPORT_WHATSAPP_RAW = '01983663673';
export const SUPPORT_WHATSAPP_INTL = '+8801983663673';
export const SUPPORT_WHATSAPP_URL = 'https://wa.me/8801983663673';
export const SUPPORT_EMAIL = 'rhrfcb@gmail.com';
export const SUPPORT_EMAIL_URL = 'mailto:rhrfcb@gmail.com';

export interface UserProfile {
  uid: string;
  displayName: string;
  email?: string;
  photoURL?: string;
  phoneNumber?: string;
  phoneMasked?: string;
  accountStatus: 'active' | 'suspended';
  planId: PlanId;
  pinConfigured?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  lastLoginAt?: Timestamp;
}

export interface FolderRecord {
  id: string;
  ownerId: string;
  name: string;
  parentFolderId: string;
  path?: string;
  color?: string;
  starred: boolean;
  trashed: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FileRecord {
  id: string;
  ownerId: string;
  folderId: string;
  fileName: string;
  originalName: string;
  storagePath: string;
  mimeType: string;
  fileSize: number;
  fileType: FileCategory;
  duration?: number;
  resolution?: string;
  sha256?: string;
  starred: boolean;
  trashed: boolean;
  uploadStatus: 'uploading' | 'completed' | 'failed';
  versionNumber?: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FileCommentRecord {
  id: string;
  fileId: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt?: Timestamp;
}

export interface ShareRecord {
  id: string;
  ownerId: string;
  ownerName?: string;
  recipientId: string;
  recipientPhoneMasked: string;
  resourceType: 'file' | 'folder';
  resourceId: string;
  resourceName: string;
  resourceMimeType?: string;
  resourceFileType?: string;
  resourceFileSize?: number;
  permission: SharePermission;
  status: ShareStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StorageUsageRecord {
  ownerId: string;
  usedBytes: number;
  reservedBytes: number;
  quotaBytes: number;
  planId: PlanId;
  updatedAt?: Timestamp;
}

export interface StorageEventRecord {
  id: string;
  ownerId: string;
  fileId?: string;
  eventType: 'upload_completed' | 'file_deleted' | 'quota_upgraded' | 'reconciled';
  deltaBytes: number;
  note?: string;
  createdAt?: Timestamp;
}

export interface PaymentApplicationRecord {
  id: string;
  ownerId: string;
  userDisplayName?: string;
  userEmail?: string;
  planId: 'basic_20' | 'pro_30';
  method: PaymentMethodName;
  amountBDT: number;
  senderNumber: string;
  transactionId: string;
  proofNote?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewNote?: string;
  reviewedBy?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface NotificationRecord {
  id: string;
  recipientId: string;
  type: 'share' | 'payment' | 'security' | 'storage' | 'announcement' | 'support';
  title: string;
  message: string;
  read: boolean;
  createdAt?: Timestamp;
}

export interface SupportTicketRecord {
  id: string;
  ownerId: string;
  fullName: string;
  phone?: string;
  email: string;
  category: string;
  subject: string;
  description: string;
  status: 'open' | 'in_progress' | 'resolved';
  adminReply?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AnnouncementRecord {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'emergency';
  active: boolean;
  createdBy: string;
  createdAt?: Timestamp;
}

export interface AdminAuditLogRecord {
  id: string;
  adminId: string;
  action: string;
  targetId: string;
  summary: string;
  createdAt?: Timestamp;
}

export interface SecurityEventRecord {
  id: string;
  userId: string;
  eventType: string;
  detail: string;
  createdAt?: Timestamp;
}

export interface UserDeviceRecord {
  id: string;
  ownerId: string;
  deviceName: string;
  platform?: string;
  sessionStatus: 'active' | 'revoked';
  createdAt?: Timestamp;
  lastActiveAt?: Timestamp;
}

export interface SystemSettingRecord {
  maintenanceMode: boolean;
  registrationEnabled?: boolean;
  uploadsEnabled: boolean;
  paymentsEnabled?: boolean;
  sharingEnabled?: boolean;
  publicLinksEnabled?: boolean;
  ipStrictOneAccountPerIp?: boolean;
  maxFileSizeMB?: number;
  maxConcurrentUploads?: number;
  gracePeriodDays?: number;
  receiverNumber?: string;
  paymentInstructions?: string;
  updatedAt?: Timestamp | number;
}

export interface UploadTaskItem {
  id: string; // uploadId once initialized
  localId: string;
  file?: File;
  fileId?: string;
  fileName: string;
  mimeType: string;
  folderId: string;
  expectedSize: number;
  uploadedBytes: number;
  chunkSize: number;
  totalChunks: number;
  uploadedChunks: number[];
  status: 'queued' | 'uploading' | 'paused' | 'completed' | 'failed' | 'cancelled' | 'needs_reselect';
  speedBps: number;
  etaSec: number;
  error?: string;
}

export function detectFileCategory(mimeType: string, fileName: string): FileCategory {
  const mime = (mimeType || '').toLowerCase();
  const ext = fileName.toLowerCase().split('.').pop() || '';
  if (mime.startsWith('video/') || ['mp4', 'mov', 'mkv', 'avi', 'webm', 'm4v'].includes(ext)) {
    return 'video';
  }
  if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (mime.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'].includes(ext)) {
    return 'image';
  }
  if (mime.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac'].includes(ext)) {
    return 'audio';
  }
  if (
    mime.includes('zip') ||
    mime.includes('rar') ||
    ['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)
  ) {
    return 'archive';
  }
  if (
    mime.includes('word') ||
    mime.includes('excel') ||
    mime.includes('powerpoint') ||
    mime.startsWith('text/') ||
    ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv', 'md', 'json'].includes(ext)
  ) {
    return 'document';
  }
  return 'other';
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, exp);
  return `${val >= 10 || exp === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[exp]}`;
}

export function formatDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatTimestamp(ts?: Timestamp | number): string {
  if (!ts) return 'Just now';
  try {
    const date = typeof ts === 'number' ? new Date(ts) : ts.toDate();
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return 'Just now';
  }
}

export function isValidBdPhone(raw: string): boolean {
  const digits = raw.replace(/\s|-/g, '');
  return /^01[3-9]\d{8}$/.test(digits);
}
