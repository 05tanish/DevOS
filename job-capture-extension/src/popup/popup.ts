// ─── DevOS Career & Link Assistant — Popup Controller ───
import type { ExtensionMessage, PageDetection } from '../types/job.js';
import type {
  ClassifiedLinkResult,
  LinkCategory,
  JobTrackStatus,
} from '../types/link.js';
import { CATEGORY_LABELS } from '../types/link.js';
import {
  DEFAULT_BACKEND_URL,
  LOCAL_BACKEND_URL,
  apiRequest,
  checkBackendHealth,
  classifyLinkWithAi,
  clearAuth,
  getBackendUrl,
  getExtensionToken,
  normalizeBackendUrl,
  setBackendUrl,
} from '../services/api.js';
import {
  deleteSavedJobOpportunity,
  deleteSavedLinkItem,
  fetchMergedJobOpportunities,
  fetchMergedLibrary,
  findDuplicateSavedJob,
  findDuplicateSavedLink,
  getLinkRetryQueueCount,
  getPendingLinkPreview,
  removeJobReminder,
  saveSmartJobOpportunity,
  saveSmartLink,
  setPendingLinkPreview,
  updateJobOpportunityStatus,
  updateSavedLinkItem,
  upsertJobReminder,
  type MergedSavedLinkItem,
  type SavedJobOpportunityRecord,
} from '../services/link-library.js';
import { getPreferences, savePreferences } from '../services/preferences.js';
import { classifyPageLink } from '../content/link-intelligence/link-classifier.js';
import { getBrowserTimezone } from '../content/link-intelligence/date-intelligence.js';
import { initAutofillPanel } from './autofill-panel.js';
import {
  clearEl,
  createEl,
  populateCategorySelect,
  renderAnalyzeMetadata,
  renderJobsList,
  renderKvPairs,
  renderLibraryList,
  renderRecentJobsList,
  renderRecentLinksList,
  safeOpenExternalUrl,
} from './link-views.js';

type ActiveTabName =
  | 'home'
  | 'analyze'
  | 'library'
  | 'jobs'
  | 'autofill'
  | 'settings'
  | 'capture'
  | 'contact';

let currentTab: chrome.tabs.Tab | null = null;
let currentClassification: ClassifiedLinkResult | null = null;
let currentDuplicateTarget: { kind: 'link' | 'job'; id: string } | null = null;
let cachedLibrary: MergedSavedLinkItem[] = [];
let cachedJobs: SavedJobOpportunityRecord[] = [];
let autofillInitialized = false;
let autofillHandle: { refresh: () => Promise<void> } | null = null;

// ─── DOM References ───
const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;

const $connectionStatus = $('connectionStatus');
const $connectionText = $('connectionText');
const $tabSettingsBtn = $('tabSettingsBtn') as HTMLButtonElement;
const $disconnectBtn = $('disconnectBtn') as HTMLButtonElement;

const $notConnectedView = $('notConnectedView');
const $modeTabs = $('modeTabs');
const $homeView = $('homeView');
const $analyzeView = $('analyzeView');
const $libraryView = $('libraryView');
const $jobsView = $('jobsView');
const $autofillView = $('autofillView');
const $settingsView = $('settingsView');
const $captureView = $('captureView');
const $contactCaptureView = $('contactCaptureView');

const $tabHomeBtn = $('tabHomeBtn') as HTMLButtonElement;
const $tabAnalyzeBtn = $('tabAnalyzeBtn') as HTMLButtonElement;
const $tabLibraryBtn = $('tabLibraryBtn') as HTMLButtonElement;
const $tabJobsBtn = $('tabJobsBtn') as HTMLButtonElement;
const $tabAutofillBtn = $('tabAutofillBtn') as HTMLButtonElement;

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

// Home DOM
const $homeTabDomain = $('homeTabDomain');
const $homeTabConfidence = $('homeTabConfidence');
const $homeTabTitle = $('homeTabTitle');
const $homeTabCategory = $('homeTabCategory');
const $homeAlreadySavedBanner = $('homeAlreadySavedBanner');
const $homeOpenExistingBtn = $('homeOpenExistingBtn') as HTMLButtonElement;
const $homeQuickSaveBtn = $('homeQuickSaveBtn') as HTMLButtonElement;
const $homeReviewBtn = $('homeReviewBtn') as HTMLButtonElement;
const $pasteUrlForm = $('pasteUrlForm') as HTMLFormElement;
const $pasteUrlInput = $('pasteUrlInput') as HTMLInputElement;
const $homeStatLinksCount = $('homeStatLinksCount');
const $homeStatJobsCount = $('homeStatJobsCount');
const $homeContactShortcutBtn = $('homeContactShortcutBtn') as HTMLButtonElement;
const $homeRecentLinks = $('homeRecentLinks');
const $homeRecentJobs = $('homeRecentJobs');

