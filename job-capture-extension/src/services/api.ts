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
): Promise<{ success: boolean; status?: number; data?: T; error?: string }> {
  const backendUrl = await getBackendUrl();
  const token = await getExtensionToken();

  if (!token) {
    return { success: false, status: 401, error: 'Not authenticated' };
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
      const errText = await response.text().catch(() => '');
      let msg = errText;
      try {
        const parsed = JSON.parse(errText);
        if (parsed?.message) msg = parsed.message;
      } catch {
        // plain text
      }
      if (/invalid or expired (?:extension )?token|extension authentication failed/i.test(msg)) {
        await clearAuth();
        return {
          success: false,
          status: 401,
          error: 'Extension token revoked or expired. Please reconnect.',
        };
      }
      return {
        success: false,
        status: 401,
        error: msg || 'Unauthorized (401).',
      };
    }

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      let msg = text;
      try {
        const parsed = JSON.parse(text);
        if (parsed?.message) msg = parsed.message;
      } catch {
        // plain text
      }
      return {
        success: false,
        status: response.status,
        error: msg ? `Server error (${response.status}): ${msg}` : `Server error (${response.status})`,
      };
    }

    const json = await response.json();
    return { success: true, status: response.status, data: json.data ?? json };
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

// ─── Smart Link Saving, Resources, Jobs & Reminders API ───

export async function checkBackendHealth(overrideUrl?: string): Promise<{
  ok: boolean;
  latencyMs?: number;
  error?: string;
}> {
  const url = overrideUrl ? normalizeBackendUrl(overrideUrl) : await getBackendUrl();
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${url}/health`, {
      method: 'GET',
      credentials: 'omit',
      signal: controller.signal,
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    return { ok: true, latencyMs: Date.now() - started };
  } catch (err) {
    return { ok: false, error: formatFetchError(err, url) };
  } finally {
    clearTimeout(timer);
  }
}

export interface DevosResourceRecord {
  id: string;
  title: string;
  type: string;
  url?: string | null;
  tags?: string[];
  description?: string | null;
  status?: string | null;
  isFavorite?: boolean;
  createdAt?: string;
}

export async function listResources(limit = 100) {
  return apiRequest<{ resources?: DevosResourceRecord[]; data?: DevosResourceRecord[] } | DevosResourceRecord[]>(
    `/api/resources?limit=${limit}`
  );
}

export async function createResource(payload: {
  title: string;
  type: string;
  url: string;
  tags?: string[];
  description?: string;
  status?: string;
  isFavorite?: boolean;
}) {
  return apiRequest<DevosResourceRecord>('/api/resources', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateResource(
  id: string,
  payload: Partial<{
    title: string;
    type: string;
    url: string;
    tags: string[];
    description: string;
    status: string;
    isFavorite: boolean;
  }>
) {
  return apiRequest<DevosResourceRecord>(`/api/resources/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteResource(id: string) {
  return apiRequest(`/api/resources/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export interface DevosJobRecord {
  id: string;
  company: string;
  role: string;
  jobUrl?: string | null;
  sourceUrl?: string | null;
  source?: string | null;
  status: string;
  location?: string | null;
  employmentType?: string | null;
  skills?: string[];
  notes?: string | null;
  description?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export async function listJobs(limit = 100) {
  return apiRequest<{ jobs?: DevosJobRecord[]; data?: DevosJobRecord[] } | DevosJobRecord[]>(
    `/api/jobs?limit=${limit}`
  );
}

export async function createJob(payload: {
  company: string;
  role: string;
  jobUrl?: string | null;
  sourceUrl?: string | null;
  source?: string | null;
  status?: string;
  location?: string | null;
  employmentType?: string | null;
  skills?: string[];
  notes?: string | null;
  description?: string | null;
  extractionStatus?: string;
}) {
  return apiRequest<DevosJobRecord>('/api/jobs', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function importJobCompat(payload: {
  job: {
    title: string | null;
    company: string | null;
    location: string | null;
    description: string | null;
    employmentType: string | null;
    experienceMin: null;
    experienceMax: null;
    salaryMin: null;
    salaryMax: null;
    skills: string[];
    education: string[];
    postedDate: string | null;
    applicationDeadline: string | null;
  };
  metadata: {
    source: string;
    sourceUrl: string;
    pageTitle: string;
    capturedAt: string;
    extensionVersion: string;
    extractionMethod: 'dom';
    extractionStatus: 'dom_extracted';
    extractionConfidence: number;
  };
  status?: string;
}) {
  return apiRequest<{ job?: DevosJobRecord; id?: string }>('/api/jobs/import', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateJob(
  id: string,
  payload: Partial<{
    company: string;
    role: string;
    status: string;
    notes: string;
    location: string;
  }>
) {
  return apiRequest<DevosJobRecord>(`/api/jobs/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteJob(id: string) {
  return apiRequest(`/api/jobs/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export interface DevosTaskRecord {
  id: string;
  title: string;
  description?: string | null;
  status: string;
  priority: string;
  category?: string | null;
  dueDate?: string | null;
  reminderAt?: string | null;
  tags?: string[];
}

export async function listTasks(limit = 100) {
  return apiRequest<{ tasks?: DevosTaskRecord[]; data?: DevosTaskRecord[] } | DevosTaskRecord[]>(
    `/api/planner?limit=${limit}`
  );
}

export async function createTask(payload: {
  title: string;
  description?: string;
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  status?: 'TODO' | 'IN_PROGRESS' | 'DONE';
  category?: string;
  dueDate?: string;
  reminderAt?: string;
  tags?: string[];
}) {
  return apiRequest<DevosTaskRecord>('/api/planner', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateTask(
  id: string,
  payload: Partial<{
    title: string;
    description: string;
    status: string;
    priority: string;
    dueDate: string;
    reminderAt: string;
    tags: string[];
  }>
) {
  return apiRequest<DevosTaskRecord>(`/api/planner/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteTask(id: string) {
  return apiRequest(`/api/planner/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function classifyLinkWithAi(payload: {
  url: string;
  title: string;
  description?: string;
  snippet?: string;
}) {
  return apiRequest<{
    category: string;
    subcategory?: string;
    confidence?: number;
    summary?: string;
    opportunityKind?: string | null;
  }>('/api/ai/classify-link', {
    method: 'POST',
    body: JSON.stringify(payload),
  }, 15000);
}
