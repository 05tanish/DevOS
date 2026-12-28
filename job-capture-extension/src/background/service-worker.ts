// ─── DevOS Job Capture — Background Service Worker ───
// Orchestrates: popup ↔ content script ↔ backend API
// Service workers are ephemeral — all state is stored in chrome.storage

import type {
  ExtensionMessage,
  ExtractedJobData,
  ExtractionResult,
  JobImportPayload,
  CaptureMetadata,
  QueuedCapture,
} from '../types/job.js';
import {
  getBackendUrl,
  getExtensionToken,
  normalizeBackendUrl,
  setBackendUrl,
  setExtensionToken,
  formatFetchError,
} from '../services/api.js';
import {
  processLinkRetryQueue,
  removeJobReminder,
  saveSmartJobOpportunity,
  saveSmartLink,
  setPendingLinkPreview,
  upsertJobReminder,
} from '../services/link-library.js';
import { getPreferences } from '../services/preferences.js';
import { classifyPageLink } from '../content/link-intelligence/link-classifier.js';
import type { ClassifiedLinkResult } from '../types/link.js';

const EXTENSION_VERSION = '1.2.0';
const NOTIFICATION_ICON = 'assets/icon-128.png';

async function notifyUser(id: string, title: string, message: string): Promise<void> {
  try {
    const prefs = await getPreferences();
    if (!prefs.browserNotifications) return;
    await chrome.notifications.create(id, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL(NOTIFICATION_ICON),
      title,
      message: message.slice(0, 180),
      priority: 1,
    });
  } catch (err) {
    console.warn('[DevOS] Notification error:', err);
  }
}

async function flashBadge(text: string, color = '#b99a68'): Promise<void> {
  try {
    await chrome.action.setBadgeText({ text });
    await chrome.action.setBadgeBackgroundColor({ color });
  } catch {
    // ignore badge errors
  }
}

async function setupContextMenus(): Promise<void> {
  try {
    await chrome.contextMenus.removeAll();
    chrome.contextMenus.create({
      id: 'save-link-to-devos',
      title: 'Save link to DevOS',
      contexts: ['link'],
    });
    chrome.contextMenus.create({
      id: 'save-page-to-devos',
      title: 'Save page to DevOS',
      contexts: ['page', 'selection'],
    });
  } catch (err) {
    console.warn('[DevOS] Context menu setup error:', err);
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void setupContextMenus();
  void ensureRetryAlarm();
});

chrome.runtime.onStartup.addListener(() => {
  void ensureRetryAlarm();
});

async function inspectTabWithContentScript(
  tabId: number,
  fallbackUrl: string,
  fallbackTitle?: string
): Promise<ClassifiedLinkResult> {
  try {
    let ready = false;
    try {
      await chrome.tabs.sendMessage(tabId, { type: 'PING' } as ExtensionMessage);
      ready = true;
    } catch {
      ready = false;
    }
    if (!ready) {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ['src/content/content.js'],
      });
      await new Promise((r) => setTimeout(r, 100));
    }
    const resp = await chrome.tabs.sendMessage(tabId, {
      type: 'INSPECT_LINK_PAGE',
    } as ExtensionMessage);
    if (resp?.success && resp?.data?.classification) {
      return resp.data.classification as ClassifiedLinkResult;
    }
  } catch (err) {
    console.warn('[DevOS] Content script link inspection fallback:', err);
  }
  return classifyPageLink({ url: fallbackUrl, title: fallbackTitle || null });
}

