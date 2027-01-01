// ─── DevOS Career & Link Assistant — Popup Controller ───
import type { ExtensionMessage, CaptureStage } from '../types/job.js';
import type { ClassifiedLinkResult, LinkCategory } from '../types/link.js';
import { CATEGORY_LABELS } from '../types/link.js';
import {
  DEFAULT_BACKEND_URL,
  LOCAL_BACKEND_URL,
  checkBackendHealth,
  clearAuth,
  createContact,
  getBackendUrl,
  getContacts,
  getExtensionToken,
  normalizeBackendUrl,
  setBackendUrl,
} from '../services/api.js';
import {
  deleteSavedLinkItem,
  fetchMergedJobOpportunities,
  fetchMergedLibrary,
  findDuplicateSavedLink,
  getLinkRetryQueueCount,
  getPendingLinkPreview,
  saveSmartLink,
  setPendingLinkPreview,
} from '../services/link-library.js';
import { getPreferences, savePreferences } from '../services/preferences.js';
import { classifyPageLink } from '../content/link-intelligence/link-classifier.js';
import { initAutofillPanel } from './autofill-panel.js';
import {
  clearEl,
  createEl,
  formatJobStatusLabel,
  populateCategorySelect,
  renderEmptyState,
  safeOpenExternalUrl,
} from './link-views.js';

type ActiveTabName = 'autofill' | 'capture' | 'link' | 'settings' | 'contact';

let currentTab: chrome.tabs.Tab | null = null;
let currentClassification: ClassifiedLinkResult | null = null;
let lastPrimaryTab: 'autofill' | 'capture' | 'link' = 'autofill';
let autofillInitialized = false;
let autofillHandle: { refresh: () => Promise<void> } | null = null;
let currentStage: CaptureStage = 'idle';

const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;

const $connectionStatus = $('connectionStatus');
const $connectionText = $('connectionText');
const $openAppBtn = $('openAppBtn') as HTMLButtonElement;
const $tabSettingsBtn = $('tabSettingsBtn') as HTMLButtonElement;
const $disconnectBtn = $('disconnectBtn') as HTMLButtonElement;

const $notConnectedView = $('notConnectedView');
const $modeTabs = $('modeTabs');
const $autofillView = $('autofillView');
const $captureView = $('captureView');
const $contactCaptureView = $('contactCaptureView');
const $linkCaptureView = $('linkCaptureView');
const $settingsView = $('settingsView');

const $tabAutofillBtn = $('tabAutofillBtn') as HTMLButtonElement;
const $tabCaptureBtn = $('tabCaptureBtn') as HTMLButtonElement;
const $tabLinkBtn = $('tabLinkBtn') as HTMLButtonElement;

// Auth DOM
const $presetProdBtn = $('presetProdBtn') as HTMLButtonElement;
const $presetLocalBtn = $('presetLocalBtn') as HTMLButtonElement;
const $backendUrlInput = $('backendUrlInput') as HTMLInputElement;
const $serverHealth = $('serverHealth');
const $tokenInput = $('tokenInput') as HTMLInputElement;
const $connectBtn = $('connectBtn') as HTMLButtonElement;
const $connectError = $('connectError');

// Queue DOM
const $queueSection = $('queueSection');
const $queueCount = $('queueCount');
const $syncNowBtn = $('syncNowBtn') as HTMLButtonElement;

// Original Job Capture DOM
const $siteName = $('siteName');
const $pageTitlePreview = $('pageTitlePreview');
const $pageStatus = $('pageStatus');
const $pageStatusText = $('pageStatusText');
const $captureBtn = $('captureBtn') as HTMLButtonElement;
const $captureBtnText = $('captureBtnText');
const $captureBtnIcon = $('captureBtnIcon');
const $captureStatusSelect = $('captureStatusSelect') as HTMLSelectElement;
const $contactSelect = $('contactSelect') as HTMLSelectElement;
const $openContactCaptureBtn = $('openContactCaptureBtn') as HTMLButtonElement;
const $progressSection = $('progressSection');
const $resultSection = $('resultSection');
const $resultContent = $('resultContent');
const $recentJobsList = $('recentJobsList');
const $refreshRecentJobsBtn = $('refreshRecentJobsBtn') as HTMLButtonElement;