// Analyze DOM
const $analyzeDuplicateBox = $('analyzeDuplicateBox');
const $analyzeDuplicateDesc = $('analyzeDuplicateDesc');
const $analyzeOpenExistingBtn = $('analyzeOpenExistingBtn') as HTMLButtonElement;
const $analyzeExpiredWarn = $('analyzeExpiredWarn');
const $analyzeExpiredText = $('analyzeExpiredText');
const $anDomain = $('anDomain');
const $anConfidenceBadge = $('anConfidenceBadge');
const $anTitleInput = $('anTitleInput') as HTMLInputElement;
const $anCategorySelect = $('anCategorySelect') as HTMLSelectElement;
const $anSubcategoryInput = $('anSubcategoryInput') as HTMLInputElement;
const $anSignalsRow = $('anSignalsRow');
const $anAiClassifyBtn = $('anAiClassifyBtn') as HTMLButtonElement;
const $anAiStatusHint = $('anAiStatusHint');
const $anMetaCard = $('anMetaCard');
const $anMetaList = $('anMetaList');
const $anJobPreviewCard = $('anJobPreviewCard');
const $anJobKindPill = $('anJobKindPill');
const $anJobRoleInput = $('anJobRoleInput') as HTMLInputElement;
const $anJobCompanyInput = $('anJobCompanyInput') as HTMLInputElement;
const $anJobTypeSelect = $('anJobTypeSelect') as HTMLSelectElement;
const $anJobLocationInput = $('anJobLocationInput') as HTMLInputElement;
const $anJobTimelineGrid = $('anJobTimelineGrid');
const $anReminderPresetSelect = $('anReminderPresetSelect') as HTMLSelectElement;
const $anReminderCustomWrap = $('anReminderCustomWrap');
const $anReminderCustomInput = $('anReminderCustomInput') as HTMLInputElement;
const $anTagsInput = $('anTagsInput') as HTMLInputElement;
const $anNotesInput = $('anNotesInput') as HTMLTextAreaElement;
const $anSaveFeedback = $('anSaveFeedback');
const $anSaveLinkBtn = $('anSaveLinkBtn') as HTMLButtonElement;
const $anSaveJobBtn = $('anSaveJobBtn') as HTMLButtonElement;
const $anOpenLegacyCaptureBtn = $('anOpenLegacyCaptureBtn') as HTMLButtonElement;

// Library DOM
const $libSearchInput = $('libSearchInput') as HTMLInputElement;
const $libCategoryFilter = $('libCategoryFilter') as HTMLSelectElement;
const $libEditPanel = $('libEditPanel');
const $libEditId = $('libEditId') as HTMLInputElement;
const $libEditTitle = $('libEditTitle') as HTMLInputElement;
const $libEditCategory = $('libEditCategory') as HTMLSelectElement;
const $libEditTags = $('libEditTags') as HTMLInputElement;
const $libEditNotes = $('libEditNotes') as HTMLTextAreaElement;
const $libEditSaveBtn = $('libEditSaveBtn') as HTMLButtonElement;
const $libEditCancelBtn = $('libEditCancelBtn') as HTMLButtonElement;
const $libList = $('libList');

// Jobs DOM
const $jobsSearchInput = $('jobsSearchInput') as HTMLInputElement;
const $jobsStatusFilter = $('jobsStatusFilter') as HTMLSelectElement;
const $jobReminderEditor = $('jobReminderEditor');
const $jobRemEditorTitle = $('jobRemEditorTitle');
const $jobRemTargetId = $('jobRemTargetId') as HTMLInputElement;
const $jobRemPresetSelect = $('jobRemPresetSelect') as HTMLSelectElement;
const $jobRemCustomWrap = $('jobRemCustomWrap');
const $jobRemCustomInput = $('jobRemCustomInput') as HTMLInputElement;
const $jobRemSaveBtn = $('jobRemSaveBtn') as HTMLButtonElement;
const $jobRemRemoveBtn = $('jobRemRemoveBtn') as HTMLButtonElement;
const $jobRemCancelEditBtn = $('jobRemCancelEditBtn') as HTMLButtonElement;
const $jobsList = $('jobsList');

// Settings DOM
const $setPresetProdBtn = $('setPresetProdBtn') as HTMLButtonElement;
const $setPresetLocalBtn = $('setPresetLocalBtn') as HTMLButtonElement;
const $setBackendUrlInput = $('setBackendUrlInput') as HTMLInputElement;
const $setServerHealth = $('setServerHealth');
const $setSaveUrlBtn = $('setSaveUrlBtn') as HTMLButtonElement;
const $setDefaultReminder = $('setDefaultReminder') as HTMLSelectElement;
const $setAiConsentToggle = $('setAiConsentToggle') as HTMLInputElement;
const $setDuplicateToggle = $('setDuplicateToggle') as HTMLInputElement;
const $setNotificationsToggle = $('setNotificationsToggle') as HTMLInputElement;

