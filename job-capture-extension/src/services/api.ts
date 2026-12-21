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

/** Clear stored auth data and ephemeral autofill state (preserve chosen backendUrl) */
export async function clearAuth(): Promise<void> {
  await chrome.storage.local.remove(['extensionToken', 'autofillStepProgress']);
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
      credentials: 'omit',
      headers,
      signal: controller.signal,
    });

    if (response.status === 401) {
      const errBody = await response.text().catch(() => '');
      if (/invalid or expired (?:extension )?token|extension authentication failed/i.test(errBody)) {
        await clearAuth();
        return { success: false, error: 'Extension token revoked or expired. Please reconnect.' };
      }
      return { success: false, error: errBody || 'Unauthorized (401).' };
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

// ─── Autofill Assistant API Helpers ───

export async function getAutofillBundle(domain: string) {
  const qs = domain ? `?domain=${encodeURIComponent(domain)}` : '';
  return apiRequest(`/api/autofill/extension-bundle${qs}`);
}

export async function saveFieldMapping(payload: {
  domain: string;
  portalType: string;
  fieldSignature: string;
  rawLabel: string;
  targetPath: string;
}) {
  return apiRequest('/api/autofill/mappings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function saveSitePolicy(payload: {
  domain: string;
  mode: 'ASK_ALWAYS' | 'ALLOW' | 'BLOCK';
  portalType?: string;
}) {
  return apiRequest('/api/autofill/site-policies', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function draftAiAnswer(payload: {
  question: string;
  companyName?: string;
  roleTitle?: string;
  jobDescription?: string;
}) {
  return apiRequest<{ draft: string; note?: string }>('/api/autofill/ai/draft-answer', {
    method: 'POST',
    body: JSON.stringify(payload),
  }, 20000);
}

export async function recordFillAudit(payload: {
  domain: string;
  portalType: string;
  pageUrl?: string;
  filledCount: number;
  skippedCount: number;
  stepLabel?: string;
  documentIds?: string[];
}) {
  return apiRequest('/api/autofill/audit/fill', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchDocumentBase64(docId: string): Promise<{
  success: boolean;
  data?: { bytesBase64: string; mimeType: string };
  error?: string;
}> {
  const backendUrl = await getBackendUrl();
  const token = await getExtensionToken();
  if (!token) return { success: false, error: 'Not authenticated' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(`${backendUrl}/api/autofill/documents/${encodeURIComponent(docId)}/file`, {
      method: 'GET',
      credentials: 'omit',
      headers: { 'X-Extension-Token': token },
      signal: controller.signal,
    });
    if (res.status === 401) {
      const errBody = await res.text().catch(() => '');
      if (/invalid or expired (?:extension )?token|extension authentication failed/i.test(errBody)) {
        await clearAuth();
        return { success: false, error: 'Extension token revoked or expired. Please reconnect.' };
      }
      return { success: false, error: errBody || 'Unauthorized (401).' };
    }
    if (!res.ok) {
      return { success: false, error: `Document fetch failed (${res.status}).` };
    }
    const buf = await res.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return {
      success: true,
      data: {
        bytesBase64: btoa(binary),
        mimeType: res.headers.get('content-type') || 'application/pdf',
      },
    };
  } catch (err) {
    return { success: false, error: formatFetchError(err, backendUrl) };
  } finally {
    clearTimeout(timer);
  }
}
