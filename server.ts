import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createServer as createViteServer } from 'vite';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { CountryCode, parsePhoneNumberFromString } from 'libphonenumber-js';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Load Firebase project ID safely
const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
let firebaseProjectId = process.env.GOOGLE_CLOUD_PROJECT || '';
if (fs.existsSync(firebaseConfigPath)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8'));
    if (parsed && typeof parsed.projectId === 'string') {
      firebaseProjectId = parsed.projectId;
    }
  } catch (err) {
    console.error('Failed to read firebase-applet-config.json:', err);
  }
}

const adminApp = getApps().length
  ? getApp()
  : initializeApp(firebaseProjectId ? { projectId: firebaseProjectId } : undefined);
const adminAuth = getAuth(adminApp);

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'cribebase@gmail.com').toLowerCase();
const ADMIN_PHONE_SECRET = (process.env.ADMIN_PHONE || '').replace(/\s|-/g, '');
const ADMIN_PIN_SECRET = (process.env.ADMIN_PIN || '').trim();
const TOKEN_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const IP_SALT = process.env.IP_HASH_SALT || crypto.createHash('sha256').update(TOKEN_SECRET + ':ip').digest('hex');

const CHUNK_SIZE_BYTES = 2 * 1024 * 1024;
const DEFAULT_MAX_FILE_BYTES = 5 * 1024 * 1024 * 1024;
const FREE_QUOTA_BYTES = 5 * 1024 * 1024 * 1024;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const APPROVAL_TTL_MS = 15 * 60 * 1000;

const ALLOWED_MIME_PREFIXES = [
  'video/',
  'audio/',
  'image/',
  'application/pdf',
  'text/',
  'application/zip',
  'application/x-zip-compressed',
  'application/x-rar-compressed',
  'application/vnd.rar',
  'application/msword',
  'application/vnd.openxmlformats-officedocument',
  'application/vnd.ms-excel',
  'application/vnd.ms-powerpoint',
  'application/json',
  'application/octet-stream',
];

// Private storage vault directories
const STORAGE_ROOT = path.resolve(process.cwd(), 'storage');
const VAULT_DIR = path.resolve(STORAGE_ROOT, 'vault');
const TEMP_DIR = path.resolve(STORAGE_ROOT, 'temp');
const STATE_DIR = path.resolve(STORAGE_ROOT, 'state');
const REGISTRY_PATH = path.resolve(STATE_DIR, 'registry.json');

for (const dir of [STORAGE_ROOT, VAULT_DIR, TEMP_DIR, STATE_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

function safeResolve(baseDir: string, ...segments: string[]): string {
  const cleaned = segments.map((s) => s.replace(/[^a-zA-Z0-9._-]/g, '_'));
  const resolved = path.resolve(baseDir, ...cleaned);
  if (resolved !== baseDir && !resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid storage path');
  }
  return resolved;
}

function isValidId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(value);
}

function normalizeBdPhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const digits = raw.replace(/\s|-/g, '');
  if (!/^01[3-9]\d{8}$/.test(digits)) return null;
  return digits;
}

function normalizeInternationalPhone(
  raw: unknown,
  defaultCountry: CountryCode = 'BD',
): { e164: string; legacyBd?: string } | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const safeCountry: CountryCode = /^[A-Z]{2}$/.test(String(defaultCountry || '')) ? defaultCountry : 'BD';
  const parsed = parsePhoneNumberFromString(trimmed, safeCountry);
  if (parsed && parsed.isValid()) {
    const e164 = parsed.number;
    const legacyBd = e164.startsWith('+8801') && e164.length === 14 ? `0${e164.slice(4)}` : undefined;
    return { e164, legacyBd };
  }
  // Fallback for legacy BD local numbers
  const bd = normalizeBdPhone(trimmed);
  if (bd) {
    return { e164: `+88${bd}`, legacyBd: bd };
  }
  return null;
}

function lookupPhoneDirectory(norm: { e164: string; legacyBd?: string }): { uid: string; phoneMasked: string; updatedAt: number } | null {
  const byE164 = registry.phoneDirectory[sha256Text(norm.e164)];
  if (byE164) return byE164;
  if (norm.legacyBd) {
    const byLegacy = registry.phoneDirectory[sha256Text(norm.legacyBd)];
    if (byLegacy) return byLegacy;
  }
  return null;
}

function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean) || clean.length > 200) return null;
  return clean;
}

function maskBdPhone(phone: string): string {
  if (phone.length < 5) return '****';
  if (phone.startsWith('+')) {
    return `${phone.slice(0, 4)}****${phone.slice(-3)}`;
  }
  return `${phone.slice(0, 2)}******${phone.slice(-3)}`;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}

