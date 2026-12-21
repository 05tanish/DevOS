import type {
  ExtensionMessage,
  PageDetection,
  CaptureStage,
  JobImportResponse,
} from '../types/job.js';
import {
  DEFAULT_BACKEND_URL,
  LOCAL_BACKEND_URL,
  getContacts,
  createContact,
  getBackendUrl,
  clearAuth,
  normalizeBackendUrl,
} from '../services/api.js';
import { connectWithToken } from '../services/auth.js';
import { initAutofillPanel } from './autofill-panel.js';

// ─── DOM Elements ───
const $connectionStatus = document.getElementById('connectionStatus')!;
const $connectionText = document.getElementById('connectionText')!;
const $disconnectBtn = document.getElementById('disconnectBtn') as HTMLButtonElement;
const $modeTabs = document.getElementById('modeTabs')!;
const $tabAutofillBtn = document.getElementById('tabAutofillBtn')!;
const $tabCaptureBtn = document.getElementById('tabCaptureBtn')!;
const $autofillView = document.getElementById('autofillView')!;
const $notConnectedView = document.getElementById('notConnectedView')!;
const $captureView = document.getElementById('captureView')!;
const $backendUrlInput = document.getElementById('backendUrlInput') as HTMLInputElement;
const $serverHealth = document.getElementById('serverHealth')!;
const $presetProdBtn = document.getElementById('presetProdBtn') as HTMLButtonElement;
const $presetLocalBtn = document.getElementById('presetLocalBtn') as HTMLButtonElement;
const $tokenInput = document.getElementById('tokenInput') as HTMLInputElement;
const $connectBtn = document.getElementById('connectBtn')!;
const $connectError = document.getElementById('connectError')!;
const $siteName = document.getElementById('siteName')!;
const $pageStatus = document.getElementById('pageStatus')!;
const $pageStatusText = document.getElementById('pageStatusText')!;
const $captureBtn = document.getElementById('captureBtn') as HTMLButtonElement;
const $captureBtnText = document.getElementById('captureBtnText')!;
const $captureBtnIcon = document.getElementById('captureBtnIcon')!;
const $progressSection = document.getElementById('progressSection')!;
const $resultSection = document.getElementById('resultSection')!;
const $resultContent = document.getElementById('resultContent')!;
const $queueSection = document.getElementById('queueSection')!;
const $queueCount = document.getElementById('queueCount')!;
const $syncNowBtn = document.getElementById('syncNowBtn')!;

// Contact Elements
const $contactSelect = document.getElementById('contactSelect') as HTMLSelectElement;
const $contactCaptureView = document.getElementById('contactCaptureView')!;
const $contactName = document.getElementById('contactName') as HTMLInputElement;
const $contactRole = document.getElementById('contactRole') as HTMLInputElement;
const $contactCompany = document.getElementById('contactCompany') as HTMLInputElement;
const $contactUrl = document.getElementById('contactUrl') as HTMLInputElement;
const $contactRelation = document.getElementById('contactRelation') as HTMLSelectElement;
const $saveContactBtn = document.getElementById('saveContactBtn') as HTMLButtonElement;
const $saveContactBtnText = document.getElementById('saveContactBtnText')!;
const $saveContactBtnIcon = document.getElementById('saveContactBtnIcon')!;
const $contactResultSection = document.getElementById('contactResultSection')!;
const $contactResultContent = document.getElementById('contactResultContent')!;

// Step elements
const steps: Record<string, HTMLElement> = {
  detect: document.getElementById('stepDetect')!,
  extract: document.getElementById('stepExtract')!,
  validate: document.getElementById('stepValidate')!,
  screenshot: document.getElementById('stepScreenshot')!,
  ai: document.getElementById('stepAI')!,
  save: document.getElementById('stepSave')!,
};

let currentStage: CaptureStage = 'idle';

// ─── Initialization ───
document.addEventListener('DOMContentLoaded', async () => {
  await checkAuth();
  await checkPendingQueue();
});

// ─── Auth & Server Health ───
let healthSeq = 0;