// Legacy Capture & Contact Capture DOM
const $siteName = $('siteName');
const $pageStatus = $('pageStatus');
const $pageStatusText = $('pageStatusText');
const $captureBtn = $('captureBtn') as HTMLButtonElement;
const $captureBtnText = $('captureBtnText');
const $captureStatusSelect = $('captureStatusSelect') as HTMLSelectElement;
const $contactSelect = $('contactSelect') as HTMLSelectElement;
const $capBackBtn = $('capBackBtn') as HTMLButtonElement;
const $progressSection = $('progressSection');
const $resultSection = $('resultSection');
const $resultContent = $('resultContent');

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

// ─── Initialization ───
async function init() {
  populateCategorySelect($anCategorySelect, false);
  populateCategorySelect($libCategoryFilter, true);
  populateCategorySelect($libEditCategory, false);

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
  $anReminderPresetSelect.value =
    prefs.defaultReminderPreset === 'none' ? 'none' : prefs.defaultReminderPreset;
  $anAiStatusHint.textContent = prefs.aiClassificationConsent
    ? 'Enabled in Settings'
    : 'Off · enable AI consent in Settings';
  $anAiClassifyBtn.disabled = !prefs.aiClassificationConsent;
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
  [$homeView, $analyzeView, $libraryView, $jobsView, $autofillView, $settingsView, $captureView, $contactCaptureView].forEach(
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

  await switchTab('home');
  await refreshAllDataAndTab();
}

async function switchTab(tab: ActiveTabName) {
  const views: Record<ActiveTabName, HTMLElement> = {
    home: $homeView,
    analyze: $analyzeView,
    library: $libraryView,
    jobs: $jobsView,
    autofill: $autofillView,
    settings: $settingsView,
    capture: $captureView,
    contact: $contactCaptureView,
  };

  Object.entries(views).forEach(([k, el]) => {
    el.classList.toggle('hidden', k !== tab);
  });

  $tabHomeBtn.classList.toggle('active', tab === 'home');
  $tabAnalyzeBtn.classList.toggle('active', tab === 'analyze');
  $tabLibraryBtn.classList.toggle('active', tab === 'library');
  $tabJobsBtn.classList.toggle('active', tab === 'jobs');
  $tabAutofillBtn.classList.toggle('active', tab === 'autofill');
  $tabSettingsBtn.classList.toggle('active', tab === 'settings');

  if (tab === 'autofill' && autofillHandle) {
    await autofillHandle.refresh();
  } else if (tab === 'library') {
    applyLibraryFilters();
  } else if (tab === 'jobs') {
    applyJobsFilters();
  } else if (tab === 'capture') {
    await initLegacyCaptureTab();
  } else if (tab === 'contact') {
    await initContactTab();
  }
}

async function refreshAllDataAndTab() {
  const [tabList, libItems, jobs, pendingPreview] = await Promise.all([
    chrome.tabs.query({ active: true, currentWindow: true }),
    fetchMergedLibrary(),
    fetchMergedJobOpportunities(),
    getPendingLinkPreview(),
  ]);

  currentTab = tabList[0] || null;
  cachedLibrary = libItems;
  cachedJobs = jobs;

  $homeStatLinksCount.textContent = String(cachedLibrary.length);
  $homeStatJobsCount.textContent = String(cachedJobs.length);

  renderRecentLinksList($homeRecentLinks, cachedLibrary, (item) => {
    $libSearchInput.value = item.title;
    void switchTab('library');
  });
  renderRecentJobsList($homeRecentJobs, cachedJobs, (job) => {
    $jobsSearchInput.value = job.company || job.role;
    void switchTab('jobs');
  });

  await checkOfflineQueueStatus();

  if (pendingPreview) {
    await setPendingLinkPreview(null);
    await loadClassificationIntoUI(pendingPreview);
    await switchTab('analyze');
    return;
  }

  await inspectActiveBrowserTab();
}

async function checkOfflineQueueStatus() {
  const store = await chrome.storage.local.get('captureQueue');
  const jobQueueCount = Array.isArray(store.captureQueue) ? store.captureQueue.length : 0;
  const linkQueueCount = await getLinkRetryQueueCount();
  const total = jobQueueCount + linkQueueCount;
  $queueCount.textContent = String(total);
  $queueSection.classList.toggle('hidden', total === 0);
}

async function inspectActiveBrowserTab() {
  const url = currentTab?.url || '';
  if (!url || !/^https?:/i.test(url)) {
    $homeTabDomain.textContent = 'Browser Page';
    $homeTabTitle.textContent = 'Open any webpage or paste a URL below';
    $homeTabCategory.textContent = 'System tabs (chrome://) cannot be captured.';
    $homeTabConfidence.textContent = 'N/A';
    $homeQuickSaveBtn.disabled = true;
    $homeReviewBtn.disabled = true;
    $homeContactShortcutBtn.classList.add('hidden');
    return;
  }

  $homeContactShortcutBtn.classList.toggle('hidden', !url.includes('linkedin.com/in/'));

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

async function loadClassificationIntoUI(classified: ClassifiedLinkResult) {
  currentClassification = classified;
  currentDuplicateTarget = null;

  // Home Card Updates
  $homeTabDomain.textContent = classified.domain || 'Webpage';
  $homeTabTitle.textContent = classified.title;
  $homeTabCategory.textContent = `${CATEGORY_LABELS[classified.category]} · ${classified.subcategory}`;
  $homeTabConfidence.textContent = `${Math.round(classified.confidence * 100)}% ${classified.confidenceBand}`;
  $homeTabConfidence.className = `confidence-pill ${
    classified.confidenceBand === 'high'
      ? 'conf-high'
      : classified.confidenceBand === 'medium'
      ? 'conf-med'
      : 'conf-low'
  }`;
  $homeQuickSaveBtn.disabled = false;
  $homeReviewBtn.disabled = false;

  // Duplicate Check across both Links & Jobs
  const [dupLink, dupJob] = await Promise.all([
    findDuplicateSavedLink(classified.canonicalUrl),
    findDuplicateSavedJob(classified.job?.applicationUrl || classified.canonicalUrl),
  ]);

  if (dupJob.duplicate && dupJob.existing) {
    currentDuplicateTarget = { kind: 'job', id: dupJob.existing.id };
    $homeAlreadySavedBanner.classList.remove('hidden');
    $analyzeDuplicateBox.classList.remove('hidden');
    $analyzeDuplicateDesc.textContent = `Tracked in Jobs: ${dupJob.existing.role} @ ${dupJob.existing.company}`;
  } else if (dupLink.duplicate && dupLink.existing) {
    currentDuplicateTarget = { kind: 'link', id: dupLink.existing.id };
    $homeAlreadySavedBanner.classList.remove('hidden');
    $analyzeDuplicateBox.classList.remove('hidden');
    $analyzeDuplicateDesc.textContent = `Saved in Library (${CATEGORY_LABELS[dupLink.existing.category]})`;
  } else {
    $homeAlreadySavedBanner.classList.add('hidden');
    $analyzeDuplicateBox.classList.add('hidden');
  }

  // Analyze Screen Population
  $anDomain.textContent = classified.domain;
  $anConfidenceBadge.textContent = `${Math.round(classified.confidence * 100)}% · ${
    classified.confidenceBand === 'high'
      ? 'High confidence'
      : classified.confidenceBand === 'medium'
      ? 'Review suggested'
      : 'Select category'
  }`;
  $anConfidenceBadge.className = `confidence-pill ${
    classified.confidenceBand === 'high'
      ? 'conf-high'
      : classified.confidenceBand === 'medium'
      ? 'conf-med'
      : 'conf-low'
  }`;

  $anTitleInput.value = classified.title;
  $anCategorySelect.value = classified.category;
  $anSubcategoryInput.value = classified.subcategory || '';
  $anTagsInput.value = classified.suggestedTags.join(', ');
  $anNotesInput.value = '';
  $anSaveFeedback.classList.add('hidden');

  clearEl($anSignalsRow);
  classified.signals.slice(0, 4).forEach((sig) => {
    $anSignalsRow.appendChild(createEl('span', 'signal-chip', sig));
  });

  renderAnalyzeMetadata($anMetaCard, $anMetaList, classified);
  syncJobPreviewSection(classified);
}

function syncJobPreviewSection(classified: ClassifiedLinkResult) {
  const showJobBox = classified.category === 'JOB_OPPORTUNITY' || Boolean(classified.job);
  $anJobPreviewCard.classList.toggle('hidden', !showJobBox);

  if (!showJobBox) {
    $analyzeExpiredWarn.classList.add('hidden');
    return;
  }

  const job = classified.job;
  $anJobKindPill.textContent = (classified.opportunityKind || 'listing').replace(/_/g, ' ');
  $anJobRoleInput.value = job?.title || '';
  $anJobCompanyInput.value = job?.company || '';
  $anJobTypeSelect.value = job?.jobType || '';
  const locText =
    job?.location && job?.workMode && !job.location.toLowerCase().includes(job.workMode.toLowerCase())
      ? `${job.location} · ${job.workMode}`
      : job?.location || job?.workMode || '';
  $anJobLocationInput.value = locText;

  const timelineRows: Array<{ label: string; value: string | null }> = [
    { label: 'Opportunity Age', value: classified.postingAge.label },
    { label: 'Job Posted Date', value: job?.postedAt ? formatReadableDate(job.postedAt) : 'Unknown' },
    {
      label: 'Post Published',
      value: job?.postPublishedAt ? formatReadableDate(job.postPublishedAt) : 'Unknown',
    },
    { label: 'Deadline', value: job?.deadline ? formatReadableDate(job.deadline) : 'Unknown' },
    { label: 'Source', value: job?.source || classified.domain },
    { label: 'Timezone', value: getBrowserTimezone() },
  ];
  if (job?.authorName) {
    timelineRows.push({ label: 'Author / Recruiter', value: job.authorName });
  }
  renderKvPairs($anJobTimelineGrid, timelineRows);

  if (classified.postingAge.warning) {
    $analyzeExpiredText.textContent = classified.postingAge.warning;
    $analyzeExpiredWarn.classList.remove('hidden');
  } else {
    $analyzeExpiredWarn.classList.add('hidden');
  }
}

function formatReadableDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
}

// ─── Actions: Connect & Disconnect ───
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

// ─── Navigation Listeners ───
$tabHomeBtn.addEventListener('click', () => void switchTab('home'));
$tabAnalyzeBtn.addEventListener('click', () => void switchTab('analyze'));
$tabLibraryBtn.addEventListener('click', () => void switchTab('library'));
$tabJobsBtn.addEventListener('click', () => void switchTab('jobs'));
$tabAutofillBtn.addEventListener('click', () => void switchTab('autofill'));
$tabSettingsBtn.addEventListener('click', () => void switchTab('settings'));
$('homeStatLinksBtn').addEventListener('click', () => void switchTab('library'));
$('homeViewAllLinksBtn').addEventListener('click', () => void switchTab('library'));
$('homeStatJobsBtn').addEventListener('click', () => void switchTab('jobs'));
$('homeViewAllJobsBtn').addEventListener('click', () => void switchTab('jobs'));
$homeContactShortcutBtn.addEventListener('click', () => void switchTab('contact'));
$anOpenLegacyCaptureBtn.addEventListener('click', () => void switchTab('capture'));
$capBackBtn.addEventListener('click', () => void switchTab('analyze'));
$contactBackBtn.addEventListener('click', () => void switchTab('home'));

// ─── Home Actions ───
$homeReviewBtn.addEventListener('click', () => void switchTab('analyze'));

$homeOpenExistingBtn.addEventListener('click', () => openDuplicateTarget());
$analyzeOpenExistingBtn.addEventListener('click', () => openDuplicateTarget());

function openDuplicateTarget() {
  if (!currentDuplicateTarget) return;
  if (currentDuplicateTarget.kind === 'job') {
    const match = cachedJobs.find((j) => j.id === currentDuplicateTarget?.id);
    if (match) $jobsSearchInput.value = match.company || match.role;
    void switchTab('jobs');
  } else {
    const match = cachedLibrary.find((l) => l.id === currentDuplicateTarget?.id);
    if (match) $libSearchInput.value = match.title;
    void switchTab('library');
  }
}

$homeQuickSaveBtn.addEventListener('click', async () => {
  if (!currentClassification) return;
  $homeQuickSaveBtn.disabled = true;
  $homeQuickSaveBtn.textContent = 'Saving…';

  if (currentClassification.isJobOpportunity) {
    const res = await saveSmartJobOpportunity({ classified: currentClassification });
    $homeQuickSaveBtn.disabled = false;
    $homeQuickSaveBtn.textContent = res.duplicate ? 'Already Saved' : res.success ? 'Saved Job' : 'Retry';
  } else {
    const res = await saveSmartLink({ classified: currentClassification });
    $homeQuickSaveBtn.disabled = false;
    $homeQuickSaveBtn.textContent = res.duplicate ? 'Already Saved' : res.success ? 'Saved' : 'Retry';
  }
  await refreshAllDataAndTab();
});

$pasteUrlForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const raw = $pasteUrlInput.value.trim();
  if (!raw) return;
  let normalizedUrl = raw;
  if (!/^https?:\/\//i.test(normalizedUrl)) normalizedUrl = `https://${normalizedUrl}`;
  try {
    new URL(normalizedUrl);
  } catch {
    $homeTabCategory.textContent = 'Invalid URL. Enter a valid http:// or https:// link.';
    return;
  }
  const classified = classifyPageLink({ url: normalizedUrl });
  $pasteUrlInput.value = '';
  await loadClassificationIntoUI(classified);
  await switchTab('analyze');
});