async function handleSaveFromTrigger(
  url: string,
  tabId?: number,
  titleHint?: string,
  isTargetLinkOnly = false
): Promise<void> {
  let classified: ClassifiedLinkResult;
  if (!isTargetLinkOnly && typeof tabId === 'number' && /^https?:/i.test(url)) {
    classified = await inspectTabWithContentScript(tabId, url, titleHint);
  } else {
    classified = classifyPageLink({ url, title: titleHint || null });
  }

  await setPendingLinkPreview(classified);

  if (classified.isJobOpportunity && classified.confidence >= 0.72) {
    const res = await saveSmartJobOpportunity({ classified });
    if (res.duplicate) {
      await notifyUser(
        `dup_${Date.now()}`,
        'Already Saved in DevOS Jobs',
        `${classified.job?.title || classified.title} is already tracked.`
      );
      await flashBadge('DUP', '#85877d');
    } else if (res.queued) {
      await notifyUser(
        `q_${Date.now()}`,
        'Queued Offline for DevOS',
        `${classified.title} will sync when DevOS is reachable.`
      );
      await flashBadge('1', '#f59e0b');
    } else if (res.success) {
      await notifyUser(
        `job_${Date.now()}`,
        'Job Opportunity Saved to DevOS',
        `${res.job?.role || classified.title} · ${res.job?.company || 'Unknown'}`
      );
      await flashBadge('SAV', '#10b981');
    } else {
      await notifyUser(
        `err_${Date.now()}`,
        'Connect DevOS Extension',
        res.error || 'Open DevOS popup to review and save.'
      );
    }
    return;
  }

  const res = await saveSmartLink({ classified });
  if (res.duplicate) {
    await notifyUser(
      `dup_${Date.now()}`,
      'Already Saved in DevOS',
      `${res.existing?.title || classified.title} (${classified.subcategory})`
    );
    await flashBadge('DUP', '#85877d');
  } else if (res.localOnly) {
    await notifyUser(
      `lnk_${Date.now()}`,
      `Saved in Extension · ${classified.subcategory || classified.category}`,
      classified.title
    );
    await flashBadge('LOC', '#b99a68');
  } else if (res.queued) {
    await notifyUser(
      `q_${Date.now()}`,
      'Queued Offline for DevOS',
      `${classified.title} will sync when DevOS is reachable.`
    );
    await flashBadge('1', '#f59e0b');
  } else if (res.success) {
    await notifyUser(
      `lnk_${Date.now()}`,
      `Saved · ${classified.subcategory || classified.category}`,
      classified.title
    );
    await flashBadge('OK', '#10b981');
  } else {
    await notifyUser(
      `err_${Date.now()}`,
      'Connect DevOS Extension',
      res.error || 'Open DevOS popup to sign in and save.'
    );
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  void (async () => {
    if (info.menuItemId === 'save-link-to-devos' && info.linkUrl) {
      const hint = info.selectionText || tab?.title || undefined;
      await handleSaveFromTrigger(info.linkUrl, tab?.id, hint, true);
    } else if (info.menuItemId === 'save-page-to-devos' && tab?.url) {
      const hint = info.selectionText ? `${tab.title || ''} — ${info.selectionText}` : tab.title;
      await handleSaveFromTrigger(tab.url, tab.id, hint, false);
    }
  })();
});

chrome.commands.onCommand.addListener((command) => {
  if (command !== 'save-current-page') return;
  void (async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.url && /^https?:/i.test(tab.url)) {
      await handleSaveFromTrigger(tab.url, tab.id, tab.title, false);
    }
  })();
});

const EXTENSION_ONLY_PRIVILEGED_MESSAGES = new Set([
  'CHECK_AUTH',
  'CAPTURE_AND_SAVE',
  'GET_PENDING_QUEUE',
  'SAVE_SMART_LINK',
  'SAVE_SMART_JOB',
  'UPSERT_JOB_REMINDER',
  'DELETE_JOB_REMINDER',
]);