async function probeServerHealth(rawUrl: string): Promise<void> {
  const seq = ++healthSeq;
  const target = normalizeBackendUrl(rawUrl);
  $serverHealth.textContent = 'Checking…';
  $serverHealth.className = 'server-health';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(`${target}/health`, {
      credentials: 'omit',
      signal: controller.signal,
    });
    if (seq !== healthSeq) return;
    if (res.ok) {
      $serverHealth.textContent = '● Reachable';
      $serverHealth.className = 'server-health ok';
    } else {
      $serverHealth.textContent = `● HTTP ${res.status}`;
      $serverHealth.className = 'server-health fail';
    }
  } catch {
    if (seq !== healthSeq) return;
    $serverHealth.textContent = '● Unreachable';
    $serverHealth.className = 'server-health fail';
  } finally {
    clearTimeout(timer);
  }
}

function syncPresetHighlight(currentUrl: string): void {
  const norm = normalizeBackendUrl(currentUrl);
  $presetProdBtn.classList.toggle('active', norm === DEFAULT_BACKEND_URL);
  $presetLocalBtn.classList.toggle('active', norm === LOCAL_BACKEND_URL);
}

$presetProdBtn.addEventListener('click', () => {
  $backendUrlInput.value = DEFAULT_BACKEND_URL;
  syncPresetHighlight(DEFAULT_BACKEND_URL);
  $connectError.classList.add('hidden');
  void probeServerHealth(DEFAULT_BACKEND_URL);
});

$presetLocalBtn.addEventListener('click', () => {
  $backendUrlInput.value = LOCAL_BACKEND_URL;
  syncPresetHighlight(LOCAL_BACKEND_URL);
  $connectError.classList.add('hidden');
  void probeServerHealth(LOCAL_BACKEND_URL);
});

$backendUrlInput.addEventListener('input', () => {
  syncPresetHighlight($backendUrlInput.value);
  $connectError.classList.add('hidden');
});

$backendUrlInput.addEventListener('blur', () => {
  if ($backendUrlInput.value.trim()) {
    void probeServerHealth($backendUrlInput.value);
  }
});

async function checkAuth(): Promise<void> {
  const storedBackendUrl = await getBackendUrl();
  $backendUrlInput.value = storedBackendUrl;
  syncPresetHighlight(storedBackendUrl);

  const result = await chrome.storage.local.get(['extensionToken']);
  const token = result.extensionToken as string | undefined;

  if (token) {
    showConnected(storedBackendUrl);
    await loadContacts();
    await detectPage();
  } else {
    showDisconnected();
    void probeServerHealth(storedBackendUrl);
  }
}

function formatHostLabel(urlStr: string): string {
  try {
    return new URL(urlStr).host;
  } catch {
    return urlStr;
  }
}

function switchPopupMode(mode: 'autofill' | 'capture') {
  const isAutofill = mode === 'autofill';
  $tabAutofillBtn.classList.toggle('active', isAutofill);
  $tabCaptureBtn.classList.toggle('active', !isAutofill);
  $autofillView.classList.toggle('hidden', !isAutofill);
  $captureView.classList.toggle('hidden', isAutofill);
  $contactCaptureView.classList.add('hidden');
}

const autofillPanel = initAutofillPanel({
  onSessionExpired: () => {
    showDisconnected();
  },
});

$tabAutofillBtn.addEventListener('click', () => {
  switchPopupMode('autofill');
  void autofillPanel.refresh();
});

$tabCaptureBtn.addEventListener('click', () => {
  switchPopupMode('capture');
});

function showConnected(backendUrl: string): void {
  const dot = $connectionStatus.querySelector('.status-dot')!;
  dot.classList.remove('disconnected');
  dot.classList.add('connected');
  $connectionText.textContent = formatHostLabel(backendUrl);
  $disconnectBtn.classList.remove('hidden');
  $modeTabs.classList.remove('hidden');
  $notConnectedView.classList.add('hidden');
  $connectError.classList.add('hidden');
  switchPopupMode('autofill');
  void autofillPanel.refresh();
}

function showDisconnected(): void {
  const dot = $connectionStatus.querySelector('.status-dot')!;
  dot.classList.remove('connected');
  dot.classList.add('disconnected');
  $connectionText.textContent = 'Not connected';
  $disconnectBtn.classList.add('hidden');
  $modeTabs.classList.add('hidden');
  $notConnectedView.classList.remove('hidden');
  $autofillView.classList.add('hidden');
  $captureView.classList.add('hidden');
  $contactCaptureView.classList.add('hidden');
}