// ─── Analyze Actions ───
$anCategorySelect.addEventListener('change', () => {
  if (!currentClassification) return;
  const cat = $anCategorySelect.value as LinkCategory;
  currentClassification = { ...currentClassification, category: cat };
  if (!$anSubcategoryInput.value.trim()) {
    $anSubcategoryInput.value = CATEGORY_LABELS[cat] || '';
  }
  syncJobPreviewSection(currentClassification);
});

$anReminderPresetSelect.addEventListener('change', () => {
  $anReminderCustomWrap.classList.toggle('hidden', $anReminderPresetSelect.value !== 'custom');
});

$anAiClassifyBtn.addEventListener('click', async () => {
  if (!currentClassification) return;
  const prefs = await getPreferences();
  if (!prefs.aiClassificationConsent) {
    showAnalyzeFeedback('Enable AI Link Classification consent in Settings first.', 'error');
    return;
  }
  $anAiClassifyBtn.disabled = true;
  $anAiClassifyBtn.textContent = 'Analyzing…';

  const res = await classifyLinkWithAi({
    url: currentClassification.canonicalUrl,
    title: $anTitleInput.value.trim() || currentClassification.title,
    description: currentClassification.description,
    snippet: currentClassification.signals.join('; '),
  });

  $anAiClassifyBtn.disabled = false;
  $anAiClassifyBtn.textContent = 'Refine with DevOS AI';

  if (res.success && res.data?.category) {
    const aiCat = res.data.category as LinkCategory;
    if (CATEGORY_LABELS[aiCat]) {
      $anCategorySelect.value = aiCat;
      currentClassification.category = aiCat;
    }
    if (res.data.subcategory) {
      $anSubcategoryInput.value = res.data.subcategory;
      currentClassification.subcategory = res.data.subcategory;
    }
    if (res.data.summary && !$anNotesInput.value.trim()) {
      $anNotesInput.value = res.data.summary;
    }
    syncJobPreviewSection(currentClassification);
    showAnalyzeFeedback('AI suggestion applied. Review before saving.', 'success');
  } else {
    showAnalyzeFeedback(res.error || 'AI classification unavailable.', 'error');
  }
});