const steps: Record<string, HTMLElement> = {
  detect: $('stepDetect'),
  extract: $('stepExtract'),
  validate: $('stepValidate'),
  screenshot: $('stepScreenshot'),
  ai: $('stepAI'),
  save: $('stepSave'),
};

// Contact Capture DOM
const $contactBackBtn = $('contactBackBtn') as HTMLButtonElement;
const $contactName = $('contactName') as HTMLInputElement;
const $contactRole = $('contactRole') as HTMLInputElement;
const $contactCompany = $('contactCompany') as HTMLInputElement;
const $contactUrl = $('contactUrl') as HTMLInputElement;
const $contactRelation = $('contactRelation') as HTMLSelectElement;
const $saveContactBtn = $('saveContactBtn') as HTMLButtonElement;
const $saveContactBtnText = $('saveContactBtnText');
const $contactResultSection = $('contactResultSection');
const $contactResultContent = $('contactResultContent');

// Link Capture DOM (open/shared URL + category + optional note -> Save to DevOS Dashboard)
const $pasteUrlForm = $('pasteUrlForm') as HTMLFormElement;
const $pasteUrlInput = $('pasteUrlInput') as HTMLInputElement;
const $linkDuplicateBox = $('linkDuplicateBox');
const $linkDuplicateDesc = $('linkDuplicateDesc');
const $anDomain = $('anDomain');
const $anSubcategoryBadge = $('anSubcategoryBadge');
const $anConfidenceBadge = $('anConfidenceBadge');
const $anTitleInput = $('anTitleInput') as HTMLInputElement;
const $anCategorySelect = $('anCategorySelect') as HTMLSelectElement;
const $anNotesInput = $('anNotesInput') as HTMLInputElement;
const $anSaveFeedback = $('anSaveFeedback');
const $anSaveLinkBtn = $('anSaveLinkBtn') as HTMLButtonElement;
const $recentLinksList = $('recentLinksList');
const $refreshRecentLinksBtn = $('refreshRecentLinksBtn') as HTMLButtonElement;

// Settings DOM
const $settingsBackBtn = $('settingsBackBtn') as HTMLButtonElement;
const $setPresetProdBtn = $('setPresetProdBtn') as HTMLButtonElement;
const $setPresetLocalBtn = $('setPresetLocalBtn') as HTMLButtonElement;
const $setBackendUrlInput = $('setBackendUrlInput') as HTMLInputElement;
const $setServerHealth = $('setServerHealth');
const $setSaveUrlBtn = $('setSaveUrlBtn') as HTMLButtonElement;
const $setDefaultReminder = $('setDefaultReminder') as HTMLSelectElement;
const $setAiConsentToggle = $('setAiConsentToggle') as HTMLInputElement;
const $setDuplicateToggle = $('setDuplicateToggle') as HTMLInputElement;
const $setNotificationsToggle = $('setNotificationsToggle') as HTMLInputElement;

// ─── Initialization ───
async function init() {
  populateCategorySelect($anCategorySelect, false);

  const [backendUrl, token, prefs] = await Promise.all([
    getBackendUrl(),
    getExtensionToken(),
    getPreferences(),
  ]);

  syncServerInputs(backendUrl);
  syncPreferencesUI(prefs);

  if (!token) {
    showAuthView();
    return;
  }

  await showConnectedShell();
}

function syncServerInputs(url: string) {
  $backendUrlInput.value = url;
  $setBackendUrlInput.value = url;
  $presetProdBtn.classList.toggle('active', url === DEFAULT_BACKEND_URL);
  $presetLocalBtn.classList.toggle('active', url === LOCAL_BACKEND_URL);
  $setPresetProdBtn.classList.toggle('active', url === DEFAULT_BACKEND_URL);
  $setPresetLocalBtn.classList.toggle('active', url === LOCAL_BACKEND_URL);
  void refreshHealthIndicator(url, $serverHealth);
  void refreshHealthIndicator(url, $setServerHealth);
}