$disconnectBtn.addEventListener('click', async () => {
  await clearAuth();
  showDisconnected();
  void probeServerHealth($backendUrlInput.value || DEFAULT_BACKEND_URL);
});

function showConnectError(message: string): void {
  $connectError.textContent = message;
  $connectError.classList.remove('hidden');
}

// Connect button handler — verifies directly via popup fetch (no SW wakeup bottleneck)
$connectBtn.addEventListener('click', async () => {
  const token = $tokenInput.value.trim();
  const backendUrl = normalizeBackendUrl($backendUrlInput.value || DEFAULT_BACKEND_URL);

  if (!token) {
    showConnectError('Please paste an extension token from DevOS Settings → Chrome Extension.');
    return;
  }

  $connectError.classList.add('hidden');
  $connectBtn.textContent = 'Connecting...';
  ($connectBtn as HTMLButtonElement).disabled = true;

  try {
    const res = await connectWithToken(token, backendUrl);

    if (res.success) {
      showConnected(backendUrl);
      await loadContacts();
      await detectPage();
    } else {
      showConnectError(res.error || `Verification failed against ${backendUrl}.`);
      $tokenInput.style.borderColor = '#ef4444';
      setTimeout(() => { $tokenInput.style.borderColor = ''; }, 2000);
      void probeServerHealth(backendUrl);
    }
  } catch (err: any) {
    console.error('Connect error:', err);
    showConnectError(err?.message || `Failed to reach ${backendUrl}.`);
  } finally {
    $connectBtn.textContent = 'Connect';
    ($connectBtn as HTMLButtonElement).disabled = false;
  }
});

// ─── Page Detection ───
async function detectPage(): Promise<void> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url) {
      showPageStatus('not-detected', '❌', 'Cannot access this page');
      return;
    }

    // Detect site from URL
    const url = new URL(tab.url);
    const hostname = url.hostname.toLowerCase();

    let siteName = 'Unknown Site';
    let isJobPage = false;

    if (hostname.includes('linkedin.com')) {
      siteName = 'LinkedIn';
      isJobPage = tab.url.includes('/jobs/') || tab.url.includes('/job/');
    } else if (hostname.includes('indeed.com')) {
      siteName = 'Indeed';
      isJobPage = tab.url.includes('/viewjob') || tab.url.includes('/jobs');
    } else if (hostname.includes('naukri.com')) {
      siteName = 'Naukri';
      isJobPage = tab.url.includes('/job-listings') || tab.url.includes('/job/');
    } else {
      siteName = hostname.replace('www.', '');
      // For unknown sites, always allow capture attempt
      isJobPage = true;
    }

    $siteName.textContent = siteName;

    if (isJobPage) {
      showPageStatus('detected', '✓', 'Job page detected');
      $captureBtn.disabled = false;
    } else if (hostname.includes('linkedin.com') && url.pathname.startsWith('/in/')) {
      showPageStatus('detected', '✓', 'LinkedIn Profile detected');
      $autofillView.classList.add('hidden');
      $captureView.classList.add('hidden');
      $contactCaptureView.classList.remove('hidden');
      
      // Auto-fill URL
      $contactUrl.value = url.href.split('?')[0]; // clean url
      
      // Trigger extraction
      await startContactExtraction(tab.id);
    } else {
      showPageStatus('not-detected', '⚠', 'May not be a job page');
      // Still allow capture — user knows best
      $captureBtn.disabled = false;
    }
  } catch (err) {
    showPageStatus('not-detected', '❌', 'Error detecting page');
    console.error('Detection error:', err);
  }
}

function showPageStatus(cls: string, icon: string, text: string): void {
  $pageStatus.className = 'page-status ' + cls;
  $pageStatus.querySelector('.status-icon')!.textContent = icon;
  $pageStatusText.textContent = text;
}

// ─── Capture Flow ───
$captureBtn.addEventListener('click', async () => {
  if (currentStage !== 'idle') return;
  await startCapture();
});

