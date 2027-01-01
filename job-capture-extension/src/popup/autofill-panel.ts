import {
  draftAiAnswer,
  fetchDocumentBase64,
  getAutofillBundle,
  recordFillAudit,
  saveFieldMapping,
  saveSitePolicy,
} from '../services/api.js';
import {
  resolveTargetValue,
  STANDARD_TARGET_OPTIONS,
} from '../content/autofill/field-recognizer.js';
import type {
  ExtensionAutofillBundle,
  FieldMatchResult,
  ScanFormResult,
} from '../types/autofill.js';

interface AutofillPanelCallbacks {
  onSessionExpired: () => void;
}

export function initAutofillPanel(callbacks: AutofillPanelCallbacks) {
  const $portalName = document.getElementById('afPortalName')!;
  const $bundleMeta = document.getElementById('afBundleMeta');
  const $refreshBtn = document.getElementById('afRefreshBtn') as HTMLButtonElement | null;
  const $siteModeSelect = document.getElementById('afSiteModeSelect') as HTMLSelectElement;
  const $stepInfo = document.getElementById('afStepInfo')!;
  const $blockedNotice = document.getElementById('afBlockedNotice')!;
  const $controlsWrap = document.getElementById('afControlsWrap')!;
  const $scanBtn = document.getElementById('afScanBtn') as HTMLButtonElement;
  const $scanBtnText = document.getElementById('afScanBtnText')!;
  const $batchRow = document.getElementById('afBatchRow');
  const $selectReadyBtn = document.getElementById('afSelectReadyBtn') as HTMLButtonElement | null;
  const $clearAllBtn = document.getElementById('afClearAllBtn') as HTMLButtonElement | null;
  const $summaryPills = document.getElementById('afSummaryPills')!;
  const $docBox = document.getElementById('afDocBox')!;
  const $docSelect = document.getElementById('afDocSelect') as HTMLSelectElement;
  const $fileInputsList = document.getElementById('afFileInputsList')!;
  const $reviewList = document.getElementById('afReviewList')!;
  const $executeBar = document.getElementById('afExecuteBar')!;
  const $fillBtn = document.getElementById('afFillBtn') as HTMLButtonElement;
  const $fillBtnText = document.getElementById('afFillBtnText')!;
  const $statusBanner = document.getElementById('afStatusBanner')!;

  let currentBundle: ExtensionAutofillBundle | null = null;
  let currentScan: ScanFormResult | null = null;
  let currentTabId: number | null = null;
  let currentTabUrl = '';
  let currentDomain = '';

  function showStatus(msg: string, isError = false) {
    $statusBanner.textContent = msg;
    $statusBanner.className = `section ${isError ? 'result-error' : 'result-success'}`;
    $statusBanner.classList.remove('hidden');
  }

  function clearStatus() {
    $statusBanner.classList.add('hidden');
    $statusBanner.textContent = '';
  }

  function getAppStepKey(urlStr: string): string {
    try {
      const u = new URL(urlStr);
      return `${u.hostname.replace(/^www\./, '')}${u.pathname}`;
    } catch {
      return urlStr;
    }
  }

  async function ensureContentScript(tabId: number): Promise<void> {
    try {
      await chrome.tabs.sendMessage(tabId, { type: 'PING' });
    } catch {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ['src/content/content.js'],
      });
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  async function loadPortalAndBundle(): Promise<void> {
    clearStatus();
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url || !tab.url.startsWith('http')) {
      $portalName.textContent = 'Unsupported tab';
      $scanBtn.disabled = true;
      return;
    }

    currentTabId = tab.id;
    currentTabUrl = tab.url;
    currentDomain = new URL(tab.url).hostname.toLowerCase().replace(/^www\./, '');
    $portalName.textContent = currentDomain;
    $scanBtn.disabled = false;

    const bundleRes = await getAutofillBundle(currentDomain);
    if (!bundleRes.success) {
      if (bundleRes.error?.toLowerCase().includes('revoked or expired')) {
        callbacks.onSessionExpired();
        return;
      }
      showStatus(bundleRes.error || 'Could not sync autofill profile.', true);
      return;
    }

    currentBundle = bundleRes.data as ExtensionAutofillBundle;
    $siteModeSelect.value = currentBundle.policy?.mode || 'ASK_ALWAYS';

    if ($bundleMeta) {
      const docCount = currentBundle.documents?.length || 0;
      const ansCount = currentBundle.answers?.length || 0;
      const customCount = currentBundle.profile?.customFields?.length || 0;
      $bundleMeta.textContent = `${docCount} Resume${docCount === 1 ? '' : 's'} · ${ansCount} Saved Q&A${ansCount === 1 ? '' : 's'}${customCount ? ` · ${customCount} Custom` : ''}`;
    }

    if (currentBundle.blocked) {
      $blockedNotice.classList.remove('hidden');
      $controlsWrap.classList.add('hidden');
    } else {
      $blockedNotice.classList.add('hidden');
      $controlsWrap.classList.remove('hidden');
    }

    // Load multi-step progress hint
    const stepRes = await chrome.runtime.sendMessage({
      type: 'GET_STEP_STATE',
      payload: { appKey: getAppStepKey(currentTabUrl) },
    });
    const filled = (stepRes?.filled || []) as string[];
    if (filled.length > 0) {
      $stepInfo.textContent = `Step memory: ${filled.length} field(s) filled earlier on this application`;
      $stepInfo.classList.remove('hidden');
    } else {
      $stepInfo.classList.add('hidden');
    }
  }

  function updateFillButtonLabel() {
    if (!currentScan) return;
    const selectedCount = currentScan.fields.filter(
      (f) => f.selected && (f.status === 'ready' || f.status === 'uncertain')
    ).length;
    $fillBtn.disabled = selectedCount === 0;
    $fillBtnText.textContent =
      selectedCount > 0 ? `Autofill ${selectedCount} Selected Fields` : 'Select Fields to Autofill';
  }

  function buildTargetOptionsList(): Array<{ path: string; label: string }> {
    const opts = [...STANDARD_TARGET_OPTIONS];
    if (currentBundle?.profile?.customFields) {
      for (const cf of currentBundle.profile.customFields) {
        opts.push({ path: `customFields.${cf.key}`, label: `Custom: ${cf.label}` });
      }
    }
    if (currentBundle?.answers) {
      for (const ans of currentBundle.answers) {
        opts.push({ path: `answers.${ans.questionKey}`, label: `Answer: ${ans.questionPrompt}` });
      }
    }
    return opts;
  }

  function renderScanResults(scan: ScanFormResult) {
    currentScan = scan;
    $portalName.textContent = `${scan.portalName} (${scan.domain})`;

    const ready = scan.fields.filter((f) => f.status === 'ready');
    const uncertain = scan.fields.filter((f) => f.status === 'uncertain');
    const missing = scan.fields.filter((f) => f.status === 'missing');
    const fileInputs = scan.fields.filter((f) => f.status === 'file_input');
    const unsupported = scan.fields.filter((f) => f.status === 'unsupported');

    $summaryPills.replaceChildren();
    const makePill = (cls: string, text: string) => {
      const span = document.createElement('span');
      span.className = `af-pill ${cls}`;
      span.textContent = text;
      return span;
    };
    $summaryPills.append(
      makePill('ready', `${ready.length} Ready`),
      makePill('uncertain', `${uncertain.length} Uncertain`),
      makePill('missing', `${missing.length} Missing`),
      makePill('', `${unsupported.length} Unmapped`)
    );
    $summaryPills.classList.remove('hidden');

    // Render Document Upload Controls
    const docs = currentBundle?.documents || [];
    if (fileInputs.length > 0) {
      $docBox.classList.remove('hidden');
      $docSelect.replaceChildren();
      if (docs.length === 0) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = 'No resumes uploaded in DevOS Autofill Vault';
        $docSelect.appendChild(opt);
      } else {
        docs.forEach((d) => {
          const opt = document.createElement('option');
          opt.value = d.id;
          opt.textContent = `${d.label} (${d.versionLabel})${d.isDefault ? ' ★' : ''}`;
          if (d.isDefault) opt.selected = true;
          $docSelect.appendChild(opt);
        });
      }

      $fileInputsList.replaceChildren();
      fileInputs.forEach((fi) => {
        const row = document.createElement('div');
        row.className = 'af-file-row';

        const lbl = document.createElement('span');
        lbl.textContent = `${fi.rawLabel}${fi.acceptAttr ? ` (${fi.acceptAttr})` : ''}`;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'af-btn-secondary';
        btn.textContent = 'Attach Selected';
        btn.disabled = docs.length === 0;
        btn.addEventListener('click', async () => {
          const docId = $docSelect.value;
          const docMeta = docs.find((d) => d.id === docId);
          if (!docId || !docMeta || currentTabId === null) return;

          btn.disabled = true;
          btn.textContent = 'Attaching…';
          try {
            const fileRes = await fetchDocumentBase64(docId);
            if (!fileRes.success || !fileRes.data) {
              showStatus(fileRes.error || 'Failed to download document from vault.', true);
              return;
            }
            const attachRes = await chrome.tabs.sendMessage(currentTabId, {
              type: 'ATTACH_DOCUMENT_TO_INPUT',
              payload: {
                fieldId: fi.fieldId,
                fileName: docMeta.fileName,
                mimeType: fileRes.data.mimeType,
                bytesBase64: fileRes.data.bytesBase64,
              },
            });
            if (attachRes?.success) {
              showStatus(`Attached "${docMeta.fileName}" to "${fi.rawLabel}".`);
            } else {
              showStatus(attachRes?.error || 'Could not attach document to portal input.', true);
            }
          } finally {
            btn.disabled = false;
            btn.textContent = 'Attach Selected';
          }
        });

        row.append(lbl, btn);
        $fileInputsList.appendChild(row);
      });
    } else {
      $docBox.classList.add('hidden');
    }

    // Render Field Cards (Safe DOM APIs only — zero innerHTML with page data)
    $reviewList.replaceChildren();
    const targetOptions = buildTargetOptionsList();
    const reviewFields = scan.fields.filter((f) => f.status !== 'file_input');

    reviewFields.forEach((field: FieldMatchResult) => {
      const card = document.createElement('div');
      card.className = `af-field-card ${field.status}`;

      const head = document.createElement('div');
      head.className = 'af-field-head';

      if (field.status === 'ready' || field.status === 'uncertain') {
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = field.selected;
        cb.addEventListener('change', () => {
          field.selected = cb.checked;
          updateFillButtonLabel();
        });
        head.appendChild(cb);
      }

      const meta = document.createElement('div');
      meta.className = 'af-field-meta';

      const lbl = document.createElement('div');
      lbl.className = 'af-field-label';
      lbl.textContent = field.rawLabel;

      const sub = document.createElement('div');
      sub.className = 'af-field-sub';
      const pct = Math.round(field.confidence * 100);
      sub.textContent =
        field.status === 'ready'
          ? `→ ${field.targetLabel} (${pct}% • ${field.source})`
          : field.status === 'uncertain'
          ? `⚠ Uncertain ${pct}% → ${field.targetLabel}`
          : field.reason || field.status;

      meta.append(lbl, sub);
      head.appendChild(meta);
      card.appendChild(head);

      // Value preview / editor for ready & uncertain (or AI-drafted unmapped textareas)
      let valInput: HTMLInputElement | null = null;
      if (field.status === 'ready' || field.status === 'uncertain' || field.tagName === 'textarea') {
        valInput = document.createElement('input');
        valInput.type = 'text';
        valInput.className = 'af-value-input';
        valInput.value = field.proposedValue;
        valInput.placeholder = field.status === 'unsupported' ? 'Draft or enter response…' : '';
        valInput.addEventListener('input', () => {
          field.proposedValue = valInput!.value;
          if (field.status === 'unsupported' && valInput!.value.trim()) {
            field.status = 'uncertain';
            field.selected = true;
            updateFillButtonLabel();
          }
        });
        card.appendChild(valInput);
      }

      // Correction / Mapping + AI Draft Actions
      if (field.status === 'uncertain' || field.status === 'unsupported') {
        const row = document.createElement('div');
        row.className = 'af-actions-row';

        if (field.source !== 'blocked') {
          const mapSelect = document.createElement('select');
          mapSelect.className = 'af-mini-select';
          const blankOpt = document.createElement('option');
          blankOpt.value = '';
          blankOpt.textContent = 'Remap field…';
          mapSelect.appendChild(blankOpt);
          targetOptions.forEach((o) => {
            const opt = document.createElement('option');
            opt.value = o.path;
            opt.textContent = o.label;
            if (o.path === field.targetPath) opt.selected = true;
            mapSelect.appendChild(opt);
          });

          const saveMapBtn = document.createElement('button');
          saveMapBtn.type = 'button';
          saveMapBtn.className = 'af-btn-secondary';
          saveMapBtn.textContent = 'Remember';
          saveMapBtn.addEventListener('click', async () => {
            const chosen = mapSelect.value;
            if (!chosen) return;
            saveMapBtn.disabled = true;
            const res = await saveFieldMapping({
              domain: scan.domain,
              portalType: scan.portalType,
              fieldSignature: field.fieldSignature,
              rawLabel: field.rawLabel,
              targetPath: chosen,
            });
            saveMapBtn.disabled = false;
            if (res.success) {
              field.targetPath = chosen;
              field.proposedValue = resolveTargetValue(
                chosen,
                currentBundle?.profile || null,
                currentBundle?.answers || []
              );
              if (valInput) valInput.value = field.proposedValue;
              field.status = field.proposedValue ? 'ready' : 'missing';
              field.selected = Boolean(field.proposedValue);
              sub.textContent = `→ Saved mapping (${chosen})`;
              updateFillButtonLabel();
              showStatus(`Saved mapping "${field.rawLabel}" → ${chosen} for ${scan.domain}.`);
            } else {
              showStatus(res.error || 'Failed to save mapping.', true);
            }
          });

          row.append(mapSelect, saveMapBtn);
        }

        if (field.tagName === 'textarea') {
          const aiBtn = document.createElement('button');
          aiBtn.type = 'button';
          aiBtn.className = 'af-btn-secondary';
          aiBtn.textContent = '✨ Draft AI';
          aiBtn.addEventListener('click', async () => {
            aiBtn.disabled = true;
            aiBtn.textContent = 'Drafting…';
            const res = await draftAiAnswer({
              question: field.rawLabel,
              companyName: scan.companyGuess,
              roleTitle: scan.roleGuess,
            });
            aiBtn.disabled = false;
            aiBtn.textContent = '✨ Draft AI';
            if (res.success && res.data?.draft) {
              field.proposedValue = res.data.draft;
              field.status = 'uncertain';
              field.selected = true;
              if (valInput) valInput.value = res.data.draft;
              updateFillButtonLabel();
              showStatus('AI draft generated from your profile. Review before filling.');
            } else {
              showStatus(res.error || 'AI drafting unavailable.', true);
            }
          });
          row.appendChild(aiBtn);
        }

        if (row.childElementCount > 0) card.appendChild(row);
      }

      $reviewList.appendChild(card);
    });

    $reviewList.classList.remove('hidden');
    $executeBar.classList.remove('hidden');
    if ($batchRow) {
      const selectableCount = reviewFields.filter(
        (f) => f.status === 'ready' || f.status === 'uncertain'
      ).length;
      $batchRow.classList.toggle('hidden', selectableCount === 0);
    }
    updateFillButtonLabel();
  }

  $refreshBtn?.addEventListener('click', async () => {
    $refreshBtn.disabled = true;
    $refreshBtn.textContent = 'Syncing…';
    await loadPortalAndBundle();
    $refreshBtn.disabled = false;
    $refreshBtn.textContent = 'Sync Profile';
  });

  $selectReadyBtn?.addEventListener('click', () => {
    if (!currentScan) return;
    currentScan.fields.forEach((f) => {
      if (f.status === 'ready') f.selected = true;
      else if (f.status === 'uncertain') f.selected = false;
    });
    renderScanResults(currentScan);
  });

  $clearAllBtn?.addEventListener('click', () => {
    if (!currentScan) return;
    currentScan.fields.forEach((f) => {
      f.selected = false;
    });
    renderScanResults(currentScan);
  });

  $siteModeSelect.addEventListener('change', async () => {
    if (!currentDomain) return;
    const mode = $siteModeSelect.value as 'ASK_ALWAYS' | 'ALLOW' | 'BLOCK';
    const res = await saveSitePolicy({
      domain: currentDomain,
      mode,
      portalType: currentScan?.portalType,
    });
    if (res.success) {
      await loadPortalAndBundle();
      showStatus(`Updated access policy for ${currentDomain} to ${mode}.`);
    } else {
      showStatus(res.error || 'Failed to update site policy.', true);
    }
  });

  $scanBtn.addEventListener('click', async () => {
    clearStatus();
    if (!currentBundle || currentBundle.blocked) {
      await loadPortalAndBundle();
      if (!currentBundle || currentBundle.blocked) return;
    }
    if (currentTabId === null) return;

    $scanBtn.disabled = true;
    $scanBtnText.textContent = 'Scanning form…';
    try {
      await ensureContentScript(currentTabId);
      const stepRes = await chrome.runtime.sendMessage({
        type: 'GET_STEP_STATE',
        payload: { appKey: getAppStepKey(currentTabUrl) },
      });
      const prevFilled = (stepRes?.filled || []) as string[];

      const res = await chrome.tabs.sendMessage(currentTabId, {
        type: 'SCAN_AUTOFILL_FORM',
        payload: { bundle: currentBundle, previouslyFilledSignatures: prevFilled },
      });
      if (res?.success && res.data) {
        renderScanResults(res.data as ScanFormResult);
      } else {
        showStatus(res?.error || 'Could not inspect this page form.', true);
      }
    } catch (err: any) {
      showStatus(err?.message || 'Unable to communicate with active tab.', true);
    } finally {
      $scanBtn.disabled = false;
      $scanBtnText.textContent = 'Rescan Application Form';
    }
  });

  $fillBtn.addEventListener('click', async () => {
    if (!currentScan || currentTabId === null) return;
    const approved = currentScan.fields.filter(
      (f) => f.selected && (f.status === 'ready' || f.status === 'uncertain') && f.proposedValue.trim()
    );
    if (approved.length === 0) return;

    $fillBtn.disabled = true;
    $fillBtnText.textContent = 'Filling…';
    try {
      const res = await chrome.tabs.sendMessage(currentTabId, {
        type: 'EXECUTE_AUTOFILL',
        payload: {
          instructions: approved.map((f) => ({
            fieldId: f.fieldId,
            value: f.proposedValue,
          })),
        },
      });

      const outcome = res?.data as {
        filledCount: number;
        failedFields: Array<{ fieldId: string; reason: string }>;
        filledSignatures: string[];
      };

      if (res?.success && outcome) {
        const filledSigs = approved
          .filter((f) => !outcome.failedFields.some((ff) => ff.fieldId === f.fieldId))
          .map((f) => f.fieldSignature);

        await chrome.runtime.sendMessage({
          type: 'SAVE_STEP_STATE',
          payload: { appKey: getAppStepKey(currentTabUrl), filled: filledSigs },
        });

        void recordFillAudit({
          domain: currentScan.domain,
          portalType: currentScan.portalType,
          pageUrl: currentTabUrl,
          filledCount: outcome.filledCount,
          skippedCount: currentScan.fields.length - outcome.filledCount,
          stepLabel: currentScan.stepSignature.slice(0, 100),
        });

        showStatus(
          `Populated ${outcome.filledCount} field(s).${
            outcome.failedFields.length ? ` ${outcome.failedFields.length} could not be set.` : ' Review and submit when ready.'
          }`
        );
      } else {
        showStatus(res?.error || 'Failed to populate fields.', true);
      }
    } finally {
      $fillBtn.disabled = false;
      updateFillButtonLabel();
    }
  });

  return {
    refresh: loadPortalAndBundle,
  };
}