function showAnalyzeFeedback(msg: string, tone: 'success' | 'warn' | 'error') {
  $anSaveFeedback.textContent = msg;
  $anSaveFeedback.className = `alert-banner alert-${tone}`;
  $anSaveFeedback.classList.remove('hidden');
}

function parseTagsInput(val: string): string[] {
  return val
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 10);
}

$anSaveLinkBtn.addEventListener('click', async () => {
  if (!currentClassification) return;
  $anSaveLinkBtn.disabled = true;
  const res = await saveSmartLink({
    classified: currentClassification,
    title: $anTitleInput.value.trim() || currentClassification.title,
    category: $anCategorySelect.value as LinkCategory,
    subcategory: $anSubcategoryInput.value.trim(),
    notes: $anNotesInput.value.trim(),
    tags: parseTagsInput($anTagsInput.value),
  });
  $anSaveLinkBtn.disabled = false;

  if (res.duplicate) {
    showAnalyzeFeedback('Already saved in your DevOS Library.', 'warn');
  } else if (res.queued) {
    showAnalyzeFeedback(res.error || 'Queued offline for sync.', 'warn');
    await checkOfflineQueueStatus();
  } else if (res.success) {
    showAnalyzeFeedback('Link saved to DevOS Library.', 'success');
    await refreshLibraryAndMetrics();
  } else {
    showAnalyzeFeedback(res.error || 'Could not save link.', 'error');
  }
});