async function startCapture(): Promise<void> {
  currentStage = 'detecting';
  $captureBtn.disabled = true;
  $captureBtnText.textContent = 'Capturing...';
  $captureBtnIcon.innerHTML = '<span class="spinning">⏳</span>';
  $progressSection.classList.remove('hidden');
  $resultSection.classList.add('hidden');
  resetSteps();

  try {
    // Step 1: Detect
    setStepState('detect', 'active');
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('No active tab');
    setStepState('detect', 'done');

    // Step 2+3+4+5+6: Send to service worker which orchestrates the full flow
    setStepState('extract', 'active');
    
    // Get user selections
    const jobStatusEl = document.querySelector('input[name="jobStatus"]:checked') as HTMLInputElement;
    const jobStatus = jobStatusEl ? jobStatusEl.value : 'WISHLIST';
    const contactId = $contactSelect.value || undefined;

    const msg: ExtensionMessage = {
      type: 'CAPTURE_AND_SAVE',
      payload: { tabId: tab.id, url: tab.url, title: tab.title, status: jobStatus, contactId },
    };

    const response: { success: boolean; result?: JobImportResponse; stage?: CaptureStage; error?: string } =
      await chrome.runtime.sendMessage(msg);

    if (response.success && response.result) {
      handleCaptureSuccess(response.result);
    } else if (response.stage === 'saved_needs_review') {
      handleNeedsReview(response.result);
    } else {
      handleCaptureError(response.error || 'Unknown error');
    }
  } catch (err: any) {
    handleCaptureError(err.message || 'Capture failed');
  }
}

function renderResultCard(
  container: HTMLElement,
  variantClass: 'result-success' | 'result-warning' | 'result-error',
  titleText: string,
  details: string[]
): void {
  container.textContent = '';
  const wrapper = document.createElement('div');
  wrapper.className = variantClass;

  const titleEl = document.createElement('div');
  titleEl.className = 'result-title';
  titleEl.textContent = titleText;
  wrapper.appendChild(titleEl);

  for (const line of details) {
    const detailEl = document.createElement('div');
    detailEl.className = 'result-detail';
    detailEl.textContent = line;
    wrapper.appendChild(detailEl);
  }

  container.appendChild(wrapper);
}

function handleCaptureSuccess(result?: JobImportResponse): void {
  completeAllSteps();
  const status = result?.job?.extractionStatus || 'dom_extracted';

  $resultSection.classList.remove('hidden');
  renderResultCard($resultContent, 'result-success', '✓ Job Saved!', [
    `${result?.job?.title || 'Job'} at ${result?.job?.company || 'Unknown Company'}`,
    `Extraction: ${status.replace('_', ' ')}${result?.isDuplicate ? ' (already existed)' : ''}`,
  ]);
  resetCaptureBtn();
}

function handleNeedsReview(_result?: JobImportResponse): void {
  setStepState('extract', 'done');
  setStepState('validate', 'error');
  setStepState('screenshot', 'done');
  setStepState('ai', 'error');
  setStepState('save', 'done');

  $resultSection.classList.remove('hidden');
  renderResultCard($resultContent, 'result-warning', '⚠ Saved — Needs Review', [
    'Extraction was incomplete. Your screenshot has been saved.',
    'Complete the job details from the DevOS Job Tracker.',
  ]);
  resetCaptureBtn();
}

function handleCaptureError(error: string): void {
  $resultSection.classList.remove('hidden');
  renderResultCard($resultContent, 'result-error', '❌ Capture Failed', [
    error,
    'The capture may have been saved locally for retry.',
  ]);
  resetCaptureBtn();
}

// ─── Step Helpers ───
function setStepState(step: string, state: 'active' | 'done' | 'error' | 'skipped'): void {
  const el = steps[step];
  if (!el) return;
  el.className = 'progress-step ' + state;
  const icon = el.querySelector('.step-icon')!;
  switch (state) {
    case 'active': icon.textContent = '⏳'; icon.classList.add('pulsing'); break;
    case 'done': icon.textContent = '✓'; icon.classList.remove('pulsing'); break;
    case 'error': icon.textContent = '✗'; icon.classList.remove('pulsing'); break;
    case 'skipped': icon.textContent = '—'; icon.classList.remove('pulsing'); break;
  }
}