// ─── Message Handler ───
chrome.runtime.onMessage.addListener((message: ExtensionMessage, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) {
    sendResponse({ success: false, error: 'Unauthorized sender' });
    return false;
  }
  // Prevent any webpage-hosted content script tab from invoking privileged token/API operations
  if (sender.tab && EXTENSION_ONLY_PRIVILEGED_MESSAGES.has(message?.type)) {
    sendResponse({ success: false, error: 'Privileged action forbidden from tab context' });
    return false;
  }
  (async () => {
    try {
      switch (message.type) {
        case 'CHECK_AUTH':
          sendResponse(await handleCheckAuth(message.payload));
          break;

        case 'CAPTURE_AND_SAVE':
          sendResponse(await handleCaptureAndSave(message.payload));
          break;

        case 'GET_PENDING_QUEUE':
          await processPendingQueue();
          await processLinkRetryQueue();
          sendResponse({ success: true });
          break;

        case 'SAVE_SMART_LINK':
          sendResponse(await saveSmartLink(message.payload));
          break;

        case 'SAVE_SMART_JOB':
          sendResponse(await saveSmartJobOpportunity(message.payload));
          break;

        case 'UPSERT_JOB_REMINDER':
          sendResponse(await upsertJobReminder(message.payload));
          break;

        case 'DELETE_JOB_REMINDER':
          sendResponse(await removeJobReminder(String(message.payload?.jobId || '')));
          break;

        case 'GET_STEP_STATE': {
          const key = String(message.payload?.appKey || '');
          const store = await chrome.storage.local.get('autofillStepProgress');
          const all = (store.autofillStepProgress || {}) as Record<string, { filled: string[]; updatedAt: number }>;
          const entry = all[key];
          const valid = entry && Date.now() - entry.updatedAt < 24 * 60 * 60 * 1000 ? entry.filled : [];
          sendResponse({ success: true, filled: valid });
          break;
        }

        case 'SAVE_STEP_STATE': {
          const key = String(message.payload?.appKey || '');
          const filled = Array.isArray(message.payload?.filled) ? message.payload.filled : [];
          const store = await chrome.storage.local.get('autofillStepProgress');
          const all = (store.autofillStepProgress || {}) as Record<string, { filled: string[]; updatedAt: number }>;
          const existing = all[key]?.filled || [];
          const merged = Array.from(new Set([...existing, ...filled])).slice(0, 200);
          all[key] = { filled: merged, updatedAt: Date.now() };
          await chrome.storage.local.set({ autofillStepProgress: all });
          sendResponse({ success: true, filled: merged });
          break;
        }

        default:
          sendResponse({ success: false, error: 'Unknown message type' });
      }
    } catch (err: any) {
      console.error('Service worker error:', err);
      sendResponse({ success: false, error: err.message });
    }
  })();
  return true; // keep message channel open for async response
});

// ─── Auth Verification ───
async function handleCheckAuth(payload: {
  token: string;
  backendUrl?: string;
}): Promise<{ success: boolean; error?: string; backendUrl?: string }> {
  const backendUrl = payload?.backendUrl
    ? normalizeBackendUrl(payload.backendUrl)
    : await getBackendUrl();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(`${backendUrl}/api/auth/extension-verify`, {
      method: 'POST',
      credentials: 'omit',
      headers: {
        'Content-Type': 'application/json',
        'X-Extension-Token': payload.token,
      },
      body: JSON.stringify({ token: payload.token }),
      signal: controller.signal,
    });

    if (!response.ok) {
      let msg = `Server rejected token (HTTP ${response.status})`;
      try {
        const errBody = await response.json();
        if (errBody?.message) msg = errBody.message;
      } catch {
        // ignore parse failure
      }
      return { success: false, error: msg, backendUrl };
    }

    const data = await response.json();
    if (data.success === true) {
      await setBackendUrl(backendUrl);
      await setExtensionToken(payload.token);
      return { success: true, backendUrl };
    }
    return { success: false, error: data.message || 'Verification failed', backendUrl };
  } catch (err: unknown) {
    return {
      success: false,
      error: formatFetchError(err, backendUrl),
      backendUrl,
    };
  } finally {
    clearTimeout(timer);
  }
}