function syncPreferencesUI(prefs: Awaited<ReturnType<typeof getPreferences>>) {
  $setDefaultReminder.value = prefs.defaultReminderPreset;
  $setAiConsentToggle.checked = prefs.aiClassificationConsent;
  $setDuplicateToggle.checked = prefs.duplicateCheck;
  $setNotificationsToggle.checked = prefs.browserNotifications;
}

async function refreshHealthIndicator(url: string, target: HTMLElement) {
  target.textContent = 'Checking…';
  target.className = 'server-health';
  const res = await checkBackendHealth(url);
  if (res.ok) {
    target.textContent = `Online · ${res.latencyMs ?? 0}ms`;
    target.classList.add('ok');
  } else {
    target.textContent = 'Unreachable';
    target.classList.add('fail');
  }
}

function showAuthView() {
  $connectionStatus.classList.remove('connected');
  $connectionText.textContent = 'Offline';
  $tabSettingsBtn.classList.add('hidden');
  $disconnectBtn.classList.add('hidden');
  $modeTabs.classList.add('hidden');
  $queueSection.classList.add('hidden');
  [$autofillView, $captureView, $contactCaptureView, $linkCaptureView, $settingsView].forEach(
    (v) => v.classList.add('hidden')
  );
  $notConnectedView.classList.remove('hidden');
}

async function showConnectedShell() {
  $notConnectedView.classList.add('hidden');
  $connectionStatus.classList.add('connected');
  $connectionText.textContent = 'Connected';
  $tabSettingsBtn.classList.remove('hidden');
  $disconnectBtn.classList.remove('hidden');
  $modeTabs.classList.remove('hidden');

  if (!autofillInitialized) {
    autofillInitialized = true;
    autofillHandle = initAutofillPanel({
      onSessionExpired: async () => {
        await clearAuth();
        showAuthView();
        showConnectError('Session expired or token revoked. Please reconnect.');
      },
    });
  }

  await switchTab('autofill');
  await refreshAllDataAndTab();
}

async function switchTab(tab: ActiveTabName) {
  if (tab === 'autofill' || tab === 'capture' || tab === 'link') {
    lastPrimaryTab = tab;
  }

  const views: Record<ActiveTabName, HTMLElement> = {
    autofill: $autofillView,
    capture: $captureView,
    link: $linkCaptureView,
    settings: $settingsView,
    contact: $contactCaptureView,
  };

  Object.entries(views).forEach(([k, el]) => {
    el.classList.toggle('hidden', k !== tab);
  });

  $tabAutofillBtn.classList.toggle('active', tab === 'autofill');
  $tabCaptureBtn.classList.toggle('active', tab === 'capture' || tab === 'contact');
  $tabLinkBtn.classList.toggle('active', tab === 'link');
  $tabSettingsBtn.classList.toggle('active', tab === 'settings');

  if (tab === 'autofill' && autofillHandle) {
    await autofillHandle.refresh();
  } else if (tab === 'capture') {
    void loadRecentJobsPreview();
  } else if (tab === 'link') {
    void loadRecentLinksPreview();
  } else if (tab === 'contact') {
    await startContactExtraction();
  }
}

async function refreshAllDataAndTab() {
  const [tabList, pendingPreview] = await Promise.all([
    chrome.tabs.query({ active: true, currentWindow: true }),
    getPendingLinkPreview(),
  ]);

  currentTab = tabList[0] || null;
  await detectOriginalJobPage();

  if (pendingPreview) {
    await setPendingLinkPreview(null);
    await loadClassificationIntoUI(pendingPreview);
    await switchTab('link');
  } else {
    await inspectActiveTabForLinks();
  }

  void loadContacts();
  void loadRecentJobsPreview();
  void loadRecentLinksPreview();
  if (currentClassification) {
    await updateLinkDuplicateBanner(currentClassification);
  }
  await checkOfflineQueueStatus();
}

