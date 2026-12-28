// ─── Content Script — Entry Point ───
// Injected into job pages. Listens for extraction requests from the service worker.

import { extractJobFromPage } from './extractor.js';
import { scanApplicationForm } from './autofill/field-recognizer.js';
import { attachDocumentToFileInput, executeAutofillInstructions } from './autofill/dom-filler.js';
import { inspectDocument } from './link-intelligence/dom-inspector.js';
import { classifyPageLink } from './link-intelligence/link-classifier.js';
import type { ExtensionMessage, ExtractionResult } from '../types/job.js';

// Listen for messages from the service worker / popup
chrome.runtime.onMessage.addListener((message: ExtensionMessage, _sender, sendResponse) => {
  // PING: Used by the service worker to check if this content script is already alive.
  // Prevents double-injection race conditions.
  if (message.type === 'PING') {
    sendResponse({ alive: true });
    return false;
  }

  if (message.type === 'EXTRACT_JOB') {
    (async () => {
      try {
        const result = await extractJobFromPage();
        sendResponse(result);
      } catch (err: any) {
        console.error('[DevOS] Extraction error:', err);
        sendResponse({
          data: {
            title: null, company: null, location: null, description: null,
            employmentType: null, experienceMin: null, experienceMax: null,
            salaryMin: null, salaryMax: null, skills: [], education: [],
            postedDate: null, applicationDeadline: null,
          },
          confidence: 0,
          method: 'dom',
          detectedSite: 'generic',
          isValid: false,
        } satisfies ExtractionResult);
      }
    })();
    return true; // keep channel open for async
  }

  if (message.type === 'EXTRACT_CONTACT') {
    (async () => {
      try {
        const name = document.querySelector('h1.text-heading-xlarge')?.textContent?.trim() || 
                     document.querySelector('.text-heading-xlarge')?.textContent?.trim();
        const role = document.querySelector('.text-body-medium')?.textContent?.trim();
        const company = document.querySelector('.pv-text-details__right-panel .inline-show-more-text')?.textContent?.trim();
        
        sendResponse({
          success: true,
          data: {
            name: name || '',
            role: role || '',
            company: company || ''
          }
        });
      } catch (err: any) {
        console.error('[DevOS] Contact Extraction error:', err);
        sendResponse({ success: false, error: err.message });
      }
    })();
    return true;
  }

  if (message.type === 'DETECT_PAGE') {
    const hostname = window.location.hostname.toLowerCase();
    let siteName = hostname.replace('www.', '');
    if (hostname.includes('linkedin.com')) siteName = 'LinkedIn';
    else if (hostname.includes('indeed.com')) siteName = 'Indeed';
    else if (hostname.includes('naukri.com')) siteName = 'Naukri';

    sendResponse({
      isJobPage: true, // Let the extractor figure out specifics
      siteName,
      siteKey: siteName.toLowerCase(),
      pageTitle: document.title,
      url: window.location.href,
    });
    return false;
  }

  if (message.type === 'SCAN_AUTOFILL_FORM') {
    try {
      const result = scanApplicationForm(
        document,
        window.location.href,
        message.payload.bundle,
        message.payload.previouslyFilledSignatures || []
      );
      sendResponse({ success: true, data: result });
    } catch (err: any) {
      sendResponse({ success: false, error: err?.message || 'Failed to scan page form' });
    }
    return false;
  }

  if (message.type === 'EXECUTE_AUTOFILL') {
    try {
      const instructions = Array.isArray(message.payload?.instructions)
        ? message.payload.instructions
        : [];
      const outcome = executeAutofillInstructions(document, instructions);
      sendResponse({ success: true, data: outcome });
    } catch (err: any) {
      sendResponse({ success: false, error: err?.message || 'Failed to fill fields' });
    }
    return false;
  }

  if (message.type === 'ATTACH_DOCUMENT_TO_INPUT') {
    try {
      const res = attachDocumentToFileInput(document, message.payload);
      sendResponse(res);
    } catch (err: any) {
      sendResponse({ success: false, error: err?.message || 'Failed to attach document' });
    }
    return false;
  }

  if (message.type === 'INSPECT_LINK_PAGE') {
    try {
      const inspection = inspectDocument(document, window.location.href);
      const classification = classifyPageLink(inspection);
      sendResponse({ success: true, data: { inspection, classification } });
    } catch (err: any) {
      sendResponse({ success: false, error: err?.message || 'Failed to inspect page' });
    }
    return false;
  }
});