$anSaveJobBtn.addEventListener('click', async () => {
  if (!currentClassification) return;
  $anSaveJobBtn.disabled = true;

  const jobRes = await saveSmartJobOpportunity({
    classified: currentClassification,
    role: $anJobRoleInput.value.trim() || $anTitleInput.value.trim() || 'Unknown Role',
    company: $anJobCompanyInput.value.trim() || 'Unknown',
    location: $anJobLocationInput.value.trim() || undefined,
    jobType: $anJobTypeSelect.value || undefined,
    notes: $anNotesInput.value.trim(),
  });

  if (jobRes.duplicate) {
    $anSaveJobBtn.disabled = false;
    showAnalyzeFeedback('This job opportunity is already saved.', 'warn');
    return;
  }

  if (jobRes.queued) {
    $anSaveJobBtn.disabled = false;
    showAnalyzeFeedback(jobRes.error || 'Job queued offline.', 'warn');
    await checkOfflineQueueStatus();
    return;
  }

  if (!jobRes.success || !jobRes.job) {
    $anSaveJobBtn.disabled = false;
    showAnalyzeFeedback(jobRes.error || 'Failed to save job opportunity.', 'error');
    return;
  }

  const preset = $anReminderPresetSelect.value;
  if (preset && preset !== 'none') {
    const remRes = await upsertJobReminder({
      jobId: jobRes.job.id,
      jobTitle: jobRes.job.role,
      company: jobRes.job.company,
      url: jobRes.job.url,
      preset: preset as any,
      customIso: $anReminderCustomInput.value || null,
      deadlineIso: currentClassification.job?.deadline || null,
    });
    if (!remRes.success) {
      $anSaveJobBtn.disabled = false;
      showAnalyzeFeedback(`Job saved, but reminder failed: ${remRes.error}`, 'warn');
      await refreshLibraryAndMetrics();
      return;
    }
  }

  $anSaveJobBtn.disabled = false;
  showAnalyzeFeedback('Job opportunity saved to DevOS (status: Saved / Not Applied).', 'success');
  await refreshLibraryAndMetrics();
});