async function loadRecentJobsPreview() {
  clearEl($recentJobsList);
  $recentJobsList.appendChild(createEl('div', 'card-meta', 'Loading recent jobs…'));
  try {
    const jobs = await fetchMergedJobOpportunities();
    clearEl($recentJobsList);
    if (jobs.length === 0) {
      renderEmptyState($recentJobsList, 'No captured jobs yet. Click Capture & Save Job above.');
      return;
    }
    jobs.slice(0, 3).forEach((job) => {
      const card = createEl('div', 'item-card');
      const head = createEl('div', 'item-card-head');
      const titleText = `${job.role || 'Role'} · ${job.company || 'Company'}`;
      head.appendChild(createEl('div', 'item-card-title', titleText));
      head.appendChild(createEl('span', 'status-pill pill-accent', formatJobStatusLabel(job.status)));
      card.appendChild(head);

      const meta = [job.source, job.location, job.postingAge?.label].filter(Boolean).join(' · ');
      if (meta) card.appendChild(createEl('div', 'item-card-sub', meta));

      if (job.url) {
        const actions = createEl('div', 'item-card-actions');
        const openBtn = createEl('button', 'btn-link', 'Open Job Link ↗');
        openBtn.type = 'button';
        openBtn.addEventListener('click', () => safeOpenExternalUrl(job.url));
        actions.appendChild(openBtn);
        card.appendChild(actions);
      }
      $recentJobsList.appendChild(card);
    });
  } catch {
    renderEmptyState($recentJobsList, 'Could not load recent jobs right now.');
  }
}

async function loadRecentLinksPreview() {
  clearEl($recentLinksList);
  $recentLinksList.appendChild(createEl('div', 'card-meta', 'Loading saved links…'));
  try {
    const items = await fetchMergedLibrary();
    clearEl($recentLinksList);
    if (items.length === 0) {
      renderEmptyState($recentLinksList, 'No saved links yet. Save the active tab or paste a URL.');
      return;
    }
    items.slice(0, 3).forEach((item) => {
      const card = createEl('div', 'item-card');
      const head = createEl('div', 'item-card-head');
      head.appendChild(createEl('div', 'item-card-title', item.title));
      head.appendChild(createEl('span', 'kind-pill', CATEGORY_LABELS[item.category] || item.category));
      card.appendChild(head);

      const sub = `${item.domain}${item.subcategory ? ` · ${item.subcategory}` : ''}`;
      card.appendChild(createEl('div', 'item-card-sub', sub));

      const actions = createEl('div', 'item-card-actions');
      const openBtn = createEl('button', 'btn-link', 'Open Link ↗');
      openBtn.type = 'button';
      openBtn.addEventListener('click', () => safeOpenExternalUrl(item.url));

      const delBtn = createEl('button', 'btn btn-xs btn-danger', 'Delete');
      delBtn.type = 'button';
      delBtn.addEventListener('click', async () => {
        delBtn.disabled = true;
        await deleteSavedLinkItem(item.id);
        await loadRecentLinksPreview();
      });

      actions.appendChild(openBtn);
      actions.appendChild(delBtn);
      card.appendChild(actions);
      $recentLinksList.appendChild(card);
    });
  } catch {
    renderEmptyState($recentLinksList, 'Could not load recent links right now.');
  }
}

async function checkOfflineQueueStatus() {
  const store = await chrome.storage.local.get('captureQueue');
  const jobQueueCount = Array.isArray(store.captureQueue) ? store.captureQueue.length : 0;
  const linkQueueCount = await getLinkRetryQueueCount();
  const total = jobQueueCount + linkQueueCount;
  $queueCount.textContent = String(total);
  $queueSection.classList.toggle('hidden', total === 0);
}

// ─── Original Job Capture Flow ───
function showPageStatus(cls: 'detected' | 'not-detected', icon: string, text: string) {
  $pageStatus.className = `page-status ${cls}`;
  const iconEl = $pageStatus.querySelector('.status-icon');
  if (iconEl) iconEl.textContent = icon;
  $pageStatusText.textContent = text;
}