// ─── Main Capture & Save Flow ───
async function handleCaptureAndSave(payload: {
  tabId: number;
  url: string;
  title: string;
  status?: string;
  contactId?: string;
}): Promise<any> {
  const { tabId, url, title } = payload;

  // Step 1: Run DOM extraction via content script.
  // The content script is already injected by the manifest at document_idle.
  // We ping it first; if it doesn't respond (e.g. fresh page load), we inject manually.
  let extraction: ExtractionResult | null = null;
  try {
    // Try pinging the already-running content script first
    let contentScriptReady = false;
    try {
      await chrome.tabs.sendMessage(tabId, { type: 'PING' } as ExtensionMessage);
      contentScriptReady = true;
    } catch {
      // Content script not ready — inject it manually
      contentScriptReady = false;
    }

    if (!contentScriptReady) {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ['src/content/content.js'],
      });
      // Brief pause to let the newly injected script register its listener
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    // Now request extraction
    const extractResults = await chrome.tabs.sendMessage(tabId, {
      type: 'EXTRACT_JOB',
    } as ExtensionMessage);
    extraction = extractResults as ExtractionResult;
  } catch (err) {
    console.warn('DOM extraction failed:', err);
  }

  const domSuccess = extraction && extraction.isValid && extraction.confidence >= 0.6;

  // Step 2: If DOM extraction is sufficient, save directly
  if (domSuccess && extraction) {
    const metadata: CaptureMetadata = {
      source: extraction.detectedSite,
      sourceUrl: url,
      pageTitle: title || '',
      capturedAt: new Date().toISOString(),
      extensionVersion: EXTENSION_VERSION,
      extractionMethod: 'dom',
      extractionStatus: 'dom_extracted',
      extractionConfidence: extraction.confidence,
    };

    const importPayload: JobImportPayload = {
      job: extraction.data,
      metadata,
      status: payload.status,
      contactId: payload.contactId,
    };

    return await sendToBackend(importPayload);
  }

  // Step 3: DOM failed/incomplete → Screenshot fallback
  let screenshotDataUrl: string | null = null;
  try {
    screenshotDataUrl = await chrome.tabs.captureVisibleTab(undefined as any, {
      format: 'png',
      quality: 90,
    });
  } catch (err) {
    console.warn('Screenshot capture failed:', err);
  }

  // Step 4: Send partial DOM + screenshot to backend for AI extraction
  const partialData: ExtractedJobData = extraction?.data || {
    title: null, company: null, location: null, description: null,
    employmentType: null, experienceMin: null, experienceMax: null,
    salaryMin: null, salaryMax: null, skills: [], education: [],
    postedDate: null, applicationDeadline: null,
  };


  const metadata: CaptureMetadata = {
    source: extraction?.detectedSite || detectSiteFromUrl(url),
    sourceUrl: url,
    pageTitle: title || '',
    capturedAt: new Date().toISOString(),
    extensionVersion: EXTENSION_VERSION,
    extractionMethod: 'screenshot_ai',
    extractionStatus: 'pending', // backend will update this
    extractionConfidence: extraction?.confidence || 0,
  };

  const importPayload: JobImportPayload = {
    job: partialData,
    metadata,
    screenshot: screenshotDataUrl || undefined,
    status: payload.status,
    contactId: payload.contactId,
  };

  return await sendToBackend(importPayload);
}

