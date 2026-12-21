export interface FillInstruction {
  fieldId: string;
  value: string;
}

export interface FillOutcome {
  filledCount: number;
  failedFields: Array<{ fieldId: string; reason: string }>;
  filledSignatures: string[];
}

function setNativeControlValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  val: string
): void {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) {
    descriptor.set.call(el, val);
  } else {
    el.value = val;
  }
}

function dispatchControlEvents(el: HTMLElement): void {
  const win = el.ownerDocument?.defaultView || window;
  el.dispatchEvent(new win.Event('focus', { bubbles: true }));
  el.dispatchEvent(new win.Event('input', { bubbles: true }));
  el.dispatchEvent(new win.Event('change', { bubbles: true }));
  el.dispatchEvent(new win.Event('blur', { bubbles: true }));
}

function selectBestOption(select: HTMLSelectElement, rawValue: string): boolean {
  const target = rawValue.trim().toLowerCase();
  if (!target) return false;
  const options = Array.from(select.options);

  let match = options.find((o) => o.value.toLowerCase() === target || o.text.trim().toLowerCase() === target);
  if (!match) {
    match = options.find(
      (o) =>
        o.text.trim().toLowerCase().includes(target) ||
        target.includes(o.text.trim().toLowerCase())
    );
  }
  if (!match) return false;

  const descriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  if (descriptor?.set) {
    descriptor.set.call(select, match.value);
  } else {
    select.value = match.value;
  }
  dispatchControlEvents(select);
  return true;
}

function setRadioGroup(doc: Document, firstEl: HTMLInputElement, rawValue: string): boolean {
  const name = firstEl.getAttribute('name');
  const radios = name
    ? Array.from(doc.querySelectorAll(`input[type="radio"][name="${name}"]`)) as HTMLInputElement[]
    : [firstEl];

  const target = rawValue.trim().toLowerCase();
  for (const radio of radios) {
    const labelText =
      (radio.id && doc.querySelector(`label[for="${radio.id}"]`)?.textContent?.trim()) ||
      radio.closest('label')?.textContent?.trim() ||
      radio.value;

    const valNorm = (radio.value || '').trim().toLowerCase();
    const lblNorm = (labelText || '').trim().toLowerCase();

    if (
      valNorm === target ||
      lblNorm === target ||
      lblNorm.includes(target) ||
      target.includes(lblNorm)
    ) {
      radio.checked = true;
      dispatchControlEvents(radio);
      return true;
    }
  }
  return false;
}

export function executeAutofillInstructions(
  doc: Document,
  instructions: FillInstruction[]
): FillOutcome {
  let filledCount = 0;
  const failedFields: Array<{ fieldId: string; reason: string }> = [];
  const filledSignatures: string[] = [];

  for (const item of instructions) {
    const el = doc.querySelector(`[data-devos-af-id="${item.fieldId}"]`) as HTMLElement | null;
    if (!el) {
      failedFields.push({ fieldId: item.fieldId, reason: 'Element no longer on page' });
      continue;
    }

    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute('type') || '').toLowerCase();

    if (type === 'file' || type === 'password') {
      failedFields.push({ fieldId: item.fieldId, reason: 'Field type cannot be text-filled' });
      continue;
    }

    let ok = false;
    if (tag === 'select') {
      ok = selectBestOption(el as HTMLSelectElement, item.value);
    } else if (type === 'radio') {
      ok = setRadioGroup(doc, el as HTMLInputElement, item.value);
    } else if (type === 'checkbox') {
      const truthy = ['yes', 'true', '1', 'checked', 'agree'].includes(item.value.trim().toLowerCase());
      (el as HTMLInputElement).checked = truthy;
      dispatchControlEvents(el);
      ok = true;
    } else if (tag === 'input' || tag === 'textarea') {
      setNativeControlValue(el as HTMLInputElement | HTMLTextAreaElement, item.value);
      dispatchControlEvents(el);
      ok = true;
    } else if (el.getAttribute('role') === 'combobox') {
      el.focus();
      if ('value' in el) {
        (el as HTMLInputElement).value = item.value;
      }
      dispatchControlEvents(el);
      ok = true;
    }

    if (ok) {
      filledCount++;
      el.style.outline = '1.5px solid #10b981';
      setTimeout(() => {
        el.style.outline = '';
      }, 2500);
      const sig = el.getAttribute('name') || el.getAttribute('id') || item.fieldId;
      filledSignatures.push(sig);
    } else {
      failedFields.push({ fieldId: item.fieldId, reason: 'Could not match option or control' });
    }
  }

  return { filledCount, failedFields, filledSignatures };
}

export function attachDocumentToFileInput(
  doc: Document,
  payload: {
    fieldId: string;
    fileName: string;
    mimeType: string;
    bytesBase64: string;
  }
): { success: boolean; error?: string } {
  const input = doc.querySelector(`[data-devos-af-id="${payload.fieldId}"]`) as HTMLInputElement | null;
  if (!input || input.tagName.toLowerCase() !== 'input' || input.type !== 'file') {
    return { success: false, error: 'File upload input not found on page.' };
  }

  // Validate portal accept restriction
  const accept = (input.getAttribute('accept') || '').toLowerCase();
  if (accept) {
    const ext = `.${(payload.fileName.split('.').pop() || '').toLowerCase()}`;
    const acceptsMime = accept.includes(payload.mimeType.toLowerCase());
    const acceptsExt = accept.includes(ext);
    const acceptsWildcard =
      (payload.mimeType === 'application/pdf' && accept.includes('.pdf')) ||
      (payload.mimeType.includes('wordprocessingml') && accept.includes('.docx'));

    if (!acceptsMime && !acceptsExt && !acceptsWildcard) {
      return {
        success: false,
        error: `Selected file (${ext}) does not match portal accept constraint (${input.accept}).`,
      };
    }
  }

  try {
    const binaryStr = atob(payload.bytesBase64);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }

    const file = new File([bytes], payload.fileName, {
      type: payload.mimeType,
      lastModified: Date.now(),
    });

    const WinDataTransfer = doc.defaultView?.DataTransfer || DataTransfer;
    const dt = new WinDataTransfer();
    dt.items.add(file);
    input.files = dt.files;

    dispatchControlEvents(input);
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to attach file to portal input.' };
  }
}