async function detectOriginalJobPage() {
  if (!currentTab?.id || !currentTab.url || !/^https?:/i.test(currentTab.url)) {
    $siteName.textContent = 'Unsupported Page';
    $pageTitlePreview.textContent = 'Navigate to an http/https career page to capture.';
    showPageStatus('not-detected', '!', 'Open a webpage to capture');
    $captureBtn.disabled = true;
    $openContactCaptureBtn.classList.add('hidden');
    return;
  }

  $pageTitlePreview.textContent = currentTab.title?.trim() || currentTab.url;

  try {
    const url = new URL(currentTab.url);
    const hostname = url.hostname.toLowerCase();
    let siteName = hostname.replace(/^www\./, '');
    let isJobPage = false;

    if (hostname.includes('linkedin.com')) {
      siteName = 'LinkedIn';
      isJobPage = currentTab.url.includes('/jobs/') || currentTab.url.includes('/job/');
    } else if (hostname.includes('indeed.com')) {
      siteName = 'Indeed';
      isJobPage = currentTab.url.includes('/viewjob') || currentTab.url.includes('/jobs');
    } else if (hostname.includes('naukri.com')) {
      siteName = 'Naukri';
      isJobPage = currentTab.url.includes('/job-listings') || currentTab.url.includes('/job/');
    } else {
      isJobPage = true;
    }

    $siteName.textContent = siteName;

    if (hostname.includes('linkedin.com') && url.pathname.startsWith('/in/')) {
      $openContactCaptureBtn.classList.remove('hidden');
      showPageStatus('detected', '•', 'LinkedIn Profile detected');
      $captureBtn.disabled = false;
      $contactUrl.value = url.href.split('?')[0];
    } else if (isJobPage) {
      $openContactCaptureBtn.classList.add('hidden');
      showPageStatus('detected', '✓', 'Job page detected');
      $captureBtn.disabled = false;
    } else {
      $openContactCaptureBtn.classList.add('hidden');
      showPageStatus('not-detected', '!', 'May not be a job page');
      $captureBtn.disabled = false;
    }
  } catch {
    showPageStatus('not-detected', '!', 'Error detecting page');
  }
}

async function loadContacts() {
  try {
    const res = await getContacts();
    clearEl($contactSelect);
    const defOpt = document.createElement('option');
    defOpt.value = '';
    defOpt.textContent = '-- None --';
    $contactSelect.appendChild(defOpt);

    const contacts = Array.isArray(res.data)
      ? res.data
      : Array.isArray((res.data as any)?.contacts)
      ? (res.data as any).contacts
      : [];

    if (res.success && contacts.length > 0) {
      for (const c of contacts) {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = `${c.name}${c.company ? ` (${c.company})` : ''}`;
        $contactSelect.appendChild(opt);
      }
    }
  } catch {
    // ignore
  }
}

function setStepState(step: string, state: 'active' | 'done' | 'error' | 'skipped') {
  const el = steps[step];
  if (!el) return;
  el.className = `progress-step ${state}`;
  const icon = el.querySelector('.step-icon');
  if (!icon) return;
  icon.textContent = state === 'active' ? '⏳' : state === 'done' ? '✓' : state === 'error' ? '✗' : '—';
}

function resetSteps() {
  Object.keys(steps).forEach((k) => {
    steps[k].className = 'progress-step';
    const icon = steps[k].querySelector('.step-icon');
    if (icon) icon.textContent = '•';
  });
}

$captureBtn.addEventListener('click', async () => {
  if (currentStage !== 'idle' || !currentTab?.id || !currentTab.url) return;
  currentStage = 'detecting';
  $captureBtn.disabled = true;
  $captureBtnText.textContent = 'Capturing...';
  $progressSection.classList.remove('hidden');
  $resultSection.classList.add('hidden');
  resetSteps();
  setStepState('detect', 'active');
  setStepState('detect', 'done');
  setStepState('extract', 'active');

  try {
    const res = await chrome.runtime.sendMessage({
      type: 'CAPTURE_AND_SAVE',
      payload: {
        tabId: currentTab.id,
        url: currentTab.url,
        title: currentTab.title || '',
        status: $captureStatusSelect.value,
        contactId: $contactSelect.value || undefined,
      },
    } as ExtensionMessage);

    $resultSection.classList.remove('hidden');
    clearEl($resultContent);

    if (res?.success) {
      Object.keys(steps).forEach((k) => setStepState(k, 'done'));
      const job = res.result?.job;
      const msg = res.result?.isDuplicate
        ? `Already tracked: ${job?.role || job?.title || 'Job'} @ ${job?.company || 'Company'}`
        : `Captured: ${job?.role || job?.title || 'Job'} @ ${job?.company || 'Company'}`;
      $resultContent.appendChild(createEl('div', 'alert-banner alert-success', msg));
      void loadRecentJobsPreview();
    } else {
      setStepState('save', 'error');
      $resultContent.appendChild(
        createEl('div', 'alert-banner alert-error', res?.error || 'Capture failed.')
      );
      await checkOfflineQueueStatus();
    }
  } catch (err: any) {
    $resultSection.classList.remove('hidden');
    clearEl($resultContent);
    $resultContent.appendChild(
      createEl('div', 'alert-banner alert-error', err?.message || 'Capture failed.')
    );
  } finally {
    currentStage = 'idle';
    $captureBtn.disabled = false;
    $captureBtnText.textContent = 'Capture & Save Job';
    $captureBtnIcon.textContent = '';
  }
});

