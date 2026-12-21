import { FileCategory } from '../../lib/types';

export type AdminSectionId =
  | 'overview'
  | 'users'
  | 'restrictions'
  | 'ips'
  | 'devices'
  | 'subscriptions'
  | 'payments'
  | 'storage'
  | 'shares'
  | 'tickets'
  | 'notifications'
  | 'announcements'
  | 'security'
  | 'health'
  | 'logs'
  | 'site_content'
  | 'settings';

export type ConfirmState = {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
} | null;

export type AdminToast = {
  type: 'success' | 'error' | 'info';
  text: string;
};

export interface AdminOverviewData {
  totalUsers: number;
  verifiedUsers: number;
  activeUsers: number;
  suspendedUsers: number;
  restrictedUsers: number;
  newRegistrations: number;
  totalStoredBytes: number;
  totalFiles: number;
  freeUsers: number;
  paidUsers: number;
  activeSubscriptions: number;
  pendingPayments: number;
  approvedPayments: number;
  rejectedPayments: number;
  pendingDeviceApprovals: number;
  openTickets: number;
  activeSessions: number;
  securityAlerts: number;
  uploadFailures: number;
  activeUploads: number;
  blockedIps: number;
  totalRevenueBDT: number;
  settings: AdminSettingsData;
  generatedAt: number;
}

export interface AdminUserSummary {
  uid: string;
  displayName: string;
  email: string;
  phoneMasked: string;
  authMode: string;
  isAdmin: boolean;
  accountStatus: 'active' | 'suspended';
  planId: 'free' | 'basic_20' | 'pro_30';
  subscriptionStatus: string;
  subscriptionExpiresAt?: number;
  usedBytes: number;
  quotaBytes: number;
  fileCount: number;
  activeSessions: number;
  uploadRestricted: boolean;
  restrictions: Array<{ id: string; type: string; reason: string; expiresAt?: number }>;
  riskLevel: 'low' | 'medium' | 'high';
  createdAt: number;
  updatedAt: number;
}

export interface AdminUserDetail {
  account: {
    uid: string;
    displayName: string;
    email: string;
    phoneMasked: string;
    authMode: string;
    isAdmin: boolean;
    accountStatus: 'active' | 'suspended';
    planId: string;
    subscriptionStatus: string;
    subscriptionExpiresAt?: number;
    quotaBytes: number;
    usedBytes: number;
    fileCount: number;
    createdAt: number;
  };
  restrictions: AdminRestrictionItem[];
  payments: AdminPaymentItem[];
  subscriptionHistory: AdminSubHistoryItem[];
  sessions: Array<{
    sessionId: string;
    deviceId: string;
    status: string;
    revokedReason?: string;
    createdAt: number;
    expiresAt: number;
  }>;
  loginHistory: Array<{
    id: string;
    status: string;
    deviceName?: string;
    reason?: string;
    createdAt: number;
  }>;
}

export interface AdminRestrictionItem {
  id: string;
  uid: string;
  displayName?: string;
  type: 'suspended' | 'login_restricted' | 'upload_restricted' | 'sharing_restricted' | 'new_session_restricted';
  reason: string;
  active: boolean;
  createdBy: string;
  createdAt: number;
  expiresAt?: number;
  releasedBy?: string;
  releasedAt?: number;
  releaseNote?: string;
}

export interface AdminIpRecord {
  ipHash: string;
  ipMasked: string;
  associatedUids: string[];
  failedAttempts: number;
  flagged: boolean;
  flagReason?: string;
  riskLevel: 'low' | 'medium' | 'high';
  lastSeenAt: number;
}

export interface AdminIpListEntry {
  id: string;
  ipHash: string;
  ipMasked: string;
  reason: string;
  createdBy: string;
  createdAt: number;
  expiresAt?: number;
  active: boolean;
}

export interface AdminDeviceApprovalItem {
  approvalId: string;
  uid: string;
  displayName: string;
  deviceName: string;
  browser?: string;
  os?: string;
  ipHashShort: string;
  riskReason?: string;
  requestedAt: number;
  expiresAt: number;
}

export interface AdminSessionItem {
  sessionId: string;
  uid: string;
  displayName: string;
  deviceId: string;
  authMode: string;
  isAdmin: boolean;
  ipHashShort: string;
  status: string;
  revokedReason?: string;
  createdAt: number;
  expiresAt: number;
}

export interface AdminSubRow {
  uid: string;
  displayName: string;
  email: string;
  phoneMasked: string;
  planId: 'free' | 'basic_20' | 'pro_30';
  status: 'active' | 'pending' | 'expired' | 'cancelled';
  quotaBytes: number;
  usedBytes: number;
  overQuota: boolean;
  startsAt?: number;
  expiresAt?: number;
  updatedAt: number;
}