function sha256Text(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function getClientIp(req: Request): string {
  const xf = req.headers['x-forwarded-for'];
  if (typeof xf === 'string' && xf.trim()) {
    return xf.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function hashIp(ip: string): string {
  return crypto.createHash('sha256').update(`${ip}:${IP_SALT}`).digest('hex').slice(0, 24);
}

function hashSecret(value: string, salt?: string): { salt: string; hash: string } {
  const useSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(value, useSalt, 64).toString('hex');
  return { salt: useSalt, hash: derived };
}

function verifySecretHash(value: string, salt: string, expectedHex: string): boolean {
  const derived = crypto.scryptSync(value, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function safeEqualText(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function generateRecoveryCodes(count = 8): { plain: string[]; hashed: Array<{ id: string; salt: string; hash: string; used: boolean; createdAt: number }> } {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const plain: string[] = [];
  const hashed: Array<{ id: string; salt: string; hash: string; used: boolean; createdAt: number }> = [];
  for (let i = 0; i < count; i++) {
    const bytes = crypto.randomBytes(12);
    let chars = '';
    for (let j = 0; j < 12; j++) {
      chars += alphabet[bytes[j] % alphabet.length];
    }
    const formatted = `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
    const normalized = formatted.replace(/-/g, '');
    const h = hashSecret(normalized);
    plain.push(formatted);
    hashed.push({
      id: `rc_${crypto.randomBytes(6).toString('hex')}`,
      salt: h.salt,
      hash: h.hash,
      used: false,
      createdAt: Date.now(),
    });
  }
  return { plain, hashed };
}

function sanitizeDownloadFilename(name: string): string {
  return name.replace(/[\r\n"\\/:*?<>|]+/g, '_').slice(0, 180) || 'download';
}

function parseUserAgent(ua: string): { deviceName: string; browser: string; os: string } {
  const os = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad/i.test(ua)
      ? 'iOS'
      : /Windows/i.test(ua)
        ? 'Windows'
        : /Mac/i.test(ua)
          ? 'macOS'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'Web';
  const browser = /Edg/i.test(ua)
    ? 'Edge'
    : /Chrome/i.test(ua)
      ? 'Chrome'
      : /Firefox/i.test(ua)
        ? 'Firefox'
        : /Safari/i.test(ua)
          ? 'Safari'
          : 'Browser';
  return { deviceName: `${browser} on ${os}`, browser, os };
}

// ------------------------------------------------------------------
// Registry Types
// ------------------------------------------------------------------
interface ServerFileRecord {
  fileId: string;
  ownerId: string;
  folderId: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  fileType: string;
  duration?: number;
  resolution?: string;
  sha256: string;
  storageRelPath: string;
  starred?: boolean;
  trashed?: boolean;
  createdAt: number;
  updatedAt?: number;
}

interface ServerFolderRecord {
  id: string;
  ownerId: string;
  name: string;
  parentFolderId: string;
  starred: boolean;
  trashed: boolean;
  createdAt: number;
  updatedAt: number;
}

interface ServerUploadSession {
  uploadId: string;
  fileId: string;
  ownerId: string;
  folderId: string;
  fileName: string;
  mimeType: string;
  expectedSize: number;
  chunkSize: number;
  totalChunks: number;
  uploadedChunks: number[];
  uploadedBytes: number;
  status: 'active' | 'completed' | 'cancelled' | 'failed';
  createdAt: number;
  updatedAt: number;
}

interface ServerShareEdge {
  shareId: string;
  ownerId: string;
  ownerName?: string;
  recipientId: string;
  recipientMasked: string;
  resourceId: string;
  resourceName: string;
  resourceType: 'file' | 'folder';
  resourceMimeType?: string;
  resourceFileType?: string;
  resourceFileSize?: number;
  permission: 'viewer' | 'commenter' | 'editor';
  status: 'pending' | 'accepted' | 'declined' | 'revoked';
  expiresAt?: number;
  createdAt: number;
  updatedAt: number;
}

interface ServerRecoveryCode {
  id: string;
  salt: string;
  hash: string;
  used: boolean;
  createdAt: number;
  usedAt?: number;
}

interface ServerAccount {
  uid: string;
  authMode: 'manual' | 'google' | 'admin';
  displayName: string;
  email?: string;
  emailHash?: string;
  emailMasked?: string;
  phoneHash?: string;
  phoneMasked?: string;
  planId: 'free' | 'basic_20' | 'pro_30';
  quotaBytes: number;
  subscriptionStatus?: 'active' | 'pending' | 'expired' | 'cancelled';
  subscriptionStartsAt?: number;
  subscriptionExpiresAt?: number;
  accountStatus: 'active' | 'suspended';
  isAdmin: boolean;
  countryCode?: string;
  locale?: string;
  timezone?: string;
  preferredCurrency?: string;
  initialIpHash?: string;
  createdAt: number;
  updatedAt: number;
}

interface ServerUserSecurity {
  uid: string;
  phoneHash?: string;
  phoneMasked?: string;
  emailHash?: string;
  emailMasked?: string;
  pinSalt?: string;
  pinHash?: string;
  failedAttempts: number;
  lockUntil: number;
  singleDeviceEnabled: boolean;
  deviceApprovalEnabled: boolean;
  ipRiskProtectionEnabled: boolean;
  loginNotificationsEnabled: boolean;
  initialIpHash?: string;
  recoveryCodes: ServerRecoveryCode[];
  updatedAt: number;
}

interface ServerDeviceRecord {
  deviceId: string;
  uid: string;
  deviceName: string;
  browser: string;
  os: string;
  ipHash: string;
  trusted: boolean;
  status: 'active' | 'revoked';
  firstSeenAt: number;
  lastActiveAt: number;
}

interface ServerSessionRecord {
  sessionId: string;
  uid: string;
  deviceId: string;
  isAdmin: boolean;
  authMode: 'manual' | 'google' | 'admin';
  email: string;
  ipHash: string;
  status: 'active' | 'revoked';
  revokedReason?: string;
  createdAt: number;
  expiresAt: number;
  revokedAt?: number;
}

interface ServerDeviceApproval {
  approvalId: string;
  pollTokenHash: string;
  uid: string;
  deviceId: string;
  deviceName: string;
  browser: string;
  os: string;
  ipHash: string;
  riskReason: string;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  requestedAt: number;
  expiresAt: number;
  reviewedAt?: number;
  issuedSessionToken?: string;
}

interface ServerLoginHistoryItem {
  id: string;
  uid: string;
  deviceName: string;
  ipHashShort: string;
  status: 'success' | 'failed' | 'pending_approval' | 'rejected' | 'revoked' | 'recovered';
  riskLevel: 'low' | 'medium' | 'high';
  detail: string;
  createdAt: number;
}

interface ServerNotification {
  id: string;
  recipientId: string;
  type: 'share' | 'payment' | 'security' | 'storage' | 'announcement' | 'support';
  title: string;
  message: string;
  read: boolean;
  createdAt: number;
}

interface ServerPaymentApp {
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
  createdAt: number;
  updatedAt: number;
}

interface ServerSupportTicket {
  id: string;
  ownerId: string;
  fullName: string;
  phone?: string;
  email: string;
  category: string;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  subject: string;
  description: string;
  status: 'open' | 'in_progress' | 'escalated' | 'resolved';
  adminReply?: string;
  internalNote?: string;
  createdAt: number;
  updatedAt: number;
}

type RestrictionType =
  | 'suspended'
  | 'login_restricted'
  | 'upload_restricted'
  | 'sharing_restricted'
  | 'new_session_restricted';

interface ServerUserRestriction {
  id: string;
  uid: string;
  type: RestrictionType;
  reason: string;
  active: boolean;
  createdBy: string;
  createdAt: number;
  expiresAt?: number;
  releasedBy?: string;
  releasedAt?: number;
  releaseNote?: string;
}

interface ServerIpSecurity {
  ipHash: string;
  ipMasked: string;
  associatedUids: string[];
  firstSeenAt: number;
  lastSeenAt: number;
  loginAttempts: number;
  failedAttempts: number;
  riskLevel: 'low' | 'medium' | 'high';
  flagged: boolean;
  flagReason?: string;
}

interface ServerIpListEntry {
  id: string;
  ipHash: string;
  ipMasked: string;
  reason: string;
  createdBy: string;
  createdAt: number;
  expiresAt?: number;
  active: boolean;
}

interface ServerSubscriptionHistory {
  id: string;
  uid: string;
  action: 'upgrade' | 'downgrade' | 'extend' | 'activate' | 'cancel' | 'renew' | 'assign_free' | 'custom_quota' | 'payment_approved';
  previousPlan: string;
  newPlan: string;
  previousQuotaBytes: number;
  newQuotaBytes: number;
  reason: string;
  adminId: string;
  paymentId?: string;
  createdAt: number;
}

interface ServerAnnouncement {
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

interface ServerSystemIncident {
  id: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  detail: string;
  status: 'open' | 'resolved';
  createdAt: number;
  resolvedBy?: string;
  resolvedAt?: number;
}

interface ServerAdminAuditLog {
  id: string;
  adminId: string;
  action: string;
  targetId: string;
  summary: string;
  createdAt: number;
}

interface ServerSiteContent {
  heroHeadline: string;
  heroSubheadline: string;
  billingPeriodLabel: string;
  aboutMission: string;
  aboutVision: string;
  creatorCredit: string;
  supportEmail: string;
  supportWhatsapp: string;
  internationalPaymentsNote: string;
  maintenanceNotice: string;
  faqs: Array<{ q: string; a: string }>;
  updatedAt: number;
}

interface ServerContactMessage {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  category: string;
  subject: string;
  message: string;
  ipHashShort: string;
  status: 'new' | 'reviewed' | 'resolved';
  createdAt: number;
}

interface ServerSettings {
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

interface ServerRegistry {
  files: Record<string, ServerFileRecord>;
  folders: Record<string, ServerFolderRecord>;
  uploads: Record<string, ServerUploadSession>;
  shares: Record<string, ServerShareEdge>;
  phoneDirectory: Record<string, { uid: string; phoneMasked: string; updatedAt: number }>;
  emailDirectory: Record<string, { uid: string; emailMasked: string; updatedAt: number }>;
  accounts: Record<string, ServerAccount>;
  userSecurity: Record<string, ServerUserSecurity>;
  devices: Record<string, ServerDeviceRecord>;
  sessions: Record<string, ServerSessionRecord>;
  deviceApprovals: Record<string, ServerDeviceApproval>;
  loginHistory: ServerLoginHistoryItem[];
  ipRegistrations: Record<string, { uids: string[]; lastAt: number }>;
  ipSecurity: Record<string, ServerIpSecurity>;
  ipAllowlist: Record<string, ServerIpListEntry>;
  ipBlocklist: Record<string, ServerIpListEntry>;
  userRestrictions: ServerUserRestriction[];
  subscriptionHistory: ServerSubscriptionHistory[];
  paymentTransactions: Record<string, { id: string; applicationId: string; ownerId: string; planId: string; amountBDT: number; method: string; approvedBy: string; createdAt: number }>;
  announcements: ServerAnnouncement[];
  systemIncidents: ServerSystemIncident[];
  notifications: ServerNotification[];
  payments: ServerPaymentApp[];
  tickets: ServerSupportTicket[];
  storageEvents: Array<{ id: string; ownerId: string; fileId?: string; eventType: string; deltaBytes: number; note: string; createdAt: number }>;
  knownQuotas: Record<string, number>;
  settings: ServerSettings;
  siteContent: ServerSiteContent;
  contactMessages: ServerContactMessage[];
  adminAuditLogs: ServerAdminAuditLog[];
}

function defaultSiteContent(): ServerSiteContent {
  return {
    heroHeadline: 'Your Digital World. Organized. Protected. Accessible Anywhere.',
    heroSubheadline:
      'ACNOBASE is a modern cloud storage platform designed to help individuals securely store, organize, access, and share their digital files from anywhere in the world.',
    billingPeriodLabel: 'Monthly (30 days)',
    aboutMission:
      'ACNOBASE is a cloud storage platform built to make digital file management simple, accessible, and organized. Our goal is to provide people with a dependable place to store, manage, and share their digital content across devices and locations.',
    aboutVision:
      'To serve individuals and creators worldwide with clear privacy commitments, transparent storage quotas, international phone and email sign-in, and dependable resumable uploads even on slower mobile networks.',
    creatorCredit: 'THATA',
    supportEmail: 'rhrfcb@gmail.com',
    supportWhatsapp: '+8801983663673',
    internationalPaymentsNote:
      'Bangladesh mobile financial services (bKash, Nagad, Rocket, PathaoPay, CellFin, Muktopay, TallyPay) are active today. International card and multi-currency gateways are planned and will be enabled without altering existing accounts.',
    maintenanceNotice: '',
    faqs: [
      {
        q: 'What is included in the Free plan?',
        a: 'Every account receives 5 GB of private storage with folder organization, resumable uploads, PDF/video/audio previews, file sharing, device management, and 8 single-use PIN recovery codes.',
      },
      {
        q: 'Can I register from outside Bangladesh?',
        a: 'Yes. ACNOBASE accepts international email addresses, Google Sign-In, and international phone numbers validated in standard E.164 format across more than 100 countries.',
      },
      {
        q: 'What happens to my files if a subscription expires or is downgraded?',
        a: 'ACNOBASE never silently deletes existing user files on expiry or downgrade. If your stored bytes exceed your available quota, new uploads are paused until you renew, upgrade, or free up space.',
      },
      {
        q: 'How are manual payments verified?',
        a: 'After you submit your sender number, amount, and transaction ID, an authorized billing administrator verifies the transaction independently before activating your plan. Duplicate transaction IDs are rejected automatically.',
      },
      {
        q: 'Can administrators browse my private documents?',
        a: 'No routine file browsing is built into the ACNOBASE Admin Control Center. Administrators manage operational metadata, quotas, subscriptions, abuse flags, and security logs only.',
      },
      {
        q: 'Does ACNOBASE currently use end-to-end zero-knowledge encryption?',
        a: 'Not yet. Today, ACNOBASE protects files using HTTPS encryption in transit, server-confined storage, strict role/owner access controls, and short-lived signed preview tokens. True client-side end-to-end encryption is on the future roadmap.',
      },
    ],
    updatedAt: Date.now(),
  };
}

function defaultRegistry(): ServerRegistry {
  return {
    files: {},
    folders: {},
    uploads: {},
    shares: {},
    phoneDirectory: {},
    emailDirectory: {},
    accounts: {},
    userSecurity: {},
    devices: {},
    sessions: {},
    deviceApprovals: {},
    loginHistory: [],
    ipRegistrations: {},
    ipSecurity: {},
    ipAllowlist: {},
    ipBlocklist: {},
    userRestrictions: [],
    subscriptionHistory: [],
    paymentTransactions: {},
    announcements: [],
    systemIncidents: [],
    notifications: [],
    payments: [],
    tickets: [],
    storageEvents: [],
    knownQuotas: {},
    settings: {
      maintenanceMode: false,
      registrationEnabled: true,
      uploadsEnabled: true,
      paymentsEnabled: true,
      sharingEnabled: true,
      publicLinksEnabled: false,
      ipStrictOneAccountPerIp: true,
      maxFileSizeMB: 10240,
      maxConcurrentUploads: 4,
      gracePeriodDays: 3,
      receiverNumber: '01983663673',
      paymentInstructions:
        'Send the exact BDT amount via Send Money / Payment to the receiver number below, then submit your sender number and transaction ID for verification.',
    },
    siteContent: defaultSiteContent(),
    contactMessages: [],
    adminAuditLogs: [],
  };
}

let registry: ServerRegistry = defaultRegistry();

function loadRegistry(): void {
  if (!fs.existsSync(REGISTRY_PATH)) {
    saveRegistry();
    return;
  }
  try {
    const raw = fs.readFileSync(REGISTRY_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    registry = {
      ...defaultRegistry(),
      ...parsed,
      settings: { ...defaultRegistry().settings, ...(parsed.settings || {}) },
      siteContent: { ...defaultSiteContent(), ...(parsed.siteContent || {}) },
      contactMessages: Array.isArray(parsed.contactMessages) ? parsed.contactMessages : [],
    };
  } catch (err) {
    console.error('Failed to load registry, starting fresh:', err);
    registry = defaultRegistry();
  }
}

let savePending = false;
function saveRegistry(): void {
  if (savePending) return;
  savePending = true;
  try {
    const tmpPath = `${REGISTRY_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(registry, null, 2), 'utf8');
    fs.renameSync(tmpPath, REGISTRY_PATH);
  } finally {
    savePending = false;
  }
}

loadRegistry();

function pushLoginEvent(item: Omit<ServerLoginHistoryItem, 'id' | 'createdAt'>): void {
  registry.loginHistory.unshift({
    id: `lh_${crypto.randomBytes(6).toString('hex')}`,
    createdAt: Date.now(),
    ...item,
  });
  if (registry.loginHistory.length > 500) registry.loginHistory.length = 500;
}

function pushNotification(recipientId: string, type: ServerNotification['type'], title: string, message: string): void {
  registry.notifications.unshift({
    id: `nt_${crypto.randomBytes(6).toString('hex')}`,
    recipientId,
    type,
    title: title.slice(0, 160),
    message: message.slice(0, 500),
    read: false,
    createdAt: Date.now(),
  });
  if (registry.notifications.length > 500) registry.notifications.length = 500;
}

function ensureSecurityRecord(uid: string): ServerUserSecurity {
  if (!registry.userSecurity[uid]) {
    registry.userSecurity[uid] = {
      uid,
      failedAttempts: 0,
      lockUntil: 0,
      singleDeviceEnabled: true,
      deviceApprovalEnabled: false,
      ipRiskProtectionEnabled: true,
      loginNotificationsEnabled: true,
      recoveryCodes: [],
      updatedAt: Date.now(),
    };
  }
  return registry.userSecurity[uid];
}

// Rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) return false;
  bucket.count += 1;
  return true;
}

// HMAC session token signing for manual/admin sessions (in-memory on client, never localStorage)
function signSessionToken(sessionId: string, uid: string): string {
  const payload = Buffer.from(JSON.stringify({ sid: sessionId, uid })).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `acb_${payload}.${sig}`;
}

function verifySessionToken(rawToken: string): { sessionId: string; uid: string } | null {
  if (!rawToken.startsWith('acb_')) return null;
  const body = rawToken.slice(4);
  const parts = body.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  if (!safeEqualText(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!isValidId(parsed.sid) || !isValidId(parsed.uid)) return null;
    return { sessionId: parsed.sid, uid: parsed.uid };
  } catch {
    return null;
  }
}

function createServerSession(
  uid: string,
  deviceId: string,
  req: Request,
  isAdmin: boolean,
  authMode: 'manual' | 'google' | 'admin',
  email: string,
): { token: string; session: ServerSessionRecord } {
  const sec = ensureSecurityRecord(uid);
  const ipHash = hashIp(getClientIp(req));
  const ua = parseUserAgent(req.headers['user-agent'] || '');

  // Single-device policy for normal users (admins exempt!)
  if (!isAdmin && sec.singleDeviceEnabled) {
    let revokedCount = 0;
    for (const s of Object.values(registry.sessions)) {
      if (s.uid === uid && s.status === 'active') {
        s.status = 'revoked';
        s.revokedReason = 'new_device_login';
        s.revokedAt = Date.now();
        revokedCount += 1;
      }
    }
    if (revokedCount > 0 && sec.loginNotificationsEnabled) {
      pushNotification(
        uid,
        'security',
        'Previous session signed out',
        `A new sign-in from ${ua.deviceName} replaced your earlier active session.`,
      );
    }
  }

  const devKey = `${uid}__${deviceId}`;
  const existingDev = registry.devices[devKey];
  registry.devices[devKey] = {
    deviceId,
    uid,
    deviceName: ua.deviceName,
    browser: ua.browser,
    os: ua.os,
    ipHash,
    trusted: true,
    status: 'active',
    firstSeenAt: existingDev?.firstSeenAt || Date.now(),
    lastActiveAt: Date.now(),
  };

  const sessionId = `ses_${crypto.randomBytes(14).toString('hex')}`;
  const session: ServerSessionRecord = {
    sessionId,
    uid,
    deviceId,
    isAdmin,
    authMode,
    email,
    ipHash,
    status: 'active',
    createdAt: Date.now(),
    expiresAt: Date.now() + SESSION_TTL_MS,
  };
  registry.sessions[sessionId] = session;
  saveRegistry();
  return { token: signSessionToken(sessionId, uid), session };
}

// HMAC-signed short-lived access tokens for video range streaming & PDF inline preview
function signStreamToken(fileId: string, uid: string, mode: 'stream' | 'download', ttlSec = 900): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  const payload = Buffer.from(JSON.stringify({ fileId, uid, mode, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyStreamToken(token: string): { fileId: string; uid: string; mode: 'stream' | 'download' } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  if (!safeEqualText(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    if (!isValidId(parsed.fileId) || !isValidId(parsed.uid)) return null;
    return {
      fileId: parsed.fileId,
      uid: parsed.uid,
      mode: parsed.mode === 'download' ? 'download' : 'stream',
    };
  } catch {
    return null;
  }
}

interface AuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  isAdmin: boolean;
  authMode: 'google' | 'manual' | 'admin';
  sessionId?: string;
}

interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
}

async function verifyBearerToken(req: Request): Promise<{ user: AuthUser | null; revoked?: boolean }> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return { user: null };
  const token = header.slice('Bearer '.length).trim();
  if (!token) return { user: null };

  // 1. Check custom ACNOBASE session token (manual phone/email + PIN or secret-based admin)
  if (token.startsWith('acb_')) {
    const parsed = verifySessionToken(token);
    if (!parsed) return { user: null };
    const ses = registry.sessions[parsed.sessionId];
    if (!ses || ses.uid !== parsed.uid) return { user: null };
    if (ses.status === 'revoked') return { user: null, revoked: true };
    if (ses.expiresAt < Date.now()) return { user: null };
    const dev = registry.devices[`${ses.uid}__${ses.deviceId}`];
    if (dev) dev.lastActiveAt = Date.now();
    return {
      user: {
        uid: ses.uid,
        email: ses.email || '',
        emailVerified: true,
        isAdmin: ses.isAdmin,
        authMode: ses.authMode,
        sessionId: ses.sessionId,
      },
    };
  }

  // 2. Otherwise verify Firebase ID Token (Google Sign-In)
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email || '').toLowerCase();
    const emailVerified = Boolean(decoded.email_verified);
    return {
      user: {
        uid: decoded.uid,
        email,
        emailVerified,
        isAdmin: emailVerified && email === ADMIN_EMAIL,
        authMode: 'google',
      },
    };
  } catch {
    return { user: null };
  }
}

function maskIp(ip: string): string {
  const clean = (ip || 'unknown').replace(/^::ffff:/, '');
  if (clean.includes('.')) {
    const parts = clean.split('.');
    if (parts.length === 4) return `${parts[0]}.${parts[1]}.***.${parts[3]}`;
  }
  if (clean.includes(':')) {
    const parts = clean.split(':');
    return `${parts.slice(0, 2).join(':')}:****:${parts.slice(-1)[0]}`;
  }
  return 'masked';
}

function isIpAllowlisted(ipHash: string): boolean {
  const now = Date.now();
  return Object.values(registry.ipAllowlist).some(
    (e) => e.active && e.ipHash === ipHash && (!e.expiresAt || e.expiresAt > now),
  );
}

function isIpBlocked(ipHash: string): ServerIpListEntry | null {
  if (isIpAllowlisted(ipHash)) return null;
  const now = Date.now();
  const hit = Object.values(registry.ipBlocklist).find(
    (e) => e.active && e.ipHash === ipHash && (!e.expiresAt || e.expiresAt > now),
  );
  return hit || null;
}

function recordIpActivity(ipHash: string, ipRaw: string, uid: string | null, failed: boolean): void {
  const now = Date.now();
  const existing = registry.ipSecurity[ipHash];
  const assoc = new Set(existing?.associatedUids || []);
  if (uid) assoc.add(uid);
  const failedCount = (existing?.failedAttempts || 0) + (failed ? 1 : 0);
  const loginAttempts = (existing?.loginAttempts || 0) + 1;
  const riskLevel: 'low' | 'medium' | 'high' =
    existing?.flagged || failedCount >= 8 || assoc.size >= 4
      ? 'high'
      : failedCount >= 4 || assoc.size >= 2
        ? 'medium'
        : 'low';
  registry.ipSecurity[ipHash] = {
    ipHash,
    ipMasked: existing?.ipMasked || maskIp(ipRaw),
    associatedUids: Array.from(assoc).slice(0, 50),
    firstSeenAt: existing?.firstSeenAt || now,
    lastSeenAt: now,
    loginAttempts,
    failedAttempts: failedCount,
    riskLevel,
    flagged: existing?.flagged || false,
    flagReason: existing?.flagReason,
  };
}

function hasActiveRestriction(uid: string, type: RestrictionType): ServerUserRestriction | null {
  const now = Date.now();
  const hit = registry.userRestrictions.find(
    (r) => r.uid === uid && r.active && r.type === type && (!r.expiresAt || r.expiresAt > now),
  );
  return hit || null;
}

function writeAuditLog(adminId: string, action: string, targetId: string, summary: string): void {
  registry.adminAuditLogs.unshift({
    id: `al_${crypto.randomBytes(6).toString('hex')}`,
    adminId,
    action: action.slice(0, 100),
    targetId: String(targetId || 'global').slice(0, 128),
    summary: summary.slice(0, 400),
    createdAt: Date.now(),
  });
  if (registry.adminAuditLogs.length > 2000) {
    registry.adminAuditLogs = registry.adminAuditLogs.slice(0, 2000);
  }
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const { user, revoked } = await verifyBearerToken(req);
  if (revoked) {
    res.status(401).json({
      error: 'Your account was signed in on another device, so this session was automatically logged out.',
      code: 'SESSION_REVOKED',
    });
    return;
  }
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in again.' });
    return;
  }
  if (!user.isAdmin) {
    const acc = registry.accounts[user.uid];
    if (acc?.accountStatus === 'suspended' || hasActiveRestriction(user.uid, 'suspended')) {
      res.status(403).json({ error: 'Your account is currently suspended. Contact ACNOBASE support.' });
      return;
    }
    if (registry.settings.maintenanceMode) {
      res.status(503).json({ error: 'ACNOBASE is temporarily in maintenance mode. Please try again shortly.' });
      return;
    }
  }
  if (!registry.accounts[user.uid]) {
    const now = Date.now();
    registry.accounts[user.uid] = {
      uid: user.uid,
      authMode: user.authMode,
      displayName: user.email ? user.email.split('@')[0] : user.uid,
      email: user.email || '',
      planId: 'free',
      quotaBytes: registry.knownQuotas[user.uid] || FREE_QUOTA_BYTES,
      subscriptionStatus: 'active',
      accountStatus: 'active',
      isAdmin: user.isAdmin,
      createdAt: now,
      updatedAt: now,
    };
    saveRegistry();
  }
  req.authUser = user;
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || !req.authUser.isAdmin) {
    res.status(403).json({ error: 'Administrator authorization required.' });
    return;
  }
  next();
}

function canAccessFile(uid: string, fileId: string): boolean {
  const record = registry.files[fileId];
  if (!record) return false;
  if (record.ownerId === uid) return true;
  const now = Date.now();
  const direct = registry.shares[`${fileId}__${uid}`];
  if (
    direct &&
    direct.status === 'accepted' &&
    direct.recipientId === uid &&
    (!direct.expiresAt || direct.expiresAt > now)
  ) {
    return true;
  }
  if (record.folderId && record.folderId !== 'root') {
    const folderShare = registry.shares[`${record.folderId}__${uid}`];
    if (
      folderShare &&
      folderShare.status === 'accepted' &&
      folderShare.recipientId === uid &&
      (!folderShare.expiresAt || folderShare.expiresAt > now)
    ) {
      return true;
    }
  }
  return false;
}

function getUserDiskUsageBytes(uid: string): { usedBytes: number; fileCount: number } {
  let usedBytes = 0;
  let fileCount = 0;
  for (const record of Object.values(registry.files)) {
    if (record.ownerId === uid) {
      usedBytes += record.fileSize;
      fileCount += 1;
    }
  }
  return { usedBytes, fileCount };
}

function getActiveReservedBytes(uid: string): number {
  let reserved = 0;
  for (const session of Object.values(registry.uploads)) {
    if (session.ownerId === uid && session.status === 'active') {
      reserved += Math.max(0, session.expectedSize - session.uploadedBytes);
    }
  }
  return reserved;
}

function isAllowedMime(mime: string): boolean {
  const normalized = mime.toLowerCase().trim();
  if (!normalized) return true;
  return ALLOWED_MIME_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

function detectFileType(mime: string, name: string): string {
  const m = (mime || '').toLowerCase();
  const ext = name.toLowerCase().split('.').pop() || '';
  if (m.startsWith('video/') || ['mp4', 'mov', 'mkv', 'avi', 'webm', 'm4v'].includes(ext)) return 'video';
  if (m === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (m.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'].includes(ext)) return 'image';
  if (m.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac'].includes(ext)) return 'audio';
  if (m.includes('zip') || m.includes('rar') || ['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return 'archive';
  if (
    m.includes('word') ||
    m.includes('excel') ||
    m.includes('powerpoint') ||
    m.startsWith('text/') ||
    ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv', 'md', 'json'].includes(ext)
  ) {
    return 'document';
  }
  return 'other';
}

async function createApp(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'ACNOBASE',
      uptimeSec: Math.round(process.uptime()),
      storageReady: fs.existsSync(VAULT_DIR),
    });
  });

  const jsonParser = express.json({ limit: '1mb' });

  // ------------------------------------------------------------------
  // Manual Account Registration (Phone or Gmail + 5-digit PIN + Recovery Codes)
  // ------------------------------------------------------------------
  app.post('/api/auth/register', jsonParser, (req, res) => {
    const ip = getClientIp(req);
    const ipHash = hashIp(ip);
    if (!checkRateLimit(`reg_${ipHash}`, 8, 60_000)) {
      res.status(429).json({ error: 'Too many registration attempts. Please wait a minute.' });
      return;
    }

    const { mode, identifier, displayName, pin, confirmPin, deviceId, countryCode, locale, timezone, preferredCurrency } = req.body || {};
    if (mode !== 'phone' && mode !== 'email') {
      res.status(400).json({ error: 'Choose phone number or email registration.' });
      return;
    }
    const cleanName = typeof displayName === 'string' && displayName.trim() ? displayName.trim().slice(0, 120) : 'ACNOBASE User';
    if (typeof pin !== 'string' || !/^\d{5}$/.test(pin)) {
      res.status(400).json({ error: 'PIN must be exactly 5 numeric digits.' });
      return;
    }
    if (pin !== confirmPin) {
      res.status(400).json({ error: 'PIN and confirmation do not match.' });
      return;
    }

    if (!registry.settings.registrationEnabled) {
      res.status(403).json({ error: 'New account registrations are temporarily paused by administrators.' });
      return;
    }
    const blockedIp = isIpBlocked(ipHash);
    if (blockedIp) {
      res.status(403).json({ error: `Registration temporarily restricted from this network.${blockedIp.reason ? ` Reason: ${blockedIp.reason}` : ''}` });
      return;
    }
    recordIpActivity(ipHash, ip, null, false);

    // Strict per-IP restriction for normal users (configurable by admin, admins exempt)
    const ipRec = registry.ipRegistrations[ipHash] || { uids: [], lastAt: 0 };
    if (registry.settings.ipStrictOneAccountPerIp && !isIpAllowlisted(ipHash) && ipRec.uids.length >= 1) {
      res.status(403).json({
        error: 'An ACNOBASE account has already been created from this network IP address. Sign in to your existing account or contact support if you share this network.',
      });
      return;
    }

    let phoneHash: string | undefined;
    let phoneMasked: string | undefined;
    let emailClean: string | undefined;
    let emailHash: string | undefined;
    let emailMasked: string | undefined;

    if (mode === 'phone') {
      const normalized = normalizeInternationalPhone(identifier, countryCode as CountryCode);
      if (!normalized) {
        res.status(400).json({ error: 'Enter a valid international phone number including your country code.' });
        return;
      }
      if (lookupPhoneDirectory(normalized)) {
        res.status(409).json({ error: 'An account already exists with this phone number.' });
        return;
      }
      phoneHash = sha256Text(normalized.e164);
      phoneMasked = maskBdPhone(normalized.e164);
    } else {
      const normalized = normalizeEmail(identifier);
      if (!normalized) {
        res.status(400).json({ error: 'Enter a valid email address.' });
        return;
      }
      emailClean = normalized;
      emailHash = sha256Text(normalized);
      if (registry.emailDirectory[emailHash]) {
        res.status(409).json({ error: 'An account already exists with this email address.' });
        return;
      }
      emailMasked = maskEmail(normalized);
    }

    const uid = `usr_${crypto.randomBytes(10).toString('hex')}`;
    const pinHashed = hashSecret(pin);
    const { plain: recoveryCodesPlain, hashed: recoveryCodesHashed } = generateRecoveryCodes(8);
    const now = Date.now();

    registry.accounts[uid] = {
      uid,
      authMode: 'manual',
      displayName: cleanName,
      email: emailClean,
      emailHash,
      emailMasked,
      phoneHash,
      phoneMasked,
      planId: 'free',
      quotaBytes: FREE_QUOTA_BYTES,
      accountStatus: 'active',
      isAdmin: false,
      countryCode: typeof countryCode === 'string' && /^[A-Z]{2}$/.test(countryCode) ? countryCode : undefined,
      locale: typeof locale === 'string' ? locale.slice(0, 32) : undefined,
      timezone: typeof timezone === 'string' ? timezone.slice(0, 64) : undefined,
      preferredCurrency: typeof preferredCurrency === 'string' ? preferredCurrency.slice(0, 8) : undefined,
      initialIpHash: ipHash,
      createdAt: now,
      updatedAt: now,
    };

    registry.userSecurity[uid] = {
      uid,
      phoneHash,
      phoneMasked,
      emailHash,
      emailMasked,
      pinSalt: pinHashed.salt,
      pinHash: pinHashed.hash,
      failedAttempts: 0,
      lockUntil: 0,
      singleDeviceEnabled: true,
      deviceApprovalEnabled: false,
      ipRiskProtectionEnabled: true,
      loginNotificationsEnabled: true,
      initialIpHash: ipHash,
      recoveryCodes: recoveryCodesHashed,
      updatedAt: now,
    };

    if (phoneHash && phoneMasked) {
      registry.phoneDirectory[phoneHash] = { uid, phoneMasked, updatedAt: now };
    }
    if (emailHash && emailMasked) {
      registry.emailDirectory[emailHash] = { uid, emailMasked, updatedAt: now };
    }

    registry.ipRegistrations[ipHash] = {
      uids: [...ipRec.uids, uid],
      lastAt: now,
    };
    registry.knownQuotas[uid] = FREE_QUOTA_BYTES;

    const cleanDevId = isValidId(deviceId) ? deviceId : `dev_${crypto.randomBytes(6).toString('hex')}`;
    const { token } = createServerSession(uid, cleanDevId, req, false, 'manual', emailClean || '');

    const ua = parseUserAgent(req.headers['user-agent'] || '');
    pushLoginEvent({
      uid,
      deviceName: ua.deviceName,
      ipHashShort: ipHash.slice(0, 8),
      status: 'success',
      riskLevel: 'low',
      detail: `Account created via ${mode}`,
    });
    pushNotification(
      uid,
      'security',
      'Welcome to ACNOBASE',
      'Your 5 GB private storage is ready. Store your 8 recovery codes in a safe place.',
    );
    saveRegistry();

    res.status(201).json({
      token,
      user: {
        uid,
        displayName: cleanName,
        email: emailClean || '',
        phoneMasked: phoneMasked || '',
        emailMasked: emailMasked || '',
        isAdmin: false,
        authMode: 'manual',
        planId: 'free',
        quotaBytes: FREE_QUOTA_BYTES,
      },
      recoveryCodes: recoveryCodesPlain,
    });
  });

  // ------------------------------------------------------------------
  // Manual Sign In (Phone or Gmail + 5-digit PIN; secret-env Admin supported)
  // ------------------------------------------------------------------
  app.post('/api/auth/login', jsonParser, (req, res) => {
    const ip = getClientIp(req);
    const ipHash = hashIp(ip);
    if (!checkRateLimit(`login_${ipHash}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a minute.' });
      return;
    }

    const { identifier, pin, deviceId } = req.body || {};
    if (typeof identifier !== 'string' || !identifier.trim() || typeof pin !== 'string' || !/^\d{5}$/.test(pin)) {
      res.status(400).json({ error: 'Enter your registered phone number or Gmail and your 5-digit PIN.' });
      return;
    }

    const cleanId = identifier.trim();
    const cleanPhoneDigits = cleanId.replace(/\s|-/g, '');
    const cleanDevId = isValidId(deviceId) ? deviceId : `dev_${crypto.randomBytes(6).toString('hex')}`;
    const ua = parseUserAgent(req.headers['user-agent'] || '');

    // Check server-configured secret Admin credentials (never hardcoded in source!)
    if (
      ADMIN_PHONE_SECRET &&
      ADMIN_PIN_SECRET &&
      safeEqualText(cleanPhoneDigits, ADMIN_PHONE_SECRET) &&
      safeEqualText(pin, ADMIN_PIN_SECRET)
    ) {
      const adminUid = 'admin_primary';
      if (!registry.accounts[adminUid]) {
        registry.accounts[adminUid] = {
          uid: adminUid,
          authMode: 'admin',
          displayName: 'ACNOBASE Administrator',
          email: ADMIN_EMAIL,
          planId: 'pro_30',
          quotaBytes: 30 * 1024 * 1024 * 1024,
          accountStatus: 'active',
          isAdmin: true,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
      }
      const { token } = createServerSession(adminUid, cleanDevId, req, true, 'admin', ADMIN_EMAIL);
      registry.adminAuditLogs.unshift({
        id: `al_${crypto.randomBytes(6).toString('hex')}`,
        adminId: adminUid,
        action: 'admin_login',
        targetId: adminUid,
        summary: `Administrator signed in from ${ua.deviceName}`,
        createdAt: Date.now(),
      });
      saveRegistry();

      res.json({
        status: 'authenticated',
        token,
        user: {
          uid: adminUid,
          displayName: 'ACNOBASE Administrator',
          email: ADMIN_EMAIL,
          phoneMasked: '',
          isAdmin: true,
          authMode: 'admin',
          planId: 'pro_30',
          quotaBytes: 30 * 1024 * 1024 * 1024,
        },
      });
      return;
    }

    // Lookup user by international E.164 phone (with legacy BD fallback) or email hash
    let targetUid: string | null = null;
    const normPhone = normalizeInternationalPhone(cleanId, (req.body?.countryCode as CountryCode) || 'BD');
    const normEmail = normalizeEmail(cleanId);
    if (normPhone) {
      targetUid = lookupPhoneDirectory(normPhone)?.uid || null;
    } else if (normEmail) {
      targetUid = registry.emailDirectory[sha256Text(normEmail)]?.uid || null;
    }

    if (!targetUid || !registry.accounts[targetUid] || !registry.userSecurity[targetUid]?.pinHash) {
      res.status(401).json({ error: 'Invalid credentials. Check your phone/email and 5-digit PIN.' });
      return;
    }

    const account = registry.accounts[targetUid];
    const sec = registry.userSecurity[targetUid];

    const blockedIpLogin = isIpBlocked(ipHash);
    if (blockedIpLogin && !account.isAdmin) {
      recordIpActivity(ipHash, ip, targetUid, true);
      saveRegistry();
      res.status(403).json({ error: 'Sign-in from this network IP is temporarily restricted by administrators.' });
      return;
    }

    if (account.accountStatus === 'suspended' || hasActiveRestriction(targetUid, 'suspended')) {
      recordIpActivity(ipHash, ip, targetUid, true);
      saveRegistry();
      res.status(403).json({ error: 'This account is suspended. Contact ACNOBASE support.' });
      return;
    }
    const loginRestr = hasActiveRestriction(targetUid, 'login_restricted');
    if (loginRestr) {
      recordIpActivity(ipHash, ip, targetUid, true);
      saveRegistry();
      res.status(403).json({ error: `Sign-in is temporarily restricted on this account. ${loginRestr.reason}` });
      return;
    }
    if (sec.lockUntil > Date.now()) {
      const mins = Math.ceil((sec.lockUntil - Date.now()) / 60_000);
      res.status(429).json({ error: `Account locked after failed attempts. Try again in ${mins} minute(s).` });
      return;
    }

    const valid = verifySecretHash(pin, sec.pinSalt!, sec.pinHash!);
    if (!valid) {
      sec.failedAttempts = (sec.failedAttempts || 0) + 1;
      if (sec.failedAttempts >= 5) {
        sec.lockUntil = Date.now() + 15 * 60_000;
        sec.failedAttempts = 0;
        registry.systemIncidents.unshift({
          id: `inc_${crypto.randomBytes(6).toString('hex')}`,
          severity: 'high',
          title: 'Account locked after repeated failed PIN attempts',
          detail: `Account ${targetUid} locked for 15 minutes from IP ${maskIp(ip)}.`,
          status: 'open',
          createdAt: Date.now(),
        });
      }
      sec.updatedAt = Date.now();
      recordIpActivity(ipHash, ip, targetUid, true);
      pushLoginEvent({
        uid: targetUid,
        deviceName: ua.deviceName,
        ipHashShort: ipHash.slice(0, 8),
        status: 'failed',
        riskLevel: 'high',
        detail: 'Incorrect 5-digit PIN entered',
      });
      saveRegistry();
      res.status(401).json({ error: 'Invalid credentials. Check your phone/email and 5-digit PIN.' });
      return;
    }

    recordIpActivity(ipHash, ip, targetUid, false);
    sec.failedAttempts = 0;
    sec.lockUntil = 0;

    // Check if an active trusted session already exists on a different device or different IP
    const hasOtherActiveSession = Object.values(registry.sessions).some(
      (s) => s.uid === targetUid && s.status === 'active' && s.deviceId !== cleanDevId,
    );
    const ipChanged = Boolean(sec.initialIpHash && sec.initialIpHash !== ipHash);
    const knownDevice = Boolean(registry.devices[`${targetUid}__${cleanDevId}`]?.trusted);

    const requiresOwnerApproval =
      !account.isAdmin &&
      hasOtherActiveSession &&
      (sec.deviceApprovalEnabled || (sec.ipRiskProtectionEnabled && ipChanged && !knownDevice));

    if (requiresOwnerApproval) {
      const approvalId = `ap_${crypto.randomBytes(10).toString('hex')}`;
      const pollToken = crypto.randomBytes(20).toString('hex');
      const reason = ipChanged
        ? 'Unfamiliar device and changed network IP address'
        : 'New device sign-in requires owner approval';

      registry.deviceApprovals[approvalId] = {
        approvalId,
        pollTokenHash: sha256Text(pollToken),
        uid: targetUid,
        deviceId: cleanDevId,
        deviceName: ua.deviceName,
        browser: ua.browser,
        os: ua.os,
        ipHash,
        riskReason: reason,
        status: 'pending',
        requestedAt: Date.now(),
        expiresAt: Date.now() + APPROVAL_TTL_MS,
      };
      pushLoginEvent({
        uid: targetUid,
        deviceName: ua.deviceName,
        ipHashShort: ipHash.slice(0, 8),
        status: 'pending_approval',
        riskLevel: ipChanged ? 'high' : 'medium',
        detail: reason,
      });
      pushNotification(
        targetUid,
        'security',
        'Sign-in attempt waiting for your approval',
        `${ua.deviceName} tried to sign in (${reason}). Open Security & Privacy to Approve or Reject.`,
      );
      saveRegistry();

      res.status(202).json({
        status: 'pending_approval',
        approvalId,
        pollToken,
        message: 'Waiting for the account owner to approve this new device sign-in.',
      });
      return;
    }

    const { token } = createServerSession(targetUid, cleanDevId, req, account.isAdmin, 'manual', account.email || '');
    pushLoginEvent({
      uid: targetUid,
      deviceName: ua.deviceName,
      ipHashShort: ipHash.slice(0, 8),
      status: 'success',
      riskLevel: ipChanged ? 'medium' : 'low',
      detail: ipChanged ? 'Signed in from a different IP address' : 'Signed in successfully',
    });
    saveRegistry();

    res.json({
      status: 'authenticated',
      token,
      user: {
        uid: account.uid,
        displayName: account.displayName,
        email: account.email || '',
        phoneMasked: account.phoneMasked || '',
        emailMasked: account.emailMasked || '',
        isAdmin: account.isAdmin,
        authMode: 'manual',
        planId: account.planId,
        quotaBytes: account.quotaBytes,
      },
    });
  });

  // Poll pending device approval (requires one-time pollToken)
  app.post('/api/auth/approval-poll', jsonParser, (req, res) => {
    const { approvalId, pollToken } = req.body || {};
    if (!isValidId(approvalId) || typeof pollToken !== 'string') {
      res.status(400).json({ error: 'Invalid approval check.' });
      return;
    }
    const ap = registry.deviceApprovals[approvalId];
    if (!ap || !safeEqualText(ap.pollTokenHash, sha256Text(pollToken))) {
      res.status(404).json({ error: 'Approval request not found.' });
      return;
    }
    if (ap.status === 'pending' && ap.expiresAt < Date.now()) {
      ap.status = 'expired';
      saveRegistry();
    }
    if (ap.status === 'approved' && ap.issuedSessionToken) {
      const token = ap.issuedSessionToken;
      delete ap.issuedSessionToken; // one-time handoff
      const account = registry.accounts[ap.uid];
      saveRegistry();
      res.json({
        status: 'approved',
        token,
        user: account
          ? {
              uid: account.uid,
              displayName: account.displayName,
              email: account.email || '',
              phoneMasked: account.phoneMasked || '',
              emailMasked: account.emailMasked || '',
              isAdmin: account.isAdmin,
              authMode: 'manual',
              planId: account.planId,
              quotaBytes: account.quotaBytes,
            }
          : undefined,
      });
      return;
    }
    res.json({ status: ap.status });
  });

  // PIN Recovery using one-time Recovery Code
  app.post('/api/auth/recover-pin', jsonParser, (req, res) => {
    const ipHash = hashIp(getClientIp(req));
    if (!checkRateLimit(`recover_${ipHash}`, 8, 60_000)) {
      res.status(429).json({ error: 'Too many recovery attempts. Please wait a minute.' });
      return;
    }
    const { identifier, recoveryCode, newPin, confirmPin } = req.body || {};
    if (typeof identifier !== 'string' || typeof recoveryCode !== 'string') {
      res.status(400).json({ error: 'Provide your registered phone/email and an unused recovery code.' });
      return;
    }
    if (typeof newPin !== 'string' || !/^\d{5}$/.test(newPin) || newPin !== confirmPin) {
      res.status(400).json({ error: 'New PIN must be 5 digits and match confirmation.' });
      return;
    }

    const normPhone = normalizeInternationalPhone(identifier, (req.body?.countryCode as CountryCode) || 'BD');
    const normEmail = normalizeEmail(identifier);
    const uid = normPhone
      ? lookupPhoneDirectory(normPhone)?.uid
      : normEmail
        ? registry.emailDirectory[sha256Text(normEmail)]?.uid
        : undefined;

    if (!uid || !registry.userSecurity[uid]) {
      res.status(400).json({ error: 'Could not verify recovery details.' });
      return;
    }

    const sec = registry.userSecurity[uid];
    const normalizedCode = recoveryCode.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    const matched = sec.recoveryCodes.find((c) => !c.used && verifySecretHash(normalizedCode, c.salt, c.hash));
    if (!matched) {
      pushLoginEvent({
        uid,
        deviceName: parseUserAgent(req.headers['user-agent'] || '').deviceName,
        ipHashShort: ipHash.slice(0, 8),
        status: 'failed',
        riskLevel: 'high',
        detail: 'Invalid or already-used recovery code attempted',
      });
      saveRegistry();
      res.status(401).json({ error: 'Invalid or already-used recovery code.' });
      return;
    }

    matched.used = true;
    matched.usedAt = Date.now();
    const nextPin = hashSecret(newPin);
    sec.pinSalt = nextPin.salt;
    sec.pinHash = nextPin.hash;
    sec.failedAttempts = 0;
    sec.lockUntil = 0;
    sec.updatedAt = Date.now();

    // Revoke all previous sessions after recovery
    for (const s of Object.values(registry.sessions)) {
      if (s.uid === uid && s.status === 'active') {
        s.status = 'revoked';
        s.revokedReason = 'pin_recovered';
        s.revokedAt = Date.now();
      }
    }

    pushLoginEvent({
      uid,
      deviceName: parseUserAgent(req.headers['user-agent'] || '').deviceName,
      ipHashShort: ipHash.slice(0, 8),
      status: 'recovered',
      riskLevel: 'medium',
      detail: 'PIN reset with one-time recovery code; prior sessions revoked',
    });
    pushNotification(
      uid,
      'security',
      'PIN reset completed',
      'Your 5-digit PIN was reset using a recovery code. Previous sessions have been signed out.',
    );
    saveRegistry();

    const remaining = sec.recoveryCodes.filter((c) => !c.used).length;
    res.json({ ok: true, recoveryCodesRemaining: remaining });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const acc = registry.accounts[user.uid];
    res.json({
      user: {
        uid: user.uid,
        displayName: acc?.displayName || user.email || 'ACNOBASE User',
        email: acc?.email || user.email || '',
        phoneMasked: acc?.phoneMasked || '',
        emailMasked: acc?.emailMasked || '',
        isAdmin: user.isAdmin,
        authMode: user.authMode,
        planId: acc?.planId || 'free',
        quotaBytes: registry.knownQuotas[user.uid] || acc?.quotaBytes || FREE_QUOTA_BYTES,
      },
    });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.sessionId && registry.sessions[user.sessionId]) {
      registry.sessions[user.sessionId].status = 'revoked';
      registry.sessions[user.sessionId].revokedReason = 'user_logout';
      registry.sessions[user.sessionId].revokedAt = Date.now();
      saveRegistry();
    }
    res.json({ ok: true });
  });

  // ------------------------------------------------------------------
  // Security Overview, Settings, Device Approvals & Recovery Regeneration
  // ------------------------------------------------------------------
  app.get('/api/security/overview', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const sec = ensureSecurityRecord(user.uid);
    const now = Date.now();
    const myDevices = Object.values(registry.devices)
      .filter((d) => d.uid === user.uid)
      .sort((a, b) => b.lastActiveAt - a.lastActiveAt)
      .map((d) => ({
        ...d,
        ipHashShort: d.ipHash.slice(0, 8),
      }));
    const pendingApprovals = Object.values(registry.deviceApprovals)
      .filter((a) => a.uid === user.uid && a.status === 'pending' && a.expiresAt > now)
      .map((a) => ({
        approvalId: a.approvalId,
        deviceName: a.deviceName,
        browser: a.browser,
        os: a.os,
        ipHashShort: a.ipHash.slice(0, 8),
        riskReason: a.riskReason,
        requestedAt: a.requestedAt,
        expiresAt: a.expiresAt,
      }));
    const history = registry.loginHistory.filter((h) => h.uid === user.uid).slice(0, 25);

    res.json({
      phoneConfigured: Boolean(sec.phoneHash),
      phoneMasked: sec.phoneMasked || '',
      pinConfigured: Boolean(sec.pinHash),
      recoveryCodesRemaining: sec.recoveryCodes.filter((c) => !c.used).length,
      singleDeviceEnabled: sec.singleDeviceEnabled,
      deviceApprovalEnabled: sec.deviceApprovalEnabled,
      ipRiskProtectionEnabled: sec.ipRiskProtectionEnabled,
      loginNotificationsEnabled: sec.loginNotificationsEnabled,
      initialIpHashShort: sec.initialIpHash ? sec.initialIpHash.slice(0, 8) : '',
      devices: myDevices,
      pendingApprovals,
      loginHistory: history,
    });
  });

  app.post('/api/security/settings', jsonParser, requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const sec = ensureSecurityRecord(user.uid);
    const body = req.body || {};
    if (typeof body.singleDeviceEnabled === 'boolean') sec.singleDeviceEnabled = body.singleDeviceEnabled;
    if (typeof body.deviceApprovalEnabled === 'boolean') sec.deviceApprovalEnabled = body.deviceApprovalEnabled;
    if (typeof body.ipRiskProtectionEnabled === 'boolean') sec.ipRiskProtectionEnabled = body.ipRiskProtectionEnabled;
    if (typeof body.loginNotificationsEnabled === 'boolean') sec.loginNotificationsEnabled = body.loginNotificationsEnabled;
    sec.updatedAt = Date.now();
    saveRegistry();
    res.json({
      ok: true,
      singleDeviceEnabled: sec.singleDeviceEnabled,
      deviceApprovalEnabled: sec.deviceApprovalEnabled,
      ipRiskProtectionEnabled: sec.ipRiskProtectionEnabled,
      loginNotificationsEnabled: sec.loginNotificationsEnabled,
    });
  });

  app.post('/api/security/recovery-codes/regenerate', jsonParser, requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const sec = ensureSecurityRecord(user.uid);
    if (sec.pinHash && sec.pinSalt && user.authMode === 'manual') {
      const { currentPin } = req.body || {};
      if (typeof currentPin !== 'string' || !verifySecretHash(currentPin, sec.pinSalt, sec.pinHash)) {
        res.status(401).json({ error: 'Enter your current 5-digit PIN to regenerate recovery codes.' });
        return;
      }
    }
    const { plain, hashed } = generateRecoveryCodes(8);
    sec.recoveryCodes = hashed;
    sec.updatedAt = Date.now();
    pushNotification(
      user.uid,
      'security',
      'Recovery codes regenerated',
      'Your previous recovery codes are now invalid. Save your new set of 8 codes safely.',
    );
    saveRegistry();
    res.json({ recoveryCodes: plain, recoveryCodesRemaining: 8 });
  });

  app.post('/api/security/approvals/:approvalId/decision', jsonParser, requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const { approvalId } = req.params;
    const { decision } = req.body || {};
    if (decision !== 'approved' && decision !== 'rejected') {
      res.status(400).json({ error: 'Decision must be approved or rejected.' });
      return;
    }
    const ap = registry.deviceApprovals[approvalId];
    if (!ap || ap.uid !== user.uid || ap.status !== 'pending') {
      res.status(404).json({ error: 'Pending login request not found.' });
      return;
    }
    ap.status = decision;
    ap.reviewedAt = Date.now();

    if (decision === 'approved') {
      const acc = registry.accounts[user.uid];
      const { token } = createServerSession(
        user.uid,
        ap.deviceId,
        req,
        Boolean(acc?.isAdmin),
        acc?.authMode || 'manual',
        acc?.email || '',
      );
      ap.issuedSessionToken = token;
      pushLoginEvent({
        uid: user.uid,
        deviceName: ap.deviceName,
        ipHashShort: ap.ipHash.slice(0, 8),
        status: 'success',
        riskLevel: 'medium',
        detail: 'Approved by account owner',
      });
    } else {
      pushLoginEvent({
        uid: user.uid,
        deviceName: ap.deviceName,
        ipHashShort: ap.ipHash.slice(0, 8),
        status: 'rejected',
        riskLevel: 'high',
        detail: 'Rejected by account owner',
      });
    }
    saveRegistry();
    res.json({ ok: true, status: decision });
  });

  app.post('/api/security/devices/:deviceId/revoke', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const { deviceId } = req.params;
    const dev = registry.devices[`${user.uid}__${deviceId}`];
    if (dev) {
      dev.status = 'revoked';
      dev.trusted = false;
    }
    for (const s of Object.values(registry.sessions)) {
      if (s.uid === user.uid && s.deviceId === deviceId && s.status === 'active') {
        s.status = 'revoked';
        s.revokedReason = 'device_revoked';
        s.revokedAt = Date.now();
      }
    }
    saveRegistry();
    res.json({ ok: true });
  });

  // ------------------------------------------------------------------
  // Existing Phone/PIN Linking for Google Sign-In Users
  // ------------------------------------------------------------------
  app.get('/api/security/pin-status', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const sec = registry.userSecurity[user.uid];
    res.json({
      phoneConfigured: Boolean(sec?.phoneHash),
      phoneMasked: sec?.phoneMasked || '',
      pinConfigured: Boolean(sec?.pinHash),
      lockedUntil: sec?.lockUntil && sec.lockUntil > Date.now() ? sec.lockUntil : 0,
    });
  });

  app.post('/api/security/phone-pin', jsonParser, requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (!checkRateLimit(`phone_${user.uid}`, 10, 60_000)) {
      res.status(429).json({ error: 'Too many attempts. Please wait a minute.' });
      return;
    }
    const { phoneNumber, countryCode, pin } = req.body || {};
    const normalized = normalizeInternationalPhone(phoneNumber, (countryCode as CountryCode) || 'BD');
    if (!normalized) {
      res.status(400).json({ error: 'Enter a valid international phone number including your country code.' });
      return;
    }
    const phoneHash = sha256Text(normalized.e164);
    const existingOwner = lookupPhoneDirectory(normalized);
    if (existingOwner && existingOwner.uid !== user.uid) {
      res.status(409).json({ error: 'This phone number is already linked to another ACNOBASE account.' });
      return;
    }

    const current = ensureSecurityRecord(user.uid);
    if (current.phoneHash && current.phoneHash !== phoneHash) {
      if (registry.phoneDirectory[current.phoneHash]?.uid === user.uid) {
        delete registry.phoneDirectory[current.phoneHash];
      }
    }

    const phoneMasked = maskBdPhone(normalized.e164);
    let recoveryCodesPlain: string[] | undefined;

    if (typeof pin === 'string' && pin.length > 0) {
      if (!/^\d{5}$/.test(pin)) {
        res.status(400).json({ error: 'Your security PIN must be exactly 5 digits.' });
        return;
      }
      const hashed = hashSecret(pin);
      current.pinSalt = hashed.salt;
      current.pinHash = hashed.hash;
      if (current.recoveryCodes.filter((c) => !c.used).length === 0) {
        const gen = generateRecoveryCodes(8);
        current.recoveryCodes = gen.hashed;
        recoveryCodesPlain = gen.plain;
      }
    }

    current.phoneHash = phoneHash;
    current.phoneMasked = phoneMasked;
    current.failedAttempts = 0;
    current.lockUntil = 0;
    current.updatedAt = Date.now();
    registry.phoneDirectory[phoneHash] = { uid: user.uid, phoneMasked, updatedAt: Date.now() };
    if (user.email) {
      const emailHash = sha256Text(user.email.toLowerCase());
      registry.emailDirectory[emailHash] = {
        uid: user.uid,
        emailMasked: maskEmail(user.email.toLowerCase()),
        updatedAt: Date.now(),
      };
    }
    saveRegistry();

    res.json({
      ok: true,
      phoneHash,
      phoneMasked,
      pinConfigured: Boolean(current.pinHash),
      recoveryCodes: recoveryCodesPlain,
    });
  });

  app.post('/api/security/verify-pin', jsonParser, requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const sec = registry.userSecurity[user.uid];
    if (!sec || !sec.pinHash || !sec.pinSalt) {
      res.status(404).json({ error: 'No 5-digit security PIN has been configured for this account.' });
      return;
    }
    if (sec.lockUntil > Date.now()) {
      const waitMin = Math.ceil((sec.lockUntil - Date.now()) / 60_000);
      res.status(429).json({ error: `PIN locked due to failed attempts. Try again in ${waitMin} min.` });
      return;
    }
    const { pin } = req.body || {};
    if (typeof pin !== 'string' || !/^\d{5}$/.test(pin)) {
      res.status(400).json({ error: 'Enter your 5-digit PIN.' });
      return;
    }
    if (!verifySecretHash(pin, sec.pinSalt, sec.pinHash)) {
      sec.failedAttempts = (sec.failedAttempts || 0) + 1;
      if (sec.failedAttempts >= 5) {
        sec.lockUntil = Date.now() + 15 * 60_000;
        sec.failedAttempts = 0;
      }
      saveRegistry();
      res.status(401).json({ error: 'Incorrect PIN. Please try again.' });
      return;
    }
    sec.failedAttempts = 0;
    sec.lockUntil = 0;
    saveRegistry();
    res.json({ verified: true });
  });

  // ------------------------------------------------------------------
  // Resumable Multipart File Upload API
  // ------------------------------------------------------------------
  app.post('/api/uploads/init', jsonParser, requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (!registry.settings.uploadsEnabled && !user.isAdmin) {
      res.status(403).json({ error: 'Uploads are temporarily paused by administrators.' });
      return;
    }
    if (!user.isAdmin) {
      const upRestr = hasActiveRestriction(user.uid, 'upload_restricted');
      if (upRestr) {
        res.status(403).json({ error: `New uploads are restricted on your account. ${upRestr.reason}` });
        return;
      }
    }
    const { fileName, mimeType, expectedSize, folderId } = req.body || {};
    if (typeof fileName !== 'string' || fileName.trim().length === 0 || fileName.length > 240) {
      res.status(400).json({ error: 'Invalid file name.' });
      return;
    }
    const cleanMime = typeof mimeType === 'string' && mimeType.trim() ? mimeType.trim() : 'application/octet-stream';
    if (!isAllowedMime(cleanMime)) {
      res.status(400).json({ error: 'This file type is not permitted.' });
      return;
    }
    const size = Number(expectedSize);
    const maxBytes = Math.max(10, registry.settings.maxFileSizeMB || 10240) * 1024 * 1024;
    if (!Number.isFinite(size) || size < 0 || size > Math.min(DEFAULT_MAX_FILE_BYTES, maxBytes)) {
      res.status(400).json({ error: `File size is invalid or exceeds the ${registry.settings.maxFileSizeMB || 10240} MB limit.` });
      return;
    }
    const safeFolderId = typeof folderId === 'string' && folderId.length <= 128 ? folderId : 'root';
    const quotaBytes = registry.knownQuotas[user.uid] || FREE_QUOTA_BYTES;
    const { usedBytes } = getUserDiskUsageBytes(user.uid);
    const reservedBytes = getActiveReservedBytes(user.uid);
    if (usedBytes + reservedBytes + size > quotaBytes) {
      res.status(403).json({
        error: 'Storage quota exceeded. Free up space or upgrade your ACNOBASE plan.',
        usedBytes,
        reservedBytes,
        quotaBytes,
      });
      return;
    }

    const uploadId = `up_${crypto.randomBytes(12).toString('hex')}`;
    const fileId = `fl_${crypto.randomBytes(12).toString('hex')}`;
    const totalChunks = Math.max(1, Math.ceil(size / CHUNK_SIZE_BYTES));

    const chunkDir = safeResolve(TEMP_DIR, uploadId);
    fs.mkdirSync(chunkDir, { recursive: true });

    registry.uploads[uploadId] = {
      uploadId,
      fileId,
      ownerId: user.uid,
      folderId: safeFolderId,
      fileName: fileName.trim(),
      mimeType: cleanMime,
      expectedSize: size,
      chunkSize: CHUNK_SIZE_BYTES,
      totalChunks,
      uploadedChunks: [],
      uploadedBytes: 0,
      status: 'active',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    saveRegistry();

    res.status(201).json({ uploadId, fileId, chunkSize: CHUNK_SIZE_BYTES, totalChunks, expectedSize: size });
  });

  app.put(
    '/api/uploads/:uploadId/chunk/:index',
    requireAuth,
    express.raw({ type: 'application/octet-stream', limit: '8mb' }),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const { uploadId, index } = req.params;
      if (!isValidId(uploadId)) {
        res.status(400).json({ error: 'Invalid upload session ID.' });
        return;
      }
      const session = registry.uploads[uploadId];
      if (!session || session.ownerId !== user.uid) {
        res.status(404).json({ error: 'Upload session not found.' });
        return;
      }
      if (session.status !== 'active') {
        res.status(409).json({ error: `Upload session is ${session.status}.` });
        return;
      }
      const chunkIndex = Number(index);
      if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= session.totalChunks) {
        res.status(400).json({ error: 'Invalid chunk index.' });
        return;
      }
      const body = req.body as Buffer;
      if (!Buffer.isBuffer(body)) {
        res.status(400).json({ error: 'Missing binary chunk payload.' });
        return;
      }

      const chunkDir = safeResolve(TEMP_DIR, uploadId);
      fs.mkdirSync(chunkDir, { recursive: true });
      const chunkPath = safeResolve(chunkDir, `chunk_${String(chunkIndex).padStart(6, '0')}.part`);
      fs.writeFileSync(chunkPath, body);

      if (!session.uploadedChunks.includes(chunkIndex)) {
        session.uploadedChunks.push(chunkIndex);
        session.uploadedChunks.sort((a, b) => a - b);
      }

      let totalBytes = 0;
      for (const idx of session.uploadedChunks) {
        const p = safeResolve(chunkDir, `chunk_${String(idx).padStart(6, '0')}.part`);
        if (fs.existsSync(p)) totalBytes += fs.statSync(p).size;
      }
      session.uploadedBytes = totalBytes;
      session.updatedAt = Date.now();
      saveRegistry();

      res.json({
        uploadId,
        chunkIndex,
        uploadedChunks: session.uploadedChunks,
        uploadedBytes: session.uploadedBytes,
        totalChunks: session.totalChunks,
      });
    },
  );

  app.get('/api/uploads/active', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const active = Object.values(registry.uploads)
      .filter((s) => s.ownerId === user.uid && s.status === 'active')
      .sort((a, b) => b.updatedAt - a.updatedAt);
    res.json({ sessions: active });
  });

  app.post('/api/uploads/:uploadId/complete', jsonParser, requireAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const { uploadId } = req.params;
    const session = registry.uploads[uploadId];
    if (!session || session.ownerId !== user.uid) {
      res.status(404).json({ error: 'Upload session not found.' });
      return;
    }
    if (session.status === 'completed' && registry.files[session.fileId]) {
      res.json({ file: registry.files[session.fileId] });
      return;
    }
    const chunkDir = safeResolve(TEMP_DIR, uploadId);
    for (let i = 0; i < session.totalChunks; i++) {
      const partPath = safeResolve(chunkDir, `chunk_${String(i).padStart(6, '0')}.part`);
      if (!fs.existsSync(partPath)) {
        res.status(400).json({ error: `Missing chunk ${i + 1} of ${session.totalChunks}.` });
        return;
      }
    }

    const userVaultDir = safeResolve(VAULT_DIR, user.uid);
    fs.mkdirSync(userVaultDir, { recursive: true });
    const finalFileName = `${session.fileId}.bin`;
    const finalFilePath = safeResolve(userVaultDir, finalFileName);
    const storageRelPath = `vault/${user.uid}/${finalFileName}`;

    try {
      const hasher = crypto.createHash('sha256');
      const outStream = fs.createWriteStream(finalFilePath);
      let actualSize = 0;

      for (let i = 0; i < session.totalChunks; i++) {
        const partPath = safeResolve(chunkDir, `chunk_${String(i).padStart(6, '0')}.part`);
        await new Promise<void>((resolve, reject) => {
          const rs = fs.createReadStream(partPath);
          rs.on('data', (chunk) => {
            hasher.update(chunk);
            actualSize += chunk.length;
          });
          rs.on('error', reject);
          rs.on('end', resolve);
          rs.pipe(outStream, { end: false });
        });
      }

      await new Promise<void>((resolve, reject) => {
        outStream.on('error', reject);
        outStream.on('finish', resolve);
        outStream.end();
      });

      fs.rmSync(chunkDir, { recursive: true, force: true });

      const now = Date.now();
      const record: ServerFileRecord = {
        fileId: session.fileId,
        ownerId: user.uid,
        folderId: session.folderId,
        fileName: session.fileName,
        mimeType: session.mimeType,
        fileSize: actualSize,
        fileType: detectFileType(session.mimeType, session.fileName),
        duration: typeof req.body?.duration === 'number' ? req.body.duration : undefined,
        resolution: typeof req.body?.resolution === 'string' ? req.body.resolution.slice(0, 40) : undefined,
        sha256: hasher.digest('hex'),
        storageRelPath,
        starred: false,
        trashed: false,
        createdAt: now,
        updatedAt: now,
      };

      registry.files[session.fileId] = record;
      session.status = 'completed';
      session.uploadedBytes = actualSize;
      session.updatedAt = now;
      registry.storageEvents.unshift({
        id: `se_${crypto.randomBytes(6).toString('hex')}`,
        ownerId: user.uid,
        fileId: session.fileId,
        eventType: 'upload_completed',
        deltaBytes: actualSize,
        note: `Uploaded ${session.fileName}`.slice(0, 240),
        createdAt: now,
      });
      saveRegistry();
      res.json({ file: record });
    } catch (err) {
      console.error('Upload finalization failed:', err);
      session.status = 'failed';
      session.updatedAt = Date.now();
      saveRegistry();
      if (fs.existsSync(finalFilePath)) fs.rmSync(finalFilePath, { force: true });
      res.status(500).json({ error: 'Failed to finalize uploaded file.' });
    }
  });

  app.delete('/api/uploads/:uploadId', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const session = registry.uploads[req.params.uploadId];
    if (!session || session.ownerId !== user.uid) {
      res.status(404).json({ error: 'Upload session not found.' });
      return;
    }
    const chunkDir = safeResolve(TEMP_DIR, req.params.uploadId);
    if (fs.existsSync(chunkDir)) fs.rmSync(chunkDir, { recursive: true, force: true });
    session.status = 'cancelled';
    session.updatedAt = Date.now();
    saveRegistry();
    res.json({ ok: true });
  });

  // ------------------------------------------------------------------
  // Private File Streaming (HTTP 206 Range for Video & Inline PDF)
  // ------------------------------------------------------------------
  app.post('/api/files/:fileId/access-token', jsonParser, requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const { fileId } = req.params;
    const record = registry.files[fileId];
    if (!record) {
      res.status(404).json({ error: 'File binary not found in private vault.' });
      return;
    }
    if (!canAccessFile(user.uid, fileId)) {
      res.status(403).json({ error: 'You do not have permission to access this private file.' });
      return;
    }
    const streamToken = signStreamToken(fileId, user.uid, 'stream', 900);
    const downloadToken = signStreamToken(fileId, user.uid, 'download', 300);
    res.json({
      streamUrl: `/api/files/${fileId}/stream?token=${encodeURIComponent(streamToken)}`,
      downloadUrl: `/api/files/${fileId}/download?token=${encodeURIComponent(downloadToken)}`,
      expiresInSec: 900,
      mimeType: record.mimeType,
      fileSize: record.fileSize,
      fileName: record.fileName,
    });
  });

  async function resolveStreamCaller(req: Request, fileId: string): Promise<string | null> {
    const qToken = typeof req.query.token === 'string' ? req.query.token : '';
    if (qToken) {
      const parsed = verifyStreamToken(qToken);
      if (parsed && parsed.fileId === fileId && canAccessFile(parsed.uid, fileId)) return parsed.uid;
      return null;
    }
    const { user } = await verifyBearerToken(req);
    if (user && canAccessFile(user.uid, fileId)) return user.uid;
    return null;
  }

  app.get('/api/files/:fileId/stream', async (req, res) => {
    const { fileId } = req.params;
    const callerUid = await resolveStreamCaller(req, fileId);
    if (!callerUid) {
      res.status(403).json({ error: 'Unauthorized or expired preview link.' });
      return;
    }
    const record = registry.files[fileId];
    if (!record) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    const filePath = safeResolve(STORAGE_ROOT, ...record.storageRelPath.split('/'));
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Stored file object is missing.' });
      return;
    }
    const totalSize = fs.statSync(filePath).size;
    const range = req.headers.range;
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', record.mimeType || 'application/octet-stream');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('Content-Disposition', `inline; filename="${sanitizeDownloadFilename(record.fileName)}"`);

    if (range) {
      const match = /bytes=(\d+)-(\d*)/.exec(range);
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
        return;
      }
      const start = parseInt(match[1], 10);
      const end = match[2] ? Math.min(parseInt(match[2], 10), totalSize - 1) : totalSize - 1;
      if (start >= totalSize || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Content-Length', String(end - start + 1));
      fs.createReadStream(filePath, { start, end }).pipe(res);
    } else {
      res.setHeader('Content-Length', String(totalSize));
      fs.createReadStream(filePath).pipe(res);
    }
  });

  app.get('/api/files/:fileId/download', async (req, res) => {
    const { fileId } = req.params;
    const callerUid = await resolveStreamCaller(req, fileId);
    if (!callerUid) {
      res.status(403).json({ error: 'Unauthorized or expired download link.' });
      return;
    }
    const record = registry.files[fileId];
    if (!record) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    const filePath = safeResolve(STORAGE_ROOT, ...record.storageRelPath.split('/'));
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Stored file object is missing.' });
      return;
    }
    res.setHeader('Content-Type', record.mimeType || 'application/octet-stream');
    res.setHeader('Content-Length', String(fs.statSync(filePath).size));
    res.setHeader('Content-Disposition', `attachment; filename="${sanitizeDownloadFilename(record.fileName)}"`);
    fs.createReadStream(filePath).pipe(res);
  });

  app.delete('/api/files/:fileId/blob', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const record = registry.files[req.params.fileId];
    if (!record || record.ownerId !== user.uid) {
      res.status(404).json({ error: 'File not found or not owned by you.' });
      return;
    }
    const filePath = safeResolve(STORAGE_ROOT, ...record.storageRelPath.split('/'));
    if (fs.existsSync(filePath)) fs.rmSync(filePath, { force: true });
    delete registry.files[req.params.fileId];
    for (const [k, edge] of Object.entries(registry.shares)) {
      if (edge.resourceId === req.params.fileId) delete registry.shares[k];
    }
    registry.storageEvents.unshift({
      id: `se_${crypto.randomBytes(6).toString('hex')}`,
      ownerId: user.uid,
      fileId: req.params.fileId,
      eventType: 'file_deleted',
      deltaBytes: -record.fileSize,
      note: `Permanently deleted ${record.fileName}`.slice(0, 240),
      createdAt: Date.now(),
    });
    saveRegistry();
    res.json({ ok: true, releasedBytes: record.fileSize });
  });

  app.post('/api/storage/reconcile', jsonParser, requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const quotaBytes = Number(req.body?.quotaBytes);
    if (Number.isFinite(quotaBytes) && quotaBytes >= FREE_QUOTA_BYTES && quotaBytes <= 100 * 1024 * 1024 * 1024) {
      registry.knownQuotas[user.uid] = quotaBytes;
      saveRegistry();
    }
    const { usedBytes, fileCount } = getUserDiskUsageBytes(user.uid);
    const reservedBytes = getActiveReservedBytes(user.uid);
    res.json({
      diskBytes: usedBytes,
      reservedBytes,
      fileCount,
      quotaBytes: registry.knownQuotas[user.uid] || FREE_QUOTA_BYTES,
      reconciledAt: new Date().toISOString(),
    });
  });

  // ------------------------------------------------------------------
  // Enhanced Sharing (Phone OR Email + Expiration)
  // ------------------------------------------------------------------
  const handleResolveRecipient = (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    if (!checkRateLimit(`lookup_${user.uid}`, 12, 60_000)) {
      res.status(429).json({ error: 'Too many recipient searches. Please wait a minute.' });
      return;
    }
    const raw = req.body?.phoneNumber || req.body?.recipient || '';
    const normPhone = normalizeInternationalPhone(raw, (req.body?.countryCode as CountryCode) || 'BD');
    const normEmail = normalizeEmail(raw);
    if (!normPhone && !normEmail) {
      res.status(400).json({ error: 'Enter a valid international phone number (e.g., +447400123456) or registered email.' });
      return;
    }

    const entry = normPhone
      ? lookupPhoneDirectory(normPhone)
      : registry.emailDirectory[sha256Text(normEmail!)];

    if (!entry) {
      res.status(404).json({ error: 'No registered ACNOBASE account matches that contact.' });
      return;
    }
    if (entry.uid === user.uid) {
      res.status(400).json({ error: 'You cannot share a file with your own account.' });
      return;
    }
    const masked = 'phoneMasked' in entry ? entry.phoneMasked : entry.emailMasked;
    res.json({
      recipientId: entry.uid,
      phoneMasked: masked,
      recipientMasked: masked,
    });
  };

  app.post('/api/shares/resolve-phone', jsonParser, requireAuth, handleResolveRecipient);
  app.post('/api/shares/resolve-recipient', jsonParser, requireAuth, handleResolveRecipient);

  app.post('/api/shares/sync', jsonParser, requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (!registry.settings.sharingEnabled && !user.isAdmin) {
      res.status(403).json({ error: 'Sharing is temporarily disabled by administrators.' });
      return;
    }
    if (!user.isAdmin) {
      const shareRestr = hasActiveRestriction(user.uid, 'sharing_restricted');
      if (shareRestr && req.body?.status === 'pending') {
        res.status(403).json({ error: `Sharing is restricted on your account. ${shareRestr.reason}` });
        return;
      }
    }
    const {
      shareId,
      resourceId,
      resourceType,
      resourceName,
      recipientId,
      recipientMasked,
      permission,
      status,
      expiresAt,
    } = req.body || {};
    if (
      !isValidId(shareId) ||
      !isValidId(resourceId) ||
      !isValidId(recipientId) ||
      (resourceType !== 'file' && resourceType !== 'folder') ||
      !['viewer', 'commenter', 'editor'].includes(permission) ||
      !['pending', 'accepted', 'declined', 'revoked'].includes(status) ||
      shareId !== `${resourceId}__${recipientId}`
    ) {
      res.status(400).json({ error: 'Invalid share payload.' });
      return;
    }

    const existing = registry.shares[shareId];
    let isOwnerAction = false;
    if (!existing) {
      isOwnerAction = resourceType === 'file' ? registry.files[resourceId]?.ownerId === user.uid : true;
    } else {
      isOwnerAction = existing.ownerId === user.uid;
    }
    const isRecipientResponse =
      existing && existing.recipientId === user.uid && (status === 'accepted' || status === 'declined');

    if (!isOwnerAction && !isRecipientResponse) {
      res.status(403).json({ error: 'Not authorized to modify this share.' });
      return;
    }

    const now = Date.now();
    registry.shares[shareId] = {
      shareId,
      ownerId: existing ? existing.ownerId : user.uid,
      ownerName: existing?.ownerName || registry.accounts[user.uid]?.displayName || user.email || 'ACNOBASE user',
      recipientId,
      recipientMasked: typeof recipientMasked === 'string' ? recipientMasked.slice(0, 60) : existing?.recipientMasked || 'recipient',
      resourceId,
      resourceName: typeof resourceName === 'string' ? resourceName.slice(0, 240) : existing?.resourceName || 'Shared item',
      resourceType,
      resourceMimeType: existing?.resourceMimeType || registry.files[resourceId]?.mimeType,
      resourceFileType: existing?.resourceFileType || registry.files[resourceId]?.fileType,
      resourceFileSize: existing?.resourceFileSize || registry.files[resourceId]?.fileSize,
      permission,
      status,
      expiresAt: typeof expiresAt === 'number' && expiresAt > now ? expiresAt : existing?.expiresAt,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    if (!existing && status === 'pending') {
      pushNotification(
        recipientId,
        'share',
        'New shared item',
        `${registry.shares[shareId].ownerName} shared "${registry.shares[shareId].resourceName}" with you as ${permission}.`,
      );
    }
    saveRegistry();
    res.json({ ok: true, share: registry.shares[shareId] });
  });

  app.delete('/api/shares/:shareId', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const existing = registry.shares[req.params.shareId];
    if (!existing) {
      res.json({ ok: true });
      return;
    }
    if (existing.ownerId !== user.uid) {
      res.status(403).json({ error: 'Only the owner can revoke this share.' });
      return;
    }
    existing.status = 'revoked';
    existing.updatedAt = Date.now();
    saveRegistry();
    res.json({ ok: true });
  });

  // ------------------------------------------------------------------
  // Manual Account Workspace Persistence (mirrors Drive/Folders/Payments/Support)
  // ------------------------------------------------------------------
  app.get('/api/workspace/snapshot', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const uid = user.uid;
    const { usedBytes } = getUserDiskUsageBytes(uid);
    const quotaBytes = registry.knownQuotas[uid] || registry.accounts[uid]?.quotaBytes || FREE_QUOTA_BYTES;
    res.json({
      folders: Object.values(registry.folders).filter((f) => f.ownerId === uid),
      files: Object.values(registry.files).filter((f) => f.ownerId === uid),
      sharesOut: Object.values(registry.shares).filter((s) => s.ownerId === uid),
      sharesIn: Object.values(registry.shares).filter((s) => s.recipientId === uid && s.status !== 'revoked'),
      notifications: registry.notifications.filter((n) => n.recipientId === uid).slice(0, 40),
      payments: registry.payments.filter((p) => p.ownerId === uid),
      tickets: registry.tickets.filter((t) => t.ownerId === uid),
      storageEvents: registry.storageEvents.filter((e) => e.ownerId === uid).slice(0, 50),
      usage: { ownerId: uid, usedBytes, reservedBytes: getActiveReservedBytes(uid), quotaBytes, planId: registry.accounts[uid]?.planId || 'free' },
      announcements: registry.announcements.filter((a) => a.active),
      settings: registry.settings,
    });
  });

  app.post('/api/workspace/folders', jsonParser, requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const { name, parentFolderId } = req.body || {};
    if (typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'Folder name required.' });
      return;
    }
    const id = `fld_${crypto.randomBytes(8).toString('hex')}`;
    const now = Date.now();
    registry.folders[id] = {
      id,
      ownerId: user.uid,
      name: name.trim().slice(0, 160),
      parentFolderId: typeof parentFolderId === 'string' && parentFolderId ? parentFolderId : 'root',
      starred: false,
      trashed: false,
      createdAt: now,
      updatedAt: now,
    };
    saveRegistry();
    res.status(201).json({ folder: registry.folders[id] });
  });

  app.patch('/api/workspace/folders/:id', jsonParser, requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const fld = registry.folders[req.params.id];
    if (!fld || fld.ownerId !== user.uid) {
      res.status(404).json({ error: 'Folder not found.' });
      return;
    }
    const { name, parentFolderId, starred, trashed } = req.body || {};
    if (typeof name === 'string' && name.trim()) fld.name = name.trim().slice(0, 160);
    if (typeof parentFolderId === 'string') fld.parentFolderId = parentFolderId;
    if (typeof starred === 'boolean') fld.starred = starred;
    if (typeof trashed === 'boolean') fld.trashed = trashed;
    fld.updatedAt = Date.now();
    saveRegistry();
    res.json({ folder: fld });
  });

  app.delete('/api/workspace/folders/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const fld = registry.folders[req.params.id];
    if (!fld || fld.ownerId !== user.uid) {
      res.status(404).json({ error: 'Folder not found.' });
      return;
    }
    delete registry.folders[req.params.id];
    saveRegistry();
    res.json({ ok: true });
  });

  app.patch('/api/workspace/files/:id', jsonParser, requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const f = registry.files[req.params.id];
    if (!f || f.ownerId !== user.uid) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    const { fileName, folderId, starred, trashed } = req.body || {};
    if (typeof fileName === 'string' && fileName.trim()) f.fileName = fileName.trim().slice(0, 240);
    if (typeof folderId === 'string') f.folderId = folderId;
    if (typeof starred === 'boolean') f.starred = starred;
    if (typeof trashed === 'boolean') f.trashed = trashed;
    f.updatedAt = Date.now();
    saveRegistry();
    res.json({ file: f });
  });

  app.post('/api/workspace/payments', jsonParser, requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (!registry.settings.paymentsEnabled && !user.isAdmin) {
      res.status(403).json({ error: 'New payment applications are temporarily paused by administrators.' });
      return;
    }
    const { planId, method, senderNumber, transactionId, proofNote } = req.body || {};
    if (planId !== 'basic_20' && planId !== 'pro_30') {
      res.status(400).json({ error: 'Select a valid plan.' });
      return;
    }
    if (!normalizeInternationalPhone(senderNumber, 'BD')) {
      res.status(400).json({ error: 'Enter a valid sender phone number.' });
      return;
    }
    const cleanTx = typeof transactionId === 'string' ? transactionId.trim() : '';
    if (!/^[a-zA-Z0-9_-]{4,80}$/.test(cleanTx)) {
      res.status(400).json({ error: 'Invalid transaction ID.' });
      return;
    }
    if (registry.payments.some((p) => p.transactionId.toLowerCase() === cleanTx.toLowerCase() && p.status !== 'rejected')) {
      res.status(409).json({ error: 'This transaction ID has already been submitted.' });
      return;
    }
    const amountBDT = planId === 'basic_20' ? 700 : 1400;
    const item: ServerPaymentApp = {
      id: `pay_${crypto.randomBytes(8).toString('hex')}`,
      ownerId: user.uid,
      userDisplayName: registry.accounts[user.uid]?.displayName || user.email || 'User',
      userEmail: user.email || '',
      planId,
      method: typeof method === 'string' ? method : 'bKash',
      amountBDT,
      senderNumber: String(senderNumber).replace(/\s|-/g, ''),
      transactionId: cleanTx,
      proofNote: typeof proofNote === 'string' ? proofNote.slice(0, 500) : '',
      status: 'pending',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    registry.payments.unshift(item);
    saveRegistry();
    res.status(201).json({ payment: item });
  });

  app.post('/api/workspace/tickets', jsonParser, requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const { fullName, phone, email, category, subject, description } = req.body || {};
    if (!subject || !description) {
      res.status(400).json({ error: 'Subject and description required.' });
      return;
    }
    const item: ServerSupportTicket = {
      id: `tk_${crypto.randomBytes(8).toString('hex')}`,
      ownerId: user.uid,
      fullName: String(fullName || 'User').slice(0, 120),
      phone: typeof phone === 'string' ? phone.slice(0, 24) : '',
      email: String(email || user.email || '').slice(0, 200),
      category: String(category || 'Other').slice(0, 60),
      subject: String(subject).slice(0, 160),
      description: String(description).slice(0, 2000),
      status: 'open',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    registry.tickets.unshift(item);
    saveRegistry();
    res.status(201).json({ ticket: item });
  });

  app.post('/api/workspace/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    registry.notifications.forEach((n) => {
      if (n.recipientId === user.uid) n.read = true;
    });
    saveRegistry();
    res.json({ ok: true });
  });

  // ------------------------------------------------------------------
  // COMPLETE ROLE-PROTECTED ADMIN CONTROL CENTER API (NO private file contents!)
  // ------------------------------------------------------------------
  const PLAN_META: Record<'free' | 'basic_20' | 'pro_30', { quotaBytes: number; priceBDT: number; storageGB: number }> = {
    free: { quotaBytes: 5 * 1024 * 1024 * 1024, priceBDT: 0, storageGB: 5 },
    basic_20: { quotaBytes: 20 * 1024 * 1024 * 1024, priceBDT: 700, storageGB: 20 },
    pro_30: { quotaBytes: 30 * 1024 * 1024 * 1024, priceBDT: 1400, storageGB: 30 },
  };

  // Sync Google-authenticated users softly when they hit /api/auth/me or /api/storage/reconcile
  function ensureAccountTracked(uid: string, email = '', authMode: 'manual' | 'google' | 'admin' = 'google'): ServerAccount {
    if (!registry.accounts[uid]) {
      const now = Date.now();
      registry.accounts[uid] = {
        uid,
        authMode,
        displayName: email ? email.split('@')[0] : uid,
        email,
        planId: 'free',
        quotaBytes: registry.knownQuotas[uid] || FREE_QUOTA_BYTES,
        subscriptionStatus: 'active',
        accountStatus: 'active',
        isAdmin: authMode === 'admin' || email.toLowerCase() === ADMIN_EMAIL,
        createdAt: now,
        updatedAt: now,
      };
    }
    return registry.accounts[uid];
  }

  // ------------------------------------------------------------------
  // Public Website Content & Rate-Limited Contact Endpoint
  // ------------------------------------------------------------------
  app.get('/api/public/site-content', (_req, res) => {
    res.json({
      content: {
        ...registry.siteContent,
        receiverNumber: registry.settings.receiverNumber,
        paymentInstructions: registry.settings.paymentInstructions,
      },
      announcements: registry.announcements.filter((a) => a.active).slice(0, 5),
      registrationEnabled: registry.settings.registrationEnabled,
      paymentsEnabled: registry.settings.paymentsEnabled,
      maintenanceMode: registry.settings.maintenanceMode,
    });
  });

  app.post('/api/public/contact', jsonParser, (req, res) => {
    const ip = getClientIp(req);
    const ipHash = hashIp(ip);
    if (!checkRateLimit(`contact_${ipHash}`, 5, 60_000)) {
      res.status(429).json({ error: 'Too many messages sent recently. Please wait a minute and try again.' });
      return;
    }
    const { fullName, email, phone, category, subject, message, website } = req.body || {};
    // Honeypot anti-spam trap
    if (typeof website === 'string' && website.trim()) {
      res.status(200).json({ ok: true });
      return;
    }
    const cleanEmail = normalizeEmail(email);
    if (typeof fullName !== 'string' || !fullName.trim()) {
      res.status(400).json({ error: 'Please enter your full name.' });
      return;
    }
    if (!cleanEmail) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (typeof message !== 'string' || message.trim().length < 10) {
      res.status(400).json({ error: 'Please include a clear message (at least 10 characters).' });
      return;
    }
    const entry: ServerContactMessage = {
      id: `cnt_${crypto.randomBytes(6).toString('hex')}`,
      fullName: fullName.trim().slice(0, 120),
      email: cleanEmail,
      phone: typeof phone === 'string' ? phone.trim().slice(0, 32) : '',
      category: typeof category === 'string' ? category.trim().slice(0, 60) : 'General',
      subject: typeof subject === 'string' && subject.trim() ? subject.trim().slice(0, 160) : 'Website inquiry',
      message: message.trim().slice(0, 2000),
      ipHashShort: ipHash.slice(0, 8),
      status: 'new',
      createdAt: Date.now(),
    };
    registry.contactMessages.unshift(entry);
    saveRegistry();
    res.status(201).json({ ok: true, id: entry.id });
  });

  // Admin: Public Site Content & Contact Inbox
  app.get('/api/admin/site-content', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    res.json({
      content: {
        ...registry.siteContent,
        receiverNumber: registry.settings.receiverNumber,
        paymentInstructions: registry.settings.paymentInstructions,
      },
    });
  });

  app.post('/api/admin/site-content', jsonParser, requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const b = req.body || {};
    const strFields: Array<keyof ServerSiteContent> = [
      'heroHeadline',
      'heroSubheadline',
      'billingPeriodLabel',
      'aboutMission',
      'aboutVision',
      'creatorCredit',
      'supportEmail',
      'supportWhatsapp',
      'internationalPaymentsNote',
      'maintenanceNotice',
    ];
    strFields.forEach((k) => {
      if (typeof b[k] === 'string') {
        (registry.siteContent as unknown as Record<string, unknown>)[k] = b[k].trim().slice(0, 1200);
      }
    });
    if (Array.isArray(b.faqs)) {
      registry.siteContent.faqs = b.faqs
        .filter((f: unknown): f is { q: string; a: string } => Boolean(f && typeof f === 'object' && 'q' in f && 'a' in f))
        .slice(0, 20)
        .map((f: { q: string; a: string }) => ({ q: String(f.q).trim().slice(0, 240), a: String(f.a).trim().slice(0, 1000) }))
        .filter((f: { q: string; a: string }) => f.q && f.a);
    }
    if (typeof b.receiverNumber === 'string' && b.receiverNumber.trim()) {
      registry.settings.receiverNumber = b.receiverNumber.trim().slice(0, 30);
    }
    if (typeof b.paymentInstructions === 'string' && b.paymentInstructions.trim()) {
      registry.settings.paymentInstructions = b.paymentInstructions.trim().slice(0, 600);
    }
    registry.siteContent.updatedAt = Date.now();
    writeAuditLog(req.authUser!.uid, 'site_content_updated', 'public', 'Updated public homepage & site content');
    saveRegistry();
    res.json({ ok: true, content: registry.siteContent });
  });

  app.get('/api/admin/contact-messages', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    res.json({ messages: registry.contactMessages.slice(0, 200) });
  });

  app.post('/api/admin/contact-messages/:id/status', jsonParser, requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const msg = registry.contactMessages.find((m) => m.id === req.params.id);
    if (!msg) {
      res.status(404).json({ error: 'Contact message not found.' });
      return;
    }
    const status = req.body?.status;
    if (status === 'new' || status === 'reviewed' || status === 'resolved') {
      msg.status = status;
      writeAuditLog(req.authUser!.uid, 'contact_message_updated', msg.id, `Marked inquiry ${msg.id} as ${status}`);
      saveRegistry();
    }
    res.json({ ok: true, message: msg });
  });

  // 1. Admin Overview (Real live metrics, zero fake numbers)
  app.get('/api/admin/overview', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const daysParam = String(req.query.days || 'all');
    const now = Date.now();
    const cutoff =
      daysParam === '7' ? now - 7 * 86_400_000 : daysParam === '30' ? now - 30 * 86_400_000 : daysParam === '90' ? now - 90 * 86_400_000 : 0;

    const allAccounts = Object.values(registry.accounts);
    const nonAdminAccounts = allAccounts.filter((a) => !a.isAdmin);
    const filesArr = Object.values(registry.files);
    const totalStoredBytes = filesArr.reduce((acc, f) => acc + (f.fileSize || 0), 0);
    const uploadsArr = Object.values(registry.uploads);
    const activeSessions = Object.values(registry.sessions).filter((s) => s.status === 'active' && s.expiresAt > now).length;
    const activeRestrictions = registry.userRestrictions.filter((r) => r.active && (!r.expiresAt || r.expiresAt > now));
    const filteredPayments = cutoff ? registry.payments.filter((p) => p.createdAt >= cutoff) : registry.payments;

    res.json({
      totalUsers: allAccounts.length,
      verifiedUsers: allAccounts.filter((a) => Boolean(a.email || a.phoneMasked)).length,
      activeUsers: allAccounts.filter((a) => a.accountStatus === 'active').length,
      suspendedUsers: allAccounts.filter((a) => a.accountStatus === 'suspended').length,
      restrictedUsers: new Set(activeRestrictions.map((r) => r.uid)).size,
      newRegistrations: cutoff ? allAccounts.filter((a) => a.createdAt >= cutoff).length : allAccounts.length,
      totalStoredBytes,
      totalFiles: filesArr.length,
      freeUsers: nonAdminAccounts.filter((a) => a.planId === 'free').length,
      paidUsers: nonAdminAccounts.filter((a) => a.planId === 'basic_20' || a.planId === 'pro_30').length,
      activeSubscriptions: nonAdminAccounts.filter((a) => (a.subscriptionStatus || 'active') === 'active' && a.planId !== 'free').length,
      pendingPayments: filteredPayments.filter((p) => p.status === 'pending').length,
      approvedPayments: filteredPayments.filter((p) => p.status === 'approved').length,
      rejectedPayments: filteredPayments.filter((p) => p.status === 'rejected').length,
      pendingDeviceApprovals: Object.values(registry.deviceApprovals).filter((d) => d.status === 'pending' && d.expiresAt > now).length,
      openTickets: registry.tickets.filter((t) => t.status !== 'resolved').length,
      activeSessions,
      securityAlerts: registry.systemIncidents.filter((i) => i.status === 'open').length + registry.loginHistory.filter((l) => l.status === 'failed' && l.createdAt >= now - 86_400_000).length,
      uploadFailures: uploadsArr.filter((u) => u.status === 'failed').length,
      activeUploads: uploadsArr.filter((u) => u.status === 'active').length,
      blockedIps: Object.values(registry.ipBlocklist).filter((b) => b.active && (!b.expiresAt || b.expiresAt > now)).length,
      totalRevenueBDT: filteredPayments.filter((p) => p.status === 'approved').reduce((s, p) => s + p.amountBDT, 0),
      settings: registry.settings,
      generatedAt: now,
    });
  });

  // Backwards-compatible ops summary
  app.get('/api/admin/ops-summary', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    const fileList = Object.values(registry.files);
    const uploads = Object.values(registry.uploads);
    res.json({
      totalStoredBytes: fileList.reduce((acc, f) => acc + f.fileSize, 0),
      totalFileObjects: fileList.length,
      activeUploads: uploads.filter((u) => u.status === 'active').length,
      failedUploads: uploads.filter((u) => u.status === 'failed').length,
      completedUploads: uploads.filter((u) => u.status === 'completed').length,
      activeShares: Object.values(registry.shares).filter((s) => s.status === 'accepted').length,
      registeredPhones: Object.keys(registry.phoneDirectory).length,
      registeredAccounts: Object.keys(registry.accounts).length,
      ipStrictOneAccountPerIp: registry.settings.ipStrictOneAccountPerIp,
      uptimeSec: Math.round(process.uptime()),
      storageReady: fs.existsSync(VAULT_DIR),
    });
  });

  // 2. Users Management
  app.get('/api/admin/users', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const statusFilter = String(req.query.status || 'all');
    const planFilter = String(req.query.plan || 'all');
    const now = Date.now();

    const users = Object.values(registry.accounts)
      .map((a) => {
        const { usedBytes, fileCount } = getUserDiskUsageBytes(a.uid);
        const quotaBytes = registry.knownQuotas[a.uid] || a.quotaBytes || FREE_QUOTA_BYTES;
        const activeSessions = Object.values(registry.sessions).filter(
          (s) => s.uid === a.uid && s.status === 'active' && s.expiresAt > now,
        ).length;
        const activeRestrictions = registry.userRestrictions.filter(
          (r) => r.uid === a.uid && r.active && (!r.expiresAt || r.expiresAt > now),
        );
        const sec = registry.userSecurity[a.uid];
        const riskLevel = activeRestrictions.length > 0 || (sec?.lockUntil || 0) > now ? 'high' : (sec?.failedAttempts || 0) >= 2 ? 'medium' : 'low';
        return {
          uid: a.uid,
          displayName: a.displayName,
          email: a.emailMasked || (a.email ? maskEmail(a.email) : ''),
          phoneMasked: a.phoneMasked || '',
          authMode: a.authMode,
          isAdmin: a.isAdmin,
          accountStatus: a.accountStatus,
          planId: a.planId,
          subscriptionStatus: a.subscriptionStatus || 'active',
          subscriptionExpiresAt: a.subscriptionExpiresAt,
          usedBytes,
          quotaBytes,
          fileCount,
          activeSessions,
          uploadRestricted: activeRestrictions.some((r) => r.type === 'upload_restricted'),
          restrictions: activeRestrictions.map((r) => ({ id: r.id, type: r.type, reason: r.reason, expiresAt: r.expiresAt })),
          riskLevel,
          createdAt: a.createdAt,
          updatedAt: a.updatedAt,
        };
      })
      .filter((u) => {
        if (statusFilter !== 'all' && statusFilter !== 'restricted' && u.accountStatus !== statusFilter) return false;
        if (statusFilter === 'restricted' && u.restrictions.length === 0) return false;
        if (planFilter !== 'all' && u.planId !== planFilter) return false;
        if (q) {
          return (
            u.uid.toLowerCase().includes(q) ||
            u.displayName.toLowerCase().includes(q) ||
            u.email.toLowerCase().includes(q) ||
            u.phoneMasked.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.createdAt - a.createdAt);

    res.json({ users });
  });

  app.get('/api/admin/users/:uid', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const uid = req.params.uid;
    const acc = registry.accounts[uid];
    if (!acc) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }
    const { usedBytes, fileCount } = getUserDiskUsageBytes(uid);
    res.json({
      account: {
        uid: acc.uid,
        displayName: acc.displayName,
        email: acc.emailMasked || (acc.email ? maskEmail(acc.email) : ''),
        phoneMasked: acc.phoneMasked || '',
        authMode: acc.authMode,
        isAdmin: acc.isAdmin,
        accountStatus: acc.accountStatus,
        planId: acc.planId,
        subscriptionStatus: acc.subscriptionStatus || 'active',
        subscriptionExpiresAt: acc.subscriptionExpiresAt,
        quotaBytes: registry.knownQuotas[uid] || acc.quotaBytes || FREE_QUOTA_BYTES,
        usedBytes,
        fileCount,
        createdAt: acc.createdAt,
      },
      restrictions: registry.userRestrictions.filter((r) => r.uid === uid),
      payments: registry.payments.filter((p) => p.ownerId === uid),
      subscriptionHistory: registry.subscriptionHistory.filter((h) => h.uid === uid),
      sessions: Object.values(registry.sessions).filter((s) => s.uid === uid).slice(0, 20),
      loginHistory: registry.loginHistory.filter((l) => l.uid === uid).slice(0, 20),
    });
  });

  app.post('/api/admin/users/:uid/status', jsonParser, requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const uid = req.params.uid;
    const { status, reason } = req.body || {};
    if (status !== 'active' && status !== 'suspended') {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }
    const acc = registry.accounts[uid];
    if (!acc) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (acc.isAdmin && status === 'suspended') {
      res.status(400).json({ error: 'Cannot suspend an administrator account.' });
      return;
    }
    acc.accountStatus = status;
    acc.updatedAt = Date.now();
    if (status === 'suspended') {
      Object.values(registry.sessions).forEach((s) => {
        if (s.uid === uid && s.status === 'active') {
          s.status = 'revoked';
          s.revokedReason = 'account_suspended';
          s.revokedAt = Date.now();
        }
      });
    }
    pushNotification(
      uid,
      'security',
      status === 'suspended' ? 'Account suspended' : 'Account reactivated',
      status === 'suspended'
        ? `Your account was suspended by an administrator.${reason ? ` Reason: ${String(reason).slice(0, 200)}` : ''}`
        : 'Your ACNOBASE account access has been restored.',
    );
    writeAuditLog(req.authUser!.uid, `user_${status}`, uid, `Set ${uid} status to ${status}${reason ? ` (${String(reason).slice(0, 120)})` : ''}`);
    saveRegistry();
    res.json({ ok: true, accountStatus: status });
  });

  app.post('/api/admin/users/:uid/revoke-sessions', jsonParser, requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const uid = req.params.uid;
    const now = Date.now();
    let count = 0;
    Object.values(registry.sessions).forEach((s) => {
      if (s.uid === uid && s.status === 'active') {
        s.status = 'revoked';
        s.revokedReason = 'admin_force_logout';
        s.revokedAt = now;
        count += 1;
      }
    });
    pushNotification(uid, 'security', 'Sessions revoked', 'An administrator signed out your active sessions for security.');
    writeAuditLog(req.authUser!.uid, 'user_sessions_revoked', uid, `Revoked ${count} active session(s) for ${uid}`);
    saveRegistry();
    res.json({ ok: true, revokedCount: count });
  });

  app.post('/api/admin/users/:uid/notify', jsonParser, requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const uid = req.params.uid;
    const { title, message, type } = req.body || {};
    if (!title || !message) {
      res.status(400).json({ error: 'Title and message are required.' });
      return;
    }
    const validType = ['share', 'payment', 'security', 'storage', 'announcement', 'support'].includes(type) ? type : 'announcement';
    pushNotification(uid, validType, String(title).slice(0, 160), String(message).slice(0, 500));
    writeAuditLog(req.authUser!.uid, 'user_notified', uid, `Sent notification "${String(title).slice(0, 80)}" to ${uid}`);
    saveRegistry();
    res.json({ ok: true });
  });

  app.post('/api/admin/users/bulk-action', jsonParser, requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const { uids, action, reason } = req.body || {};
    if (!Array.isArray(uids) || uids.length === 0 || uids.length > 100) {
      res.status(400).json({ error: 'Provide 1–100 user IDs.' });
      return;
    }
    if (!['suspend', 'reactivate', 'disable_uploads', 'restore_uploads', 'force_logout'].includes(action)) {
      res.status(400).json({ error: 'Invalid bulk action.' });
      return;
    }
    const now = Date.now();
    let affected = 0;
    for (const uid of uids) {
      const acc = registry.accounts[uid];
      if (!acc || acc.isAdmin) continue;
      if (action === 'suspend') acc.accountStatus = 'suspended';
      if (action === 'reactivate') acc.accountStatus = 'active';
      if (action === 'force_logout' || action === 'suspend') {
        Object.values(registry.sessions).forEach((s) => {
          if (s.uid === uid && s.status === 'active') {
            s.status = 'revoked';
            s.revokedReason = `admin_bulk_${action}`;
            s.revokedAt = now;
          }
        });
      }
      if (action === 'disable_uploads') {
        registry.userRestrictions.unshift({
          id: `rst_${crypto.randomBytes(6).toString('hex')}`,
          uid,
          type: 'upload_restricted',
          reason: String(reason || 'Bulk upload restriction by admin').slice(0, 240),
          active: true,
          createdBy: req.authUser!.uid,
          createdAt: now,
        });
      }
      if (action === 'restore_uploads') {
        registry.userRestrictions.forEach((r) => {
          if (r.uid === uid && r.active && r.type === 'upload_restricted') {
            r.active = false;
            r.releasedBy = req.authUser!.uid;
            r.releasedAt = now;
          }
        });
      }
      acc.updatedAt = now;
      affected += 1;
    }
    writeAuditLog(req.authUser!.uid, `bulk_${action}`, 'multiple', `Applied ${action} to ${affected} user(s)`);
    saveRegistry();
    res.json({ ok: true, affected });
  });

  // 3. User Restrictions & Release Center
  app.get('/api/admin/restrictions', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    const items = registry.userRestrictions.map((r) => ({
      ...r,
      displayName: registry.accounts[r.uid]?.displayName || r.uid,
    }));
    res.json({ restrictions: items });
  });

  app.post('/api/admin/restrictions', jsonParser, requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const { uid, type, reason, expiresHours } = req.body || {};
    const validTypes: RestrictionType[] = ['suspended', 'login_restricted', 'upload_restricted', 'sharing_restricted', 'new_session_restricted'];
    if (!uid || !registry.accounts[uid] || !validTypes.includes(type) || !reason) {
      res.status(400).json({ error: 'Valid target user, restriction type, and reason are required.' });
      return;
    }
    if (registry.accounts[uid].isAdmin) {
      res.status(400).json({ error: 'Cannot restrict an administrator account.' });
      return;
    }
    const now = Date.now();
    const hours = Number(expiresHours);
    const entry: ServerUserRestriction = {
      id: `rst_${crypto.randomBytes(6).toString('hex')}`,
      uid,
      type,
      reason: String(reason).slice(0, 300),
      active: true,
      createdBy: req.authUser!.uid,
      createdAt: now,
      expiresAt: Number.isFinite(hours) && hours > 0 ? now + hours * 3_600_000 : undefined,
    };
    registry.userRestrictions.unshift(entry);
    if (type === 'suspended') {
      registry.accounts[uid].accountStatus = 'suspended';
    }
    pushNotification(uid, 'security', 'Account restriction applied', `${type.replace(/_/g, ' ')}: ${entry.reason}`);
    writeAuditLog(req.authUser!.uid, 'restriction_applied', uid, `Applied ${type} to ${uid}: ${entry.reason}`);
    saveRegistry();
    res.status(201).json({ restriction: entry });
  });

  app.post('/api/admin/restrictions/:id/release', jsonParser, requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const r = registry.userRestrictions.find((x) => x.id === req.params.id);
    if (!r) {
      res.status(404).json({ error: 'Restriction not found.' });
      return;
    }
    if (!r.active) {
      res.json({ ok: true, restriction: r });
      return;
    }
    r.active = false;
    r.releasedBy = req.authUser!.uid;
    r.releasedAt = Date.now();
    r.releaseNote = typeof req.body?.note === 'string' ? req.body.note.slice(0, 240) : '';
    if (r.type === 'suspended' && registry.accounts[r.uid] && !hasActiveRestriction(r.uid, 'suspended')) {
      registry.accounts[r.uid].accountStatus = 'active';
      registry.accounts[r.uid].updatedAt = Date.now();
    }
    pushNotification(r.uid, 'security', 'Account restriction released', `Your ${r.type.replace(/_/g, ' ')} restriction has been removed.`);
    writeAuditLog(req.authUser!.uid, 'restriction_released', r.uid, `Released ${r.type} (${r.id}) for ${r.uid}`);
    saveRegistry();
    res.json({ ok: true, restriction: r });
  });

  // 4. IP Management & Controls
  app.get('/api/admin/ips', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    res.json({
      ipRecords: Object.values(registry.ipSecurity).sort((a, b) => b.lastSeenAt - a.lastSeenAt),
      allowlist: Object.values(registry.ipAllowlist).sort((a, b) => b.createdAt - a.createdAt),
      blocklist: Object.values(registry.ipBlocklist).sort((a, b) => b.createdAt - a.createdAt),
      ipStrictOneAccountPerIp: registry.settings.ipStrictOneAccountPerIp,
    });
  });

  app.post('/api/admin/ips/block', jsonParser, requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const { ipHash, ipMasked, reason, expiresHours } = req.body || {};
    if (!ipHash || typeof ipHash !== 'string') {
      res.status(400).json({ error: 'IP identifier hash required.' });
      return;
    }
    const now = Date.now();
    const hours = Number(expiresHours);
    const id = `ipb_${crypto.randomBytes(6).toString('hex')}`;
    const entry: ServerIpListEntry = {
      id,
      ipHash,
      ipMasked: typeof ipMasked === 'string' && ipMasked ? ipMasked : ipHash.slice(0, 12),
      reason: String(reason || 'Temporary administrative restriction').slice(0, 240),
      createdBy: req.authUser!.uid,
      createdAt: now,
      expiresAt: Number.isFinite(hours) && hours > 0 ? now + hours * 3_600_000 : now + 24 * 3_600_000,
      active: true,
    };
    registry.ipBlocklist[id] = entry;
    writeAuditLog(req.authUser!.uid, 'ip_blocked', entry.ipMasked, `Blocked IP ${entry.ipMasked}: ${entry.reason}`);
    saveRegistry();
    res.status(201).json({ entry });
  });

  app.post('/api/admin/ips/unblock', jsonParser, requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const { id } = req.body || {};
    const entry = registry.ipBlocklist[id];
    if (!entry) {
      res.status(404).json({ error: 'Blocklist entry not found.' });
      return;
    }
    entry.active = false;
    writeAuditLog(req.authUser!.uid, 'ip_unblocked', entry.ipMasked, `Unblocked IP ${entry.ipMasked}`);
    saveRegistry();
    res.json({ ok: true });
  });

  app.post('/api/admin/ips/allow', jsonParser, requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const { ipHash, ipMasked, reason } = req.body || {};
    if (!ipHash || typeof ipHash !== 'string') {
      res.status(400).json({ error: 'IP hash or address required.' });
      return;
    }
    const finalHash = /^[a-f0-9]{64}$/i.test(ipHash) ? ipHash : hashIp(ipHash);
    const id = `ipa_${crypto.randomBytes(6).toString('hex')}`;
    const entry: ServerIpListEntry = {
      id,
      ipHash: finalHash,
      ipMasked: typeof ipMasked === 'string' && ipMasked ? ipMasked : maskIp(ipHash),
      reason: String(reason || 'Trusted network allowlist').slice(0, 240),
      createdBy: req.authUser!.uid,
      createdAt: Date.now(),
      active: true,
    };
    registry.ipAllowlist[id] = entry;
    writeAuditLog(req.authUser!.uid, 'ip_allowlisted', entry.ipMasked, `Allowlisted IP ${entry.ipMasked}: ${entry.reason}`);
    saveRegistry();
    res.status(201).json({ entry });
  });

  app.delete('/api/admin/ips/allow/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const entry = registry.ipAllowlist[req.params.id];
    if (!entry) {
      res.status(404).json({ error: 'Allowlist entry not found.' });
      return;
    }
    delete registry.ipAllowlist[req.params.id];
    writeAuditLog(req.authUser!.uid, 'ip_allowlist_removed', entry.ipMasked, `Removed IP ${entry.ipMasked} from allowlist`);
    saveRegistry();
    res.json({ ok: true });
  });

  app.post('/api/admin/ips/flag', jsonParser, requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const { ipHash, flagged, reason } = req.body || {};
    const rec = registry.ipSecurity[ipHash];
    if (!rec) {
      res.status(404).json({ error: 'IP record not found.' });
      return;
    }
    rec.flagged = Boolean(flagged);
    rec.flagReason = typeof reason === 'string' ? reason.slice(0, 240) : undefined;
    rec.riskLevel = rec.flagged ? 'high' : 'low';
    writeAuditLog(req.authUser!.uid, rec.flagged ? 'ip_flagged' : 'ip_unflagged', rec.ipMasked, `${rec.flagged ? 'Flagged' : 'Cleared'} IP ${rec.ipMasked}`);
    saveRegistry();
    res.json({ ok: true, record: rec });
  });

  app.post('/api/admin/ip-policy', jsonParser, requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    if (typeof req.body?.ipStrictOneAccountPerIp === 'boolean') {
      registry.settings.ipStrictOneAccountPerIp = req.body.ipStrictOneAccountPerIp;
      writeAuditLog(req.authUser!.uid, 'ip_policy_updated', 'global', `Set one-account-per-IP restriction to ${req.body.ipStrictOneAccountPerIp}`);
      saveRegistry();
    }
    res.json({ ok: true, ipStrictOneAccountPerIp: registry.settings.ipStrictOneAccountPerIp });
  });

  // 5. Device & Session Management (Owner approval control preserved!)
  app.get('/api/admin/devices', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    res.json({
      pendingApprovals: Object.values(registry.deviceApprovals)
        .filter((d) => d.status === 'pending')
        .map((d) => ({
          approvalId: d.approvalId,
          uid: d.uid,
          displayName: registry.accounts[d.uid]?.displayName || d.uid,
          deviceName: d.deviceName,
          browser: d.browser,
          os: d.os,
          ipHashShort: d.ipHash.slice(0, 8),
          riskReason: d.riskReason,
          requestedAt: d.requestedAt,
          expiresAt: d.expiresAt,
        })),
      sessions: Object.values(registry.sessions)
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 100)
        .map((s) => ({
          sessionId: s.sessionId,
          uid: s.uid,
          displayName: registry.accounts[s.uid]?.displayName || s.uid,
          deviceId: s.deviceId,
          authMode: s.authMode,
          isAdmin: s.isAdmin,
          ipHashShort: s.ipHash.slice(0, 8),
          status: s.status,
          revokedReason: s.revokedReason,
          createdAt: s.createdAt,
          expiresAt: s.expiresAt,
        })),
    });
  });

  app.post('/api/admin/sessions/:sessionId/revoke', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const s = registry.sessions[req.params.sessionId];
    if (!s) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    s.status = 'revoked';
    s.revokedReason = 'admin_revoked';
    s.revokedAt = Date.now();
    pushNotification(s.uid, 'security', 'Session ended', 'An administrator revoked an active session on your account.');
    writeAuditLog(req.authUser!.uid, 'session_revoked', s.uid, `Revoked session ${s.sessionId} for ${s.uid}`);
    saveRegistry();
    res.json({ ok: true });
  });

  // 6. Subscriptions & Quota Management (Atomic updates + full history!)
  app.get('/api/admin/subscriptions', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    const subscriptions = Object.values(registry.accounts).map((a) => {
      const { usedBytes } = getUserDiskUsageBytes(a.uid);
      const quotaBytes = registry.knownQuotas[a.uid] || a.quotaBytes || FREE_QUOTA_BYTES;
      return {
        uid: a.uid,
        displayName: a.displayName,
        email: a.emailMasked || (a.email ? maskEmail(a.email) : ''),
        phoneMasked: a.phoneMasked || '',
        planId: a.planId,
        status: a.subscriptionStatus || 'active',
        quotaBytes,
        usedBytes,
        overQuota: usedBytes > quotaBytes,
        startsAt: a.subscriptionStartsAt,
        expiresAt: a.subscriptionExpiresAt,
        updatedAt: a.updatedAt,
      };
    });
    res.json({
      subscriptions,
      history: registry.subscriptionHistory.slice(0, 150),
    });
  });

  app.post('/api/admin/subscriptions/update', jsonParser, requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const { uid, action, planId, extendDays, customQuotaGB, reason } = req.body || {};
    const acc = registry.accounts[uid];
    if (!acc) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }
    const cleanReason = String(reason || '').trim().slice(0, 300);
    if (!cleanReason) {
      res.status(400).json({ error: 'A clear reason is required for every manual subscription or quota change.' });
      return;
    }

    const now = Date.now();
    const prevPlan = acc.planId;
    const prevQuota = registry.knownQuotas[uid] || acc.quotaBytes || FREE_QUOTA_BYTES;
    let nextPlan = acc.planId;
    let nextQuota = prevQuota;
    let nextStatus: 'active' | 'pending' | 'expired' | 'cancelled' = acc.subscriptionStatus || 'active';
    let nextExpiry = acc.subscriptionExpiresAt;

    if (action === 'upgrade' || action === 'downgrade' || action === 'activate' || action === 'renew') {
      if (!['free', 'basic_20', 'pro_30'].includes(planId)) {
        res.status(400).json({ error: 'Invalid plan selected.' });
        return;
      }
      nextPlan = planId;
      nextQuota = PLAN_META[nextPlan].quotaBytes;
      nextStatus = 'active';
      acc.subscriptionStartsAt = now;
      nextExpiry = nextPlan === 'free' ? undefined : now + 30 * 86_400_000;
    } else if (action === 'assign_free') {
      nextPlan = 'free';
      nextQuota = PLAN_META.free.quotaBytes;
      nextStatus = 'active';
      nextExpiry = undefined;
    } else if (action === 'cancel') {
      nextStatus = 'cancelled';
    } else if (action === 'extend') {
      const days = Number(extendDays);
      if (!Number.isFinite(days) || days < 1 || days > 365) {
        res.status(400).json({ error: 'Extend days must be between 1 and 365.' });
        return;
      }
      const base = nextExpiry && nextExpiry > now ? nextExpiry : now;
      nextExpiry = base + days * 86_400_000;
      nextStatus = 'active';
    } else if (action === 'custom_quota') {
      const gb = Number(customQuotaGB);
      if (!Number.isFinite(gb) || gb < 1 || gb > 2000) {
        res.status(400).json({ error: 'Custom quota must be between 1 and 2000 GB.' });
        return;
      }
      nextQuota = Math.round(gb * 1024 * 1024 * 1024);
    } else {
      res.status(400).json({ error: 'Invalid subscription action.' });
      return;
    }

    acc.planId = nextPlan;
    acc.quotaBytes = nextQuota;
    acc.subscriptionStatus = nextStatus;
    acc.subscriptionExpiresAt = nextExpiry;
    acc.updatedAt = now;
    registry.knownQuotas[uid] = nextQuota;

    registry.subscriptionHistory.unshift({
      id: `sh_${crypto.randomBytes(6).toString('hex')}`,
      uid,
      action,
      previousPlan: prevPlan,
      newPlan: nextPlan,
      previousQuotaBytes: prevQuota,
      newQuotaBytes: nextQuota,
      reason: cleanReason,
      adminId: req.authUser!.uid,
      createdAt: now,
    });
    registry.storageEvents.unshift({
      id: `se_${crypto.randomBytes(6).toString('hex')}`,
      ownerId: uid,
      eventType: 'quota_upgraded',
      deltaBytes: nextQuota - prevQuota,
      note: `Admin ${action}: ${prevPlan} → ${nextPlan} (${cleanReason})`,
      createdAt: now,
    });
    pushNotification(
      uid,
      'payment',
      'Subscription updated',
      `Your ACNOBASE plan is now ${nextPlan} (${Math.round(nextQuota / (1024 ** 3))} GB). Existing files are never deleted.`,
    );
    writeAuditLog(req.authUser!.uid, `subscription_${action}`, uid, `${prevPlan}→${nextPlan}, quota ${Math.round(prevQuota / 1024 ** 3)}GB→${Math.round(nextQuota / 1024 ** 3)}GB: ${cleanReason}`);
    saveRegistry();
    res.json({ ok: true, subscription: acc });
  });

  app.post('/api/admin/subscriptions/:uid/recalculate', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const uid = req.params.uid;
    const { usedBytes, fileCount } = getUserDiskUsageBytes(uid);
    writeAuditLog(req.authUser!.uid, 'storage_recalculated', uid, `Recalculated ${uid}: ${usedBytes} bytes across ${fileCount} files`);
    saveRegistry();
    res.json({ ok: true, usedBytes, fileCount });
  });

  // 7. Payment Application Approval Center (Atomic, duplicate & double-approval safe)
  app.get('/api/admin/payments', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    const txCounts: Record<string, number> = {};
    registry.payments.forEach((p) => {
      const key = p.transactionId.toLowerCase();
      txCounts[key] = (txCounts[key] || 0) + 1;
    });
    const payments = registry.payments.map((p) => ({
      ...p,
      duplicateFlag: txCounts[p.transactionId.toLowerCase()] > 1,
      expectedAmountBDT: PLAN_META[p.planId]?.priceBDT || 0,
      amountMatches: p.amountBDT === (PLAN_META[p.planId]?.priceBDT || 0),
    }));
    res.json({ payments, transactions: Object.values(registry.paymentTransactions) });
  });

  app.post('/api/admin/payments/:id/decision', jsonParser, requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const appRec = registry.payments.find((p) => p.id === req.params.id);
    if (!appRec) {
      res.status(404).json({ error: 'Payment application not found.' });
      return;
    }
    const { decision, reviewNote } = req.body || {};
    if (!['approved', 'rejected', 'needs_info'].includes(decision)) {
      res.status(400).json({ error: 'Invalid payment decision.' });
      return;
    }
    if (appRec.status === 'approved' || appRec.status === 'rejected') {
      res.status(409).json({ error: `This payment application has already been ${appRec.status}.` });
      return;
    }

    const note = typeof reviewNote === 'string' ? reviewNote.trim().slice(0, 300) : '';
    const now = Date.now();

    if (decision === 'approved') {
      const expected = PLAN_META[appRec.planId];
      if (!expected || appRec.amountBDT !== expected.priceBDT) {
        res.status(400).json({ error: 'Payment amount does not match the selected plan price.' });
        return;
      }
      const txKey = appRec.transactionId.toLowerCase();
      if (registry.paymentTransactions[txKey]) {
        res.status(409).json({ error: 'Duplicate transaction ID: this transaction has already been approved.' });
        return;
      }

      registry.paymentTransactions[txKey] = {
        id: appRec.transactionId,
        applicationId: appRec.id,
        ownerId: appRec.ownerId,
        planId: appRec.planId,
        amountBDT: appRec.amountBDT,
        method: appRec.method,
        approvedBy: req.authUser!.uid,
        createdAt: now,
      };

      const acc = ensureAccountTracked(appRec.ownerId, appRec.userEmail, 'manual');
      const prevPlan = acc.planId;
      const prevQuota = registry.knownQuotas[appRec.ownerId] || acc.quotaBytes || FREE_QUOTA_BYTES;
      acc.planId = appRec.planId;
      acc.quotaBytes = expected.quotaBytes;
      acc.subscriptionStatus = 'active';
      acc.subscriptionStartsAt = now;
      acc.subscriptionExpiresAt = now + 30 * 86_400_000;
      acc.updatedAt = now;
      registry.knownQuotas[appRec.ownerId] = expected.quotaBytes;

      registry.subscriptionHistory.unshift({
        id: `sh_${crypto.randomBytes(6).toString('hex')}`,
        uid: appRec.ownerId,
        action: 'payment_approved',
        previousPlan: prevPlan,
        newPlan: appRec.planId,
        previousQuotaBytes: prevQuota,
        newQuotaBytes: expected.quotaBytes,
        reason: `Approved TxID ${appRec.transactionId} (${appRec.method})`,
        adminId: req.authUser!.uid,
        paymentId: appRec.id,
        createdAt: now,
      });
      registry.storageEvents.unshift({
        id: `se_${crypto.randomBytes(6).toString('hex')}`,
        ownerId: appRec.ownerId,
        eventType: 'quota_upgraded',
        deltaBytes: expected.quotaBytes - prevQuota,
        note: `Payment ${appRec.transactionId} approved (${expected.storageGB} GB)`,
        createdAt: now,
      });
    }

    appRec.status = decision;
    appRec.reviewNote = note;
    appRec.reviewedBy = req.authUser!.uid;
    appRec.updatedAt = now;

    pushNotification(
      appRec.ownerId,
      'payment',
      decision === 'approved' ? 'Payment approved' : decision === 'rejected' ? 'Payment rejected' : 'More payment info requested',
      decision === 'approved'
        ? `Your ${appRec.planId} plan is active. Transaction ${appRec.transactionId} verified.`
        : `Transaction ${appRec.transactionId} status: ${decision}.${note ? ` Note: ${note}` : ''}`,
    );
    writeAuditLog(req.authUser!.uid, `payment_${decision}`, appRec.id, `${decision.toUpperCase()} TxID ${appRec.transactionId} (${appRec.amountBDT} BDT) for ${appRec.ownerId}`);
    saveRegistry();
    res.json({ ok: true, payment: appRec });
  });

  // 8. Storage Operations (NO private file content browser!)
  app.get('/api/admin/storage', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    const byCategory: Record<string, number> = {};
    Object.values(registry.files).forEach((f) => {
      byCategory[f.fileType] = (byCategory[f.fileType] || 0) + f.fileSize;
    });
    const perUser = Object.values(registry.accounts).map((a) => {
      const { usedBytes, fileCount } = getUserDiskUsageBytes(a.uid);
      const quotaBytes = registry.knownQuotas[a.uid] || a.quotaBytes || FREE_QUOTA_BYTES;
      return {
        uid: a.uid,
        displayName: a.displayName,
        planId: a.planId,
        usedBytes,
        quotaBytes,
        fileCount,
        overQuota: usedBytes > quotaBytes,
      };
    });
    const uploads = Object.values(registry.uploads).map((u) => ({
      uploadId: u.uploadId,
      ownerId: u.ownerId,
      mimeType: u.mimeType,
      expectedSize: u.expectedSize,
      uploadedBytes: u.uploadedBytes,
      status: u.status,
      updatedAt: u.updatedAt,
    }));
    res.json({
      totalStoredBytes: Object.values(registry.files).reduce((s, f) => s + f.fileSize, 0),
      totalAllocatedBytes: perUser.reduce((s, u) => s + u.quotaBytes, 0),
      byCategory,
      perUser,
      uploads: uploads.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 100),
    });
  });

  app.post('/api/admin/storage/uploads/:uploadId/cancel', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const u = registry.uploads[req.params.uploadId];
    if (!u) {
      res.status(404).json({ error: 'Upload session not found.' });
      return;
    }
    u.status = 'cancelled';
    u.updatedAt = Date.now();
    try {
      const chunkDir = safeResolve(TEMP_DIR, u.uploadId);
      if (fs.existsSync(chunkDir)) fs.rmSync(chunkDir, { recursive: true, force: true });
    } catch {
      // Ignore temp cleanup failure
    }
    writeAuditLog(req.authUser!.uid, 'upload_cancelled', u.ownerId, `Cancelled incomplete upload ${u.uploadId}`);
    saveRegistry();
    res.json({ ok: true });
  });

  // 9. File Sharing Oversight (metadata only — never file contents)
  app.get('/api/admin/shares', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    const shares = Object.values(registry.shares).map((s) => ({
      shareId: s.shareId,
      ownerId: s.ownerId,
      ownerName: s.ownerName,
      recipientId: s.recipientId,
      recipientMasked: s.recipientMasked,
      resourceType: s.resourceType,
      permission: s.permission,
      status: s.status,
      expiresAt: s.expiresAt,
      createdAt: s.createdAt,
    }));
    res.json({ shares: shares.sort((a, b) => b.createdAt - a.createdAt) });
  });

  app.post('/api/admin/shares/:shareId/revoke', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const s = registry.shares[req.params.shareId];
    if (!s) {
      res.status(404).json({ error: 'Share record not found.' });
      return;
    }
    s.status = 'revoked';
    s.updatedAt = Date.now();
    writeAuditLog(req.authUser!.uid, 'share_revoked', s.ownerId, `Revoked share ${s.shareId}`);
    saveRegistry();
    res.json({ ok: true });
  });

  // 10. Support Tickets
  app.get('/api/admin/tickets', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    res.json({ tickets: registry.tickets });
  });

  app.post('/api/admin/tickets/:id/update', jsonParser, requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const t = registry.tickets.find((x) => x.id === req.params.id);
    if (!t) {
      res.status(404).json({ error: 'Support ticket not found.' });
      return;
    }
    const { status, priority, adminReply, internalNote } = req.body || {};
    if (status && ['open', 'in_progress', 'escalated', 'resolved'].includes(status)) t.status = status;
    if (priority && ['low', 'medium', 'high', 'urgent'].includes(priority)) t.priority = priority;
    if (typeof adminReply === 'string') t.adminReply = adminReply.trim().slice(0, 1000);
    if (typeof internalNote === 'string') t.internalNote = internalNote.trim().slice(0, 1000);
    t.updatedAt = Date.now();
    pushNotification(t.ownerId, 'support', `Ticket updated: ${t.subject}`, t.adminReply || `Status changed to ${t.status}.`);
    writeAuditLog(req.authUser!.uid, 'ticket_updated', t.id, `Updated ticket ${t.id} to ${t.status}`);
    saveRegistry();
    res.json({ ok: true, ticket: t });
  });

  // 11. Announcements & Broadcast Notifications
  app.get('/api/admin/announcements', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    res.json({ announcements: registry.announcements });
  });

  app.post('/api/admin/announcements', jsonParser, requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const { title, message, severity, active, scheduledFor } = req.body || {};
    if (!title || !message) {
      res.status(400).json({ error: 'Title and message are required.' });
      return;
    }
    const now = Date.now();
    const item: ServerAnnouncement = {
      id: `ann_${crypto.randomBytes(6).toString('hex')}`,
      title: String(title).trim().slice(0, 160),
      message: String(message).trim().slice(0, 1000),
      severity: ['info', 'warning', 'emergency'].includes(severity) ? severity : 'info',
      active: active !== false,
      scheduledFor: typeof scheduledFor === 'number' && scheduledFor > now ? scheduledFor : undefined,
      createdBy: req.authUser!.uid,
      createdAt: now,
      updatedAt: now,
    };
    registry.announcements.unshift(item);
    writeAuditLog(req.authUser!.uid, 'announcement_created', item.id, `Created ${item.severity} announcement: ${item.title}`);
    saveRegistry();
    res.status(201).json({ announcement: item });
  });

  app.patch('/api/admin/announcements/:id', jsonParser, requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const item = registry.announcements.find((a) => a.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }
    if (typeof req.body?.title === 'string') item.title = req.body.title.trim().slice(0, 160);
    if (typeof req.body?.message === 'string') item.message = req.body.message.trim().slice(0, 1000);
    if (['info', 'warning', 'emergency'].includes(req.body?.severity)) item.severity = req.body.severity;
    if (typeof req.body?.active === 'boolean') item.active = req.body.active;
    item.updatedAt = Date.now();
    writeAuditLog(req.authUser!.uid, 'announcement_updated', item.id, `Updated announcement ${item.title} (active=${item.active})`);
    saveRegistry();
    res.json({ ok: true, announcement: item });
  });

  app.delete('/api/admin/announcements/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const idx = registry.announcements.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }
    const [removed] = registry.announcements.splice(idx, 1);
    writeAuditLog(req.authUser!.uid, 'announcement_deleted', removed.id, `Deleted announcement ${removed.title}`);
    saveRegistry();
    res.json({ ok: true });
  });

  app.post('/api/admin/notifications/broadcast', jsonParser, requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const { title, message, type, targetUids } = req.body || {};
    if (!title || !message) {
      res.status(400).json({ error: 'Title and message are required.' });
      return;
    }
    const validType = ['share', 'payment', 'security', 'storage', 'announcement', 'support'].includes(type) ? type : 'announcement';
    const recipients =
      Array.isArray(targetUids) && targetUids.length > 0
        ? targetUids.filter((u: unknown) => typeof u === 'string' && registry.accounts[u])
        : Object.keys(registry.accounts);
    recipients.forEach((uid: string) => pushNotification(uid, validType, String(title).slice(0, 160), String(message).slice(0, 500)));
    writeAuditLog(req.authUser!.uid, 'notification_broadcast', 'global', `Sent "${String(title).slice(0, 80)}" to ${recipients.length} user(s)`);
    saveRegistry();
    res.json({ ok: true, sentCount: recipients.length });
  });

  // 12. Security Command Center
  app.get('/api/admin/security', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    const now = Date.now();
    res.json({
      incidents: registry.systemIncidents,
      failedLogins: registry.loginHistory.filter((l) => l.status === 'failed').slice(0, 60),
      recentLogins: registry.loginHistory.slice(0, 60),
      lockedAccounts: Object.values(registry.userSecurity)
        .filter((s) => s.lockUntil > now)
        .map((s) => ({ uid: s.uid, displayName: registry.accounts[s.uid]?.displayName || s.uid, lockUntil: s.lockUntil })),
      multiAccountIps: Object.values(registry.ipSecurity).filter((ip) => ip.associatedUids.length > 1 || ip.flagged),
      settings: registry.settings,
    });
  });

  app.post('/api/admin/security/incidents/:id/resolve', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const inc = registry.systemIncidents.find((i) => i.id === req.params.id);
    if (!inc) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }
    inc.status = 'resolved';
    inc.resolvedBy = req.authUser!.uid;
    inc.resolvedAt = Date.now();
    writeAuditLog(req.authUser!.uid, 'incident_resolved', inc.id, `Resolved incident: ${inc.title}`);
    saveRegistry();
    res.json({ ok: true });
  });

  // 13. System Health (real measured runtime metrics only)
  app.get('/api/admin/health', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    const mem = process.memoryUsage();
    res.json({
      uptimeSec: Math.round(process.uptime()),
      memoryRssBytes: mem.rss,
      memoryHeapUsedBytes: mem.heapUsed,
      memoryHeapTotalBytes: mem.heapTotal,
      vaultReady: fs.existsSync(VAULT_DIR),
      registryReady: fs.existsSync(REGISTRY_PATH),
      activeUploads: Object.values(registry.uploads).filter((u) => u.status === 'active').length,
      failedUploads: Object.values(registry.uploads).filter((u) => u.status === 'failed').length,
      activeSessions: Object.values(registry.sessions).filter((s) => s.status === 'active').length,
      totalAuditLogs: registry.adminAuditLogs.length,
      nodeVersion: process.version,
      checkedAt: Date.now(),
    });
  });

  // 14. Immutable Audit Logs
  app.get('/api/admin/audit-logs', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const logs = q
      ? registry.adminAuditLogs.filter(
          (l) =>
            l.action.toLowerCase().includes(q) ||
            l.summary.toLowerCase().includes(q) ||
            l.adminId.toLowerCase().includes(q) ||
            l.targetId.toLowerCase().includes(q),
        )
      : registry.adminAuditLogs;
    res.json({ logs: logs.slice(0, 500) });
  });

  // 15. System Settings & Emergency Controls
  app.get('/api/admin/settings', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    res.json({ settings: registry.settings });
  });

  app.post('/api/admin/settings', jsonParser, requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const b = req.body || {};
    const boolKeys: Array<keyof ServerSettings> = [
      'maintenanceMode',
      'registrationEnabled',
      'uploadsEnabled',
      'paymentsEnabled',
      'sharingEnabled',
      'publicLinksEnabled',
      'ipStrictOneAccountPerIp',
    ];
    boolKeys.forEach((k) => {
      if (typeof b[k] === 'boolean') {
        (registry.settings as unknown as Record<string, unknown>)[k] = b[k];
      }
    });
    if (typeof b.maxFileSizeMB === 'number' && b.maxFileSizeMB >= 10 && b.maxFileSizeMB <= 51200) {
      registry.settings.maxFileSizeMB = Math.round(b.maxFileSizeMB);
    }
    if (typeof b.maxConcurrentUploads === 'number' && b.maxConcurrentUploads >= 1 && b.maxConcurrentUploads <= 20) {
      registry.settings.maxConcurrentUploads = Math.round(b.maxConcurrentUploads);
    }
    if (typeof b.gracePeriodDays === 'number' && b.gracePeriodDays >= 0 && b.gracePeriodDays <= 30) {
      registry.settings.gracePeriodDays = Math.round(b.gracePeriodDays);
    }
    if (typeof b.receiverNumber === 'string') {
      registry.settings.receiverNumber = b.receiverNumber.trim().slice(0, 30);
    }
    if (typeof b.paymentInstructions === 'string') {
      registry.settings.paymentInstructions = b.paymentInstructions.trim().slice(0, 600);
    }
    writeAuditLog(req.authUser!.uid, 'settings_updated', 'global', 'Updated platform operational & emergency settings');
    saveRegistry();
    res.json({ ok: true, settings: registry.settings });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ACNOBASE server running on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start ACNOBASE server:', err);
  process.exit(1);
});
