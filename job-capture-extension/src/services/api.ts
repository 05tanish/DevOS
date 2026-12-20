// ─── Extension API Client ───
// Handles communication between the Chrome Extension and the DevOS backend.
// Stores and retrieves backendUrl + extensionToken from chrome.storage.local.

export const DEFAULT_BACKEND_URL = 'https://devos-backend-production-6025.up.railway.app';
export const LOCAL_BACKEND_URL = 'http://localhost:4000';

/** Strip trailing slashes and accidental /api suffix */
export function normalizeBackendUrl(rawUrl?: string | null): string {
  const cleaned = (rawUrl || '')
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/api$/i, '');
  if (!cleaned) return DEFAULT_BACKEND_URL;
  return cleaned;
}

/** Get the backend URL from chrome.storage.local, falling back to DEFAULT_BACKEND_URL */
export async function getBackendUrl(): Promise<string> {
  try {
    const result = await chrome.storage.local.get('backendUrl');
    if (typeof result.backendUrl === 'string' && result.backendUrl.trim()) {
      return normalizeBackendUrl(result.backendUrl);
    }
  } catch {
    // ignore storage read fallback
  }
  return DEFAULT_BACKEND_URL;
}

/** Get the stored extension auth token */
export async function getExtensionToken(): Promise<string | null> {
  const result = await chrome.storage.local.get('extensionToken');
  return result.extensionToken || null;
}

/** Store the extension auth token */
export async function setExtensionToken(token: string): Promise<void> {
  await chrome.storage.local.set({ extensionToken: token });
}

/** Store the normalized backend URL */
export async function setBackendUrl(url: string): Promise<void> {
  await chrome.storage.local.set({ backendUrl: normalizeBackendUrl(url) });
}

/** Clear stored auth data (preserve chosen backendUrl) */
export async function clearAuth(): Promise<void> {
  await chrome.storage.local.remove(['extensionToken']);
}

/** Format user-friendly network/timeout errors */
export function formatFetchError(err: unknown, backendUrl: string): string {
  const e = err as { name?: string; message?: string };
  if (e?.name === 'AbortError') {
    return `Connection timed out reaching ${backendUrl}. Verify network or switch server URL.`;
  }
  if (e?.message) {
    return `Cannot reach ${backendUrl} (${e.message}).`;
  }
  return `Cannot reach ${backendUrl}. Make sure the server is online.`;
}

/** Make an authenticated API request to the backend */
export async function apiRequest<T = any>(
  path: string,
  options: RequestInit = {},
  timeoutMs = 12000
): Promise<{ success: boolean; data?: T; error?: string }> {
  const backendUrl = await getBackendUrl();
  const token = await getExtensionToken();

  if (!token) {
    return { success: false, error: 'Not authenticated' };
  }

  const url = `${backendUrl}${path}`;
  const headers: Record<string, string> = {
    'X-Extension-Token': token,
    ...((options.headers as Record<string, string>) || {}),
  };

  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      headers,
      signal: controller.signal,
    });

    if (response.status === 401) {
      return { success: false, error: 'Authentication expired. Please reconnect.' };
    }

    if (!response.ok) {
      const text = await response.text();
      return { success: false, error: `Server error: ${response.status} — ${text}` };
    }

    const json = await response.json();
    return { success: true, data: json.data ?? json };
  } catch (err: unknown) {
    return { success: false, error: formatFetchError(err, backendUrl) };
  } finally {
    clearTimeout(timer);
  }
}

/** Fetch contacts for linking */
export async function getContacts(): Promise<{ success: boolean; data?: any[]; error?: string }> {
  return apiRequest<any[]>('/api/contacts');
}

/** Save a new contact */
export async function createContact(contactData: any): Promise<{ success: boolean; data?: any; error?: string }> {
  return apiRequest('/api/contacts', {
    method: 'POST',
    body: JSON.stringify(contactData),
  });
}