export interface AdminSubHistoryItem {
  id: string;
  uid: string;
  action: string;
  previousPlan: string;
  newPlan: string;
  previousQuotaBytes: number;
  newQuotaBytes: number;
  reason: string;
  adminId: string;
  paymentId?: string;
  createdAt: number;
}

export interface AdminPaymentItem {
  id: string;
  ownerId: string;
  userDisplayName: string;
  userEmail: string;
  planId: 'basic_20' | 'pro_30';
  method: string;
  amountBDT: number;
  senderNumber: string;
  transactionId: string;
  proofNote?: string;
  status: 'pending' | 'approved' | 'rejected' | 'needs_info';
  reviewNote?: string;
  reviewedBy?: string;
  duplicateFlag?: boolean;
  expectedAmountBDT?: number;
  amountMatches?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface AdminStorageData {
  totalStoredBytes: number;
  totalAllocatedBytes: number;
  byCategory: Record<FileCategory | string, number>;
  perUser: Array<{
    uid: string;
    displayName: string;
    planId: string;
    usedBytes: number;
    quotaBytes: number;
    fileCount: number;
    overQuota: boolean;
  }>;
  uploads: Array<{
    uploadId: string;
    ownerId: string;
    mimeType: string;
    expectedSize: number;
    uploadedBytes: number;
    status: string;
    updatedAt: number;
  }>;
}

export interface AdminShareItem {
  shareId: string;
  ownerId: string;
  ownerName: string;
  recipientId: string;
  recipientMasked: string;
  resourceType: 'file' | 'folder';
  permission: string;
  status: string;
  expiresAt?: number;
  createdAt: number;
}

export interface AdminTicketItem {
  id: string;
  ownerId: string;
  fullName: string;
  phone?: string;
  email: string;
  category: string;
  subject: string;
  description: string;
  status: 'open' | 'in_progress' | 'escalated' | 'resolved';
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  adminReply?: string;
  internalNote?: string;
  createdAt: number;
  updatedAt: number;
}

export interface AdminAnnouncementItem {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'emergency';
  active: boolean;
  scheduledFor?: number;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface AdminSecurityData {
  incidents: Array<{
    id: string;
    title: string;
    detail: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    status: 'open' | 'resolved';
    createdAt: number;
    resolvedBy?: string;
    resolvedAt?: number;
  }>;
  failedLogins: Array<{
    id: string;
    uid: string;
    status: string;
    reason?: string;
    ipHash?: string;
    deviceName?: string;
    createdAt: number;
  }>;
  recentLogins: Array<{
    id: string;
    uid: string;
    status: string;
    reason?: string;
    deviceName?: string;
    createdAt: number;
  }>;
  lockedAccounts: Array<{ uid: string; displayName: string; lockUntil: number }>;
  multiAccountIps: AdminIpRecord[];
  settings: AdminSettingsData;
}

export interface AdminHealthData {
  uptimeSec: number;
  memoryRssBytes: number;
  memoryHeapUsedBytes: number;
  memoryHeapTotalBytes: number;
  vaultReady: boolean;
  registryReady: boolean;
  activeUploads: number;
  failedUploads: number;
  activeSessions: number;
  totalAuditLogs: number;
  nodeVersion: string;
  checkedAt: number;
}

export interface AdminAuditLogItem {
  id: string;
  adminId: string;
  action: string;
  targetId: string;
  summary: string;
  createdAt: number;
}

export interface AdminSettingsData {
  maintenanceMode: boolean;
  registrationEnabled: boolean;
  uploadsEnabled: boolean;
  paymentsEnabled: boolean;
  sharingEnabled: boolean;
  publicLinksEnabled: boolean;
  ipStrictOneAccountPerIp: boolean;
  maxFileSizeMB: number;
  maxConcurrentUploads: number;
  gracePeriodDays: number;
  receiverNumber: string;
  paymentInstructions: string;
}

export function fmtDateTime(ms?: number): string {
  if (!ms) return '—';
  try {
    return new Date(ms).toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function fmtUptime(sec: number): string {
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s}s`;
}

export function statusTextClass(status: string): string {
  switch (status) {
    case 'active':
    case 'approved':
    case 'resolved':
    case 'accepted':
    case 'completed':
      return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    case 'suspended':
    case 'rejected':
    case 'revoked':
    case 'failed':
    case 'critical':
    case 'emergency':
    case 'urgent':
    case 'high':
      return 'text-red-700 bg-red-50 border-red-200';
    case 'pending':
    case 'needs_info':
    case 'in_progress':
    case 'escalated':
    case 'warning':
    case 'medium':
      return 'text-amber-800 bg-amber-50 border-amber-200';
    default:
      return 'text-slate-700 bg-slate-50 border-slate-200';
  }
}

export function csvCell(v: unknown): string {
  const str = String(v ?? '').replace(/"/g, '""');
  return `"${str}"`;
}