async function refreshLibraryAndMetrics() {
  const [lib, jobs] = await Promise.all([fetchMergedLibrary(), fetchMergedJobOpportunities()]);
  cachedLibrary = lib;
  cachedJobs = jobs;
  $homeStatLinksCount.textContent = String(lib.length);
  $homeStatJobsCount.textContent = String(jobs.length);
  applyLibraryFilters();
  applyJobsFilters();
}

// ─── Library Filters & Edit ───
function applyLibraryFilters() {
  const q = $libSearchInput.value.trim().toLowerCase();
  const cat = $libCategoryFilter.value || 'ALL';
  const filtered = cachedLibrary.filter((item) => {
    if (cat !== 'ALL' && item.category !== cat) return false;
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.domain.toLowerCase().includes(q) ||
      item.tags.some((t) => t.toLowerCase().includes(q)) ||
      item.notes.toLowerCase().includes(q)
    );
  });

  renderLibraryList($libList, filtered, {
    onEdit: (item) => {
      $libEditId.value = item.id;
      $libEditTitle.value = item.title;
      $libEditCategory.value = item.category;
      $libEditTags.value = item.tags.join(', ');
      $libEditNotes.value = item.notes;
      $libEditPanel.classList.remove('hidden');
    },
    onDelete: async (item) => {
      await deleteSavedLinkItem(item.id);
      await refreshLibraryAndMetrics();
    },
  });
}

$libSearchInput.addEventListener('input', applyLibraryFilters);
$libCategoryFilter.addEventListener('change', applyLibraryFilters);
$libEditCancelBtn.addEventListener('click', () => $libEditPanel.classList.add('hidden'));

$libEditSaveBtn.addEventListener('click', async () => {
  const id = $libEditId.value;
  if (!id) return;
  $libEditSaveBtn.disabled = true;
  await updateSavedLinkItem(id, {
    title: $libEditTitle.value.trim(),
    category: $libEditCategory.value as LinkCategory,
    tags: parseTagsInput($libEditTags.value),
    notes: $libEditNotes.value.trim(),
  });
  $libEditSaveBtn.disabled = false;
  $libEditPanel.classList.add('hidden');
  await refreshLibraryAndMetrics();
});

// ─── Jobs Filters & Reminder Editor ───
function applyJobsFilters() {
  const q = $jobsSearchInput.value.trim().toLowerCase();
  const st = $jobsStatusFilter.value || 'ALL';

  const filtered = cachedJobs.filter((j) => {
    if (st === 'HAS_REMINDER' && !j.reminder) return false;
    if (st !== 'ALL' && st !== 'HAS_REMINDER' && j.status !== st) return false;
    if (!q) return true;
    return (
      j.role.toLowerCase().includes(q) ||
      j.company.toLowerCase().includes(q) ||
      j.source.toLowerCase().includes(q)
    );
  });

  renderJobsList($jobsList, filtered, {
    onStatusChange: async (job, nextStatus: JobTrackStatus) => {
      await updateJobOpportunityStatus(job.id, nextStatus);
      await refreshLibraryAndMetrics();
    },
    onEditReminder: (job) => {
      $jobRemTargetId.value = job.id;
      $jobRemEditorTitle.textContent = `Reminder · ${job.role}`;
      $jobRemPresetSelect.value = (job.reminder?.preset as any) || 'tomorrow';
      $jobRemCustomWrap.classList.toggle('hidden', $jobRemPresetSelect.value !== 'custom');
      $jobRemRemoveBtn.classList.toggle('hidden', !job.reminder);
      $jobReminderEditor.classList.remove('hidden');
    },
    onDelete: async (job) => {
      await deleteSavedJobOpportunity(job.id);
      await refreshLibraryAndMetrics();
    },
  });
}

$jobsSearchInput.addEventListener('input', applyJobsFilters);
$jobsStatusFilter.addEventListener('change', applyJobsFilters);
$jobRemCancelEditBtn.addEventListener('click', () => $jobReminderEditor.classList.add('hidden'));
$jobRemPresetSelect.addEventListener('change', () => {
  $jobRemCustomWrap.classList.toggle('hidden', $jobRemPresetSelect.value !== 'custom');
});

$jobRemSaveBtn.addEventListener('click', async () => {
  const jobId = $jobRemTargetId.value;
  const job = cachedJobs.find((j) => j.id === jobId);
  if (!job) return;
  $jobRemSaveBtn.disabled = true;
  await upsertJobReminder({
    jobId: job.id,
    jobTitle: job.role,
    company: job.company,
    url: job.url,
    preset: $jobRemPresetSelect.value as any,
    customIso: $jobRemCustomInput.value || null,
    deadlineIso: job.deadline,
  });
  $jobRemSaveBtn.disabled = false;
  $jobReminderEditor.classList.add('hidden');
  await refreshLibraryAndMetrics();
});