// ─── LinkedIn Contact Capture ───
async function startContactExtraction() {
  if (!currentTab?.id) return;
  $contactUrl.value = (currentTab.url || '').split('?')[0];
  $contactResultSection.classList.add('hidden');
  try {
    let ready = false;
    try {
      await chrome.tabs.sendMessage(currentTab.id, { type: 'PING' } as ExtensionMessage);
      ready = true;
    } catch {
      ready = false;
    }
    if (!ready) {
      await chrome.scripting.executeScript({
        target: { tabId: currentTab.id },
        files: ['src/content/content.js'],
      });
      await new Promise((r) => setTimeout(r, 100));
    }
    const resp = await chrome.tabs.sendMessage(currentTab.id, {
      type: 'EXTRACT_CONTACT',
    } as ExtensionMessage);
    if (resp?.success && resp.data) {
      if (resp.data.name) $contactName.value = resp.data.name;
      if (resp.data.role) $contactRole.value = resp.data.role;
      if (resp.data.company) $contactCompany.value = resp.data.company;
    }
  } catch {
    // allow manual input
  }
}

$saveContactBtn.addEventListener('click', async () => {
  const name = $contactName.value.trim();
  if (!name) return;
  $saveContactBtn.disabled = true;
  $saveContactBtnText.textContent = 'Saving...';
  $contactResultSection.classList.add('hidden');

  const res = await createContact({
    name,
    role: $contactRole.value.trim(),
    company: $contactCompany.value.trim(),
    linkedinUrl: $contactUrl.value.trim(),
    relation: $contactRelation.value,
    source: 'LinkedIn',
  });

  $saveContactBtn.disabled = false;
  $saveContactBtnText.textContent = 'Save Contact';
  clearEl($contactResultContent);
  $contactResultContent.appendChild(
    createEl(
      'div',
      res.success ? 'alert-banner alert-success' : 'alert-banner alert-error',
      res.success ? `Contact saved: ${name}` : res.error || 'Failed to save contact.'
    )
  );
  $contactResultSection.classList.remove('hidden');
  if (res.success) void loadContacts();
});

// ─── Minimal Link Capture Flow (open/shared link + category -> Dashboard) ───
async function inspectActiveTabForLinks() {
  const url = currentTab?.url || '';
  if (!url || !/^https?:/i.test(url)) {
    $anDomain.textContent = 'Browser Page';
    $anConfidenceBadge.textContent = 'Paste Link';
    $anTitleInput.value = '';
    return;
  }

  let classified: ClassifiedLinkResult | null = null;
  if (typeof currentTab?.id === 'number') {
    try {
      const resp = await chrome.tabs.sendMessage(currentTab.id, {
        type: 'INSPECT_LINK_PAGE',
      } as ExtensionMessage);
      if (resp?.success && resp.data?.classification) {
        classified = resp.data.classification as ClassifiedLinkResult;
      }
    } catch {
      classified = null;
    }
  }
  if (!classified) {
    classified = classifyPageLink({ url, title: currentTab?.title || null });
  }
  await loadClassificationIntoUI(classified);
}

