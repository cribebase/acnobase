import { auth } from './firebase';

// Manual/admin session token is kept strictly in JS memory (never localStorage/sessionStorage)
let manualToken: string | null = null;
let onSessionRevokedHandler: ((message: string) => void) | null = null;

export function setManualSessionToken(token: string | null): void {
  manualToken = token;
}

export function getManualSessionToken(): string | null {
  return manualToken;
}

export function setSessionRevokedHandler(handler: ((message: string) => void) | null): void {
  onSessionRevokedHandler = handler;
}

export function getBrowserDeviceId(): string {
  try {
    let id = localStorage.getItem('acnobase_device_id') || '';
    if (!id) {
      id = `dev_${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem('acnobase_device_id', id);
    }
    return id;
  } catch {
    return 'dev_browser';
  }
}

async function getAuthHeaders(): Promise<HeadersInit> {
  if (manualToken) {
    return { Authorization: `Bearer ${manualToken}` };
  }
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in first.');
  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

export async function apiJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const authHeaders = await getAuthHeaders();
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...authHeaders,
    ...(options.headers || {}),
  };
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && data.code === 'SESSION_REVOKED' && onSessionRevokedHandler) {
    onSessionRevokedHandler(data.error || 'Signed out because your account was opened on another device.');
  }
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function publicJson<T>(url: string, body: Record<string, unknown>): Promise<{ status: number; ok: boolean; data: T & { error?: string } }> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

export async function uploadChunkBinary(
  uploadId: string,
  chunkIndex: number,
  blob: Blob,
  signal?: AbortSignal,
): Promise<{ uploadedBytes: number; uploadedChunks: number[]; totalChunks: number }> {
  const authHeaders = await getAuthHeaders();
  const res = await fetch(`/api/uploads/${encodeURIComponent(uploadId)}/chunk/${chunkIndex}`, {
    method: 'PUT',
    headers: {
      ...authHeaders,
      'Content-Type': 'application/octet-stream',
    },
    body: blob,
    signal,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && data.code === 'SESSION_REVOKED' && onSessionRevokedHandler) {
    onSessionRevokedHandler(data.error || 'Session revoked.');
  }
  if (!res.ok) {
    throw new Error(data.error || `Chunk ${chunkIndex + 1} failed (${res.status})`);
  }
  return data;
}

export async function requestFileAccessToken(fileId: string): Promise<{
  streamUrl: string;
  downloadUrl: string;
  expiresInSec: number;
  mimeType: string;
  fileSize: number;
  fileName: string;
}> {
  return apiJson(`/api/files/${encodeURIComponent(fileId)}/access-token`, { method: 'POST' });
}