$jobRemRemoveBtn.addEventListener('click', async () => {
  const jobId = $jobRemTargetId.value;
  if (!jobId) return;
  await removeJobReminder(jobId);
  $jobReminderEditor.classList.add('hidden');
  await refreshLibraryAndMetrics();
});

// ─── Settings & Offline Sync ───
$setSaveUrlBtn.addEventListener('click', async () => {
  const next = normalizeBackendUrl($setBackendUrlInput.value);
  await setBackendUrl(next);
  syncServerInputs(next);
  await refreshLibraryAndMetrics();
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
  await refreshLibraryAndMetrics();
});

// ─── Preserved Legacy Visual Capture & LinkedIn Contact Capture ───
async function initLegacyCaptureTab() {
  if (!currentTab?.url || !/^https?:/i.test(currentTab.url)) {
    $siteName.textContent = 'Unsupported Tab';
    $pageStatusText.textContent = 'Open a standard webpage to capture.';
    $captureBtn.disabled = true;
    return;
  }
  await populateContactsDropdown();
  if (typeof currentTab.id === 'number') {
    try {
      const detect = (await chrome.tabs.sendMessage(currentTab.id, {
        type: 'DETECT_PAGE',
      } as ExtensionMessage)) as PageDetection;
      $siteName.textContent = detect?.siteName || 'Webpage';
      $pageStatusText.textContent = 'Ready for DOM + Screenshot capture';
      $captureBtn.disabled = false;
      return;
    } catch {
      // fallback
    }
  }
  $siteName.textContent = 'Webpage';
  $pageStatusText.textContent = 'Ready for Screenshot AI capture';
  $captureBtn.disabled = false;
}

async function populateContactsDropdown() {
  try {
    const res = await apiRequest('/api/contacts?limit=100');
    if (res.success && Array.isArray(res.data?.contacts)) {
      clearEl($contactSelect);
      const defOpt = document.createElement('option');
      defOpt.value = '';
      defOpt.textContent = 'None (Direct)';
      $contactSelect.appendChild(defOpt);
      for (const c of res.data.contacts) {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = `${c.name}${c.company ? ` (${c.company})` : ''}`;
        $contactSelect.appendChild(opt);
      }
    }
  } catch {
    // ignore contact preload failure
  }
}

$captureBtn.addEventListener('click', async () => {
  if (!currentTab?.id || !currentTab?.url) return;
  $captureBtn.disabled = true;
  $captureBtnText.textContent = 'Capturing…';
  $progressSection.classList.remove('hidden');
  $resultSection.classList.add('hidden');
  $('stepDetect').className = 'progress-step active';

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

  $captureBtn.disabled = false;
  $captureBtnText.textContent = 'Capture & Save Job';
  $('stepSave').className = res?.success ? 'progress-step done' : 'progress-step error';
  clearEl($resultContent);
  $resultContent.appendChild(
    createEl(
      'div',
      res?.success ? 'alert-banner alert-success' : 'alert-banner alert-error',
      res?.success
        ? `Saved ${res?.result?.job?.role || 'job'} (${res?.result?.job?.company || 'DevOS'})`
        : res?.error || 'Capture failed.'
    )
  );
  $resultSection.classList.remove('hidden');
  await refreshLibraryAndMetrics();
});

async function initContactTab() {
  if (!currentTab?.id) return;
  $contactUrl.value = currentTab.url || '';
  $contactResultSection.classList.add('hidden');
  try {
    const res = await chrome.tabs.sendMessage(currentTab.id, {
      type: 'EXTRACT_CONTACT',
    } as ExtensionMessage);
    if (res?.success && res.data) {
      $contactName.value = res.data.name || '';
      $contactRole.value = res.data.role || '';
      $contactCompany.value = res.data.company || '';
    }
  } catch {
    // allow manual entry
  }
}

$saveContactBtn.addEventListener('click', async () => {
  const name = $contactName.value.trim();
  if (!name) return;
  $saveContactBtn.disabled = true;
  $saveContactBtnText.textContent = 'Saving…';

  const res = await apiRequest('/api/contacts', {
    method: 'POST',
    body: JSON.stringify({
      name,
      role: $contactRole.value.trim() || undefined,
      company: $contactCompany.value.trim() || undefined,
      linkedinUrl: $contactUrl.value.trim() || undefined,
      relationship: $contactRelation.value,
    }),
  });

  $saveContactBtn.disabled = false;
  $saveContactBtnText.textContent = 'Save Contact';
  clearEl($contactResultContent);
  $contactResultContent.appendChild(
    createEl(
      'div',
      res.success ? 'alert-banner alert-success' : 'alert-banner alert-error',
      res.success ? `Saved contact: ${name}` : res.error || 'Could not save contact.'
    )
  );
  $contactResultSection.classList.remove('hidden');
});

document.addEventListener('DOMContentLoaded', () => {
  void init();
});