async function updateLinkDuplicateBanner(classified: ClassifiedLinkResult) {
  const dupLink = await findDuplicateSavedLink(classified.canonicalUrl);
  if (dupLink.duplicate && dupLink.existing) {
    $linkDuplicateBox.classList.remove('hidden');
    $linkDuplicateDesc.textContent = `Saved in DevOS Dashboard (${CATEGORY_LABELS[dupLink.existing.category]})`;
  } else {
    $linkDuplicateBox.classList.add('hidden');
  }
}

async function loadClassificationIntoUI(classified: ClassifiedLinkResult) {
  currentClassification = classified;
  $anDomain.textContent = classified.domain;
  if (classified.subcategory) {
    $anSubcategoryBadge.textContent = classified.subcategory;
    $anSubcategoryBadge.classList.remove('hidden');
  } else {
    $anSubcategoryBadge.classList.add('hidden');
  }
  $anConfidenceBadge.textContent = `${Math.round(classified.confidence * 100)}% match`;
  $anConfidenceBadge.className = `confidence-pill ${
    classified.confidenceBand === 'high'
      ? 'conf-high'
      : classified.confidenceBand === 'medium'
      ? 'conf-med'
      : 'conf-low'
  }`;

  $anTitleInput.value = classified.title;
  $anCategorySelect.value = classified.category;
  $anNotesInput.value = '';
  $anSaveFeedback.classList.add('hidden');
  await updateLinkDuplicateBanner(classified);
}

$pasteUrlForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const raw = $pasteUrlInput.value.trim();
  if (!raw) return;
  let normalizedUrl = raw;
  if (!/^https?:\/\//i.test(normalizedUrl)) normalizedUrl = `https://${normalizedUrl}`;
  try {
    new URL(normalizedUrl);
  } catch {
    showFeedback($anSaveFeedback, 'Enter a valid http:// or https:// URL.', 'error');
    return;
  }
  const classified = classifyPageLink({ url: normalizedUrl });
  $pasteUrlInput.value = '';
  await loadClassificationIntoUI(classified);
});

$anCategorySelect.addEventListener('change', () => {
  if (!currentClassification) return;
  currentClassification = {
    ...currentClassification,
    category: $anCategorySelect.value as LinkCategory,
  };
});

function showFeedback(el: HTMLElement, msg: string, tone: 'success' | 'warn' | 'error') {
  el.textContent = msg;
  el.className = `alert-banner alert-${tone}`;
  el.classList.remove('hidden');
}

$anSaveLinkBtn.addEventListener('click', async () => {
  if (!currentClassification) {
    showFeedback($anSaveFeedback, 'Open a page or paste a link first.', 'warn');
    return;
  }
  $anSaveLinkBtn.disabled = true;
  const cat = $anCategorySelect.value as LinkCategory;
  const res = await saveSmartLink({
    classified: currentClassification,
    title: $anTitleInput.value.trim() || currentClassification.title,
    category: cat,
    subcategory: CATEGORY_LABELS[cat],
    notes: $anNotesInput.value.trim(),
  });
  $anSaveLinkBtn.disabled = false;

  if (res.duplicate) {
    showFeedback($anSaveFeedback, 'Already saved in your DevOS Dashboard.', 'warn');
  } else if (res.localOnly) {
    showFeedback($anSaveFeedback, res.error || 'Saved locally.', 'warn');
    void loadRecentLinksPreview();
  } else if (res.queued) {
    showFeedback($anSaveFeedback, res.error || 'Queued offline for sync.', 'warn');
    await checkOfflineQueueStatus();
  } else if (res.success) {
    $anNotesInput.value = '';
    showFeedback($anSaveFeedback, 'Saved! View it in DevOS Dashboard → Saved Links.', 'success');
    void loadRecentLinksPreview();
  } else {
    showFeedback($anSaveFeedback, res.error || 'Could not save link.', 'error');
  }
});

// ─── Auth, Nav & Settings Listeners ───
function showConnectError(msg: string) {
  $connectError.textContent = msg;
  $connectError.classList.remove('hidden');
}