// ─── Backend Communication ───
async function sendToBackend(payload: JobImportPayload): Promise<any> {
  const backendUrl = await getBackendUrl();
  const token = await getExtensionToken();

  if (!token) {
    return { success: false, error: 'Not authenticated. Please connect the extension.' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    // Send as JSON — service workers don't have FormData/Blob
    const body = {
      job: payload.job,
      metadata: payload.metadata,
      screenshot: payload.screenshot || undefined, // base64 data URL
      status: payload.status,
      contactId: payload.contactId,
    };

    const response = await fetch(`${backendUrl}/api/jobs/import`, {
      method: 'POST',
      credentials: 'omit',
      headers: {
        'Content-Type': 'application/json',
        'X-Extension-Token': token,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!response.ok) {
      if (response.status === 401) {
        return { success: false, error: 'Authentication expired. Please reconnect.' };
      }
      throw new Error(`Backend error: ${response.status}`);
    }

    const data = await response.json();

    if (data.data?.extractionStatus === 'needs_review') {
      return { success: true, result: data.data, stage: 'saved_needs_review' };
    }

    return { success: true, result: data.data };
  } catch (err: unknown) {
    console.error('Backend send failed:', err);

    // Queue for offline retry
    await queueForRetry(payload);
    return {
      success: false,
      error: `${formatFetchError(err, backendUrl)} Saved locally for retry.`,
      stage: 'error',
    };
  } finally {
    clearTimeout(timer);
  }
}

// ─── Offline Queue ───
async function queueForRetry(payload: JobImportPayload): Promise<void> {
  const result = await chrome.storage.local.get('captureQueue');
  const queue: QueuedCapture[] = result.captureQueue || [];

  const item: QueuedCapture = {
    id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    payload,
    screenshotDataUrl: payload.screenshot,
    queuedAt: new Date().toISOString(),
    retryCount: 0,
  };

  // Remove screenshot from payload to avoid double storage
  delete (item.payload as any).screenshot;

  queue.push(item);
  await chrome.storage.local.set({ captureQueue: queue });

  // Show badge with pending count
  await chrome.action.setBadgeText({ text: String(queue.length) });
  await chrome.action.setBadgeBackgroundColor({ color: '#f59e0b' });
}

async function processPendingQueue(): Promise<void> {
  const result = await chrome.storage.local.get('captureQueue');
  const queue: QueuedCapture[] = result.captureQueue || [];
  if (queue.length === 0) return;

  const remaining: QueuedCapture[] = [];

  for (const item of queue) {
    try {
      // Restore screenshot if saved
      if (item.screenshotDataUrl) {
        item.payload.screenshot = item.screenshotDataUrl;
      }

      const sendResult = await sendToBackendDirect(item.payload);
      if (!sendResult.success) {
        item.retryCount++;
        item.lastError = sendResult.error;
        if (item.retryCount < 5) {
          remaining.push(item);
        }
      }
    } catch {
      item.retryCount++;
      if (item.retryCount < 5) {
        remaining.push(item);
      }
    }
  }

  await chrome.storage.local.set({ captureQueue: remaining });

  if (remaining.length === 0) {
    await chrome.action.setBadgeText({ text: '' });
  } else {
    await chrome.action.setBadgeText({ text: String(remaining.length) });
  }
}

/** Direct send without queue fallback (used by queue processor) */
async function sendToBackendDirect(payload: JobImportPayload): Promise<any> {
  const backendUrl = await getBackendUrl();
  const token = await getExtensionToken();
  if (!token) return { success: false, error: 'Not authenticated' };

  const body = {
    job: payload.job,
    metadata: payload.metadata,
    screenshot: payload.screenshot || undefined,
    status: payload.status,
    contactId: payload.contactId,
  };

  const response = await fetch(`${backendUrl}/api/jobs/import`, {
    method: 'POST',
    credentials: 'omit',
    headers: {
      'Content-Type': 'application/json',
      'X-Extension-Token': token,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return await response.json();
}

// ─── Retry & Reminder Alarms ───
// Guard against duplicate alarm creation on service worker restarts
async function ensureRetryAlarm(): Promise<void> {
  try {
    const existing = await chrome.alarms.get('retryQueue');
    if (!existing) {
      chrome.alarms.create('retryQueue', { periodInMinutes: 5 });
    }
  } catch (err) {
    console.warn('[DevOS] Alarm registration failed:', err);
  }
}

void ensureRetryAlarm();

chrome.alarms.onAlarm.addListener((alarm) => {
  void (async () => {
    if (alarm.name === 'retryQueue') {
      await processPendingQueue();
      await processLinkRetryQueue();
      return;
    }
    if (alarm.name.startsWith('job_rem_')) {
      const jobId = alarm.name.slice('job_rem_'.length);
      const store = await chrome.storage.local.get('jobReminders');
      const rem = (store.jobReminders || {})[jobId];
      if (rem) {
        await notifyUser(
          `rem_fire_${jobId}_${Date.now()}`,
          'DevOS Application Reminder',
          `Apply: ${rem.jobTitle} at ${rem.company}`
        );
      }
    }
  })();
});

// ─── Utilities ───
function detectSiteFromUrl(url: string): string {
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    if (hostname.includes('linkedin.com')) return 'linkedin';
    if (hostname.includes('indeed.com')) return 'indeed';
    if (hostname.includes('naukri.com')) return 'naukri';
    return 'other';
  } catch {
    return 'other';
  }
}