function resetSteps(): void {
  for (const key of Object.keys(steps)) {
    const el = steps[key];
    el.className = 'progress-step';
    el.querySelector('.step-icon')!.textContent = '⏳';
  }
}

function completeAllSteps(): void {
  for (const key of Object.keys(steps)) {
    setStepState(key, 'done');
  }
}

function resetCaptureBtn(): void {
  currentStage = 'idle';
  $captureBtn.disabled = false;
  $captureBtnText.textContent = 'Capture & Save Job';
  $captureBtnIcon.textContent = '📥';
}

// ─── Pending Queue ───
async function checkPendingQueue(): Promise<void> {
  const result = await chrome.storage.local.get('captureQueue');
  const queue: any[] = result.captureQueue || [];
  if (queue.length > 0) {
    $queueSection.classList.remove('hidden');
    $queueCount.textContent = String(queue.length);
  } else {
    $queueSection.classList.add('hidden');
  }
}

$syncNowBtn.addEventListener('click', async () => {
  const msg: ExtensionMessage = { type: 'GET_PENDING_QUEUE' };
  await chrome.runtime.sendMessage(msg);
  await checkPendingQueue();
});

// ─── Contacts ───
async function loadContacts() {
  try {
    const res = await getContacts();
    if (res.success && res.data) {
      $contactSelect.innerHTML = '<option value="">-- None --</option>';
      res.data.forEach((contact: any) => {
        const option = document.createElement('option');
        option.value = contact.id;
        option.textContent = `${contact.name}${contact.company ? ` (${contact.company})` : ''}`;
        $contactSelect.appendChild(option);
      });
    } else {
      $contactSelect.innerHTML = '<option value="">Failed to load contacts</option>';
    }
  } catch (err) {
    $contactSelect.innerHTML = '<option value="">Error loading contacts</option>';
  }
}

async function startContactExtraction(tabId: number) {
  try {
    // Check if script is injected
    let ready = false;
    try {
      await chrome.tabs.sendMessage(tabId, { type: 'PING' });
      ready = true;
    } catch {
      ready = false;
    }

    if (!ready) {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ['src/content/content.js'],
      });
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    const response = await chrome.tabs.sendMessage(tabId, { type: 'EXTRACT_CONTACT' });
    if (response && response.success) {
      const data = response.data;
      if (data.name) $contactName.value = data.name;
      if (data.role) $contactRole.value = data.role;
      if (data.company) $contactCompany.value = data.company;
    }
  } catch (err) {
    console.warn('Contact extraction failed', err);
  }
}

$saveContactBtn.addEventListener('click', async () => {
  const name = $contactName.value.trim();
  const role = $contactRole.value.trim();
  const company = $contactCompany.value.trim();
  const linkedinUrl = $contactUrl.value.trim();
  const relation = $contactRelation.value;

  if (!name) {
    $contactName.style.borderColor = 'var(--error)';
    setTimeout(() => { $contactName.style.borderColor = 'var(--border)'; }, 2000);
    return;
  }

  $saveContactBtn.disabled = true;
  $saveContactBtnText.textContent = 'Saving...';
  $saveContactBtnIcon.innerHTML = '<span class="spinning">⏳</span>';
  
  $contactResultSection.classList.add('hidden');

  try {
    const res = await createContact({ name, role, company, linkedinUrl, relation, source: 'LinkedIn' });
    
    $contactResultSection.classList.remove('hidden');
    if (res.success) {
      renderResultCard($contactResultContent, 'result-success', '✓ Contact Saved!', [
        `${name} at ${company || 'Unknown Company'}`,
      ]);
      // Update contacts list in background
      loadContacts();
    } else {
      throw new Error(res.error || 'Failed to save contact');
    }
  } catch (err: any) {
    $contactResultSection.classList.remove('hidden');
    renderResultCard($contactResultContent, 'result-error', '❌ Failed to save', [
      err.message || 'Unknown error',
    ]);
  } finally {
    $saveContactBtn.disabled = false;
    $saveContactBtnText.textContent = 'Save Contact';
    $saveContactBtnIcon.textContent = '👤';
  }
});