async function handleConnect() {
  const token = $tokenInput.value.trim();
  const backendUrl = normalizeBackendUrl($backendUrlInput.value);
  if (!token) {
    showConnectError('Please paste your DevOS extension token.');
    return;
  }

  $connectError.classList.add('hidden');
  $connectBtn.disabled = true;
  $connectBtn.textContent = 'Connecting…';

  const res = await chrome.runtime.sendMessage({
    type: 'CHECK_AUTH',
    payload: { token, backendUrl },
  } as ExtensionMessage);

  $connectBtn.disabled = false;
  $connectBtn.textContent = 'Connect';

  if (res?.success) {
    $tokenInput.value = '';
    syncServerInputs(res.backendUrl || backendUrl);
    await showConnectedShell();
  } else {
    showConnectError(res?.error || 'Could not verify token or reach DevOS server.');
  }
}

$connectBtn.addEventListener('click', () => void handleConnect());
$tokenInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') void handleConnect();
});

$presetProdBtn.addEventListener('click', () => syncServerInputs(DEFAULT_BACKEND_URL));
$presetLocalBtn.addEventListener('click', () => syncServerInputs(LOCAL_BACKEND_URL));
$setPresetProdBtn.addEventListener('click', () => syncServerInputs(DEFAULT_BACKEND_URL));
$setPresetLocalBtn.addEventListener('click', () => syncServerInputs(LOCAL_BACKEND_URL));

$disconnectBtn.addEventListener('click', async () => {
  await clearAuth();
  showAuthView();
});

$tabAutofillBtn.addEventListener('click', () => void switchTab('autofill'));
$tabCaptureBtn.addEventListener('click', () => void switchTab('capture'));
$tabLinkBtn.addEventListener('click', () => void switchTab('link'));
$openAppBtn.addEventListener('click', () => {
  void (async () => {
    const backendUrl = await getBackendUrl();
    const isLocal = /localhost|127\.0\.0\.1/.test(backendUrl);
    safeOpenExternalUrl(isLocal ? 'http://localhost:5173' : 'https://my-planner-frontend.vercel.app');
  })();
});
$refreshRecentJobsBtn.addEventListener('click', () => void loadRecentJobsPreview());
$refreshRecentLinksBtn.addEventListener('click', () => void loadRecentLinksPreview());
$openContactCaptureBtn.addEventListener('click', () => void switchTab('contact'));
$contactBackBtn.addEventListener('click', () => void switchTab('capture'));
$tabSettingsBtn.addEventListener('click', () => {
  const isSettingsOpen = !$settingsView.classList.contains('hidden');
  void switchTab(isSettingsOpen ? lastPrimaryTab : 'settings');
});
$settingsBackBtn.addEventListener('click', () => void switchTab(lastPrimaryTab));

$setSaveUrlBtn.addEventListener('click', async () => {
  const next = normalizeBackendUrl($setBackendUrlInput.value);
  await setBackendUrl(next);
  syncServerInputs(next);
});

$setDefaultReminder.addEventListener('change', async () => {
  const prefs = await savePreferences({
    defaultReminderPreset: $setDefaultReminder.value as any,
  });
  syncPreferencesUI(prefs);
});

$setAiConsentToggle.addEventListener('change', async () => {
  const prefs = await savePreferences({ aiClassificationConsent: $setAiConsentToggle.checked });
  syncPreferencesUI(prefs);
});

$setDuplicateToggle.addEventListener('change', async () => {
  const prefs = await savePreferences({ duplicateCheck: $setDuplicateToggle.checked });
  syncPreferencesUI(prefs);
});

$setNotificationsToggle.addEventListener('change', async () => {
  const prefs = await savePreferences({ browserNotifications: $setNotificationsToggle.checked });
  syncPreferencesUI(prefs);
});

$syncNowBtn.addEventListener('click', async () => {
  $syncNowBtn.disabled = true;
  $syncNowBtn.textContent = 'Syncing…';
  await chrome.runtime.sendMessage({ type: 'GET_PENDING_QUEUE' } as ExtensionMessage);
  $syncNowBtn.disabled = false;
  $syncNowBtn.textContent = 'Sync Now';
  await checkOfflineQueueStatus();
});

document.addEventListener('DOMContentLoaded', () => {
  void init();
});
