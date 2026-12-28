import type {
  ClassifiedLinkResult,
  LinkCategory,
  JobTrackStatus,
} from '../types/link.js';
import { CATEGORY_LABELS } from '../types/link.js';
import type {
  MergedSavedLinkItem,
  SavedJobOpportunityRecord,
} from '../services/link-library.js';

export function clearEl(node: HTMLElement): void {
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

export function createEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

export function safeOpenExternalUrl(url: string): void {
  if (!/^https?:\/\//i.test(url)) return;
  if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
    void chrome.tabs.create({ url });
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export function renderEmptyState(container: HTMLElement, text: string): void {
  clearEl(container);
  container.appendChild(createEl('div', 'empty-state', text));
}

export function renderKvPairs(
  container: HTMLElement,
  rows: Array<{ label: string; value: string | null | undefined }>
): void {
  clearEl(container);
  for (const row of rows) {
    const val = row.value && row.value.trim() ? row.value.trim() : 'Unknown';
    container.appendChild(createEl('span', 'meta-k', row.label));
    container.appendChild(createEl('span', 'meta-v', val));
  }
}

export function populateCategorySelect(select: HTMLSelectElement, includeAll = false): void {
  clearEl(select);
  if (includeAll) {
    const allOpt = document.createElement('option');
    allOpt.value = 'ALL';
    allOpt.textContent = 'All Categories';
    select.appendChild(allOpt);
  }
  (Object.keys(CATEGORY_LABELS) as LinkCategory[]).forEach((cat) => {
    const opt = document.createElement('option');
    opt.value = cat;
    opt.textContent = CATEGORY_LABELS[cat];
    select.appendChild(opt);
  });
}

export function renderRecentLinksList(
  container: HTMLElement,
  items: MergedSavedLinkItem[],
  onSelect: (item: MergedSavedLinkItem) => void
): void {
  clearEl(container);
  if (items.length === 0) {
    renderEmptyState(container, 'No saved links yet. Save the current tab or paste a URL above.');
    return;
  }

  items.slice(0, 2).forEach((item) => {
    const card = createEl('div', 'item-card');
    const head = createEl('div', 'item-card-head');
    head.appendChild(createEl('div', 'item-card-title', item.title));
    head.appendChild(createEl('span', 'kind-pill', CATEGORY_LABELS[item.category] || item.category));
    card.appendChild(head);

    card.appendChild(
      createEl('div', 'item-card-sub', `${item.domain}${item.subcategory ? ` · ${item.subcategory}` : ''}`)
    );

    const actions = createEl('div', 'item-card-actions');
    const openBtn = createEl('button', 'btn-link', 'Open Link');
    openBtn.type = 'button';
    openBtn.addEventListener('click', () => safeOpenExternalUrl(item.url));

    const libBtn = createEl('button', 'btn-link', 'Manage');
    libBtn.type = 'button';
    libBtn.addEventListener('click', () => onSelect(item));

    actions.appendChild(openBtn);
    actions.appendChild(libBtn);
    card.appendChild(actions);
    container.appendChild(card);
  });
}

export function renderRecentJobsList(
  container: HTMLElement,
  jobs: SavedJobOpportunityRecord[],
  onOpenJobs: (job: SavedJobOpportunityRecord) => void
): void {
  clearEl(container);
  if (jobs.length === 0) {
    renderEmptyState(container, 'No tracked job opportunities yet.');
    return;
  }

  jobs.slice(0, 2).forEach((job) => {
    const card = createEl('div', 'item-card');
    const head = createEl('div', 'item-card-head');
    head.appendChild(createEl('div', 'item-card-title', `${job.role} · ${job.company}`));
    const pillClass = job.postingAge.isExpired
      ? 'age-pill pill-error'
      : job.postingAge.isOld
      ? 'age-pill pill-warn'
      : 'age-pill pill-muted';
    head.appendChild(createEl('span', pillClass, job.postingAge.label));
    card.appendChild(head);

    const meta = [
      job.jobType || 'Role',
      job.location || null,
      job.reminder ? `Reminder: ${new Date(job.reminder.remindAt).toLocaleDateString()}` : null,
    ]
      .filter(Boolean)
      .join(' · ');
    card.appendChild(createEl('div', 'item-card-sub', meta));

    const actions = createEl('div', 'item-card-actions');
    actions.appendChild(createEl('span', 'status-pill pill-accent', formatJobStatusLabel(job.status)));
    const inspectBtn = createEl('button', 'btn-link', 'View in Jobs');
    inspectBtn.type = 'button';
    inspectBtn.addEventListener('click', () => onOpenJobs(job));
    actions.appendChild(inspectBtn);
    card.appendChild(actions);
    container.appendChild(card);
  });
}

export function renderLibraryList(
  container: HTMLElement,
  items: MergedSavedLinkItem[],
  handlers: {
    onEdit: (item: MergedSavedLinkItem) => void;
    onDelete: (item: MergedSavedLinkItem) => void;
  }
): void {
  clearEl(container);
  if (items.length === 0) {
    renderEmptyState(container, 'No matching saved links in this filter.');
    return;
  }

  items.forEach((item) => {
    const card = createEl('div', 'item-card');
    const head = createEl('div', 'item-card-head');
    head.appendChild(createEl('div', 'item-card-title', item.title));
    head.appendChild(createEl('span', 'kind-pill', CATEGORY_LABELS[item.category] || item.category));
    card.appendChild(head);

    const savedDate = new Date(item.savedAt).toLocaleDateString();
    card.appendChild(
      createEl(
        'div',
        'item-card-sub',
        `${item.domain} · ${item.subcategory || 'Link'} · Saved ${savedDate}`
      )
    );

    if (item.notes) {
      card.appendChild(createEl('div', 'card-meta', item.notes.slice(0, 140)));
    }

    if (item.tags.length > 0) {
      const chipRow = createEl('div', 'chip-row');
      item.tags.slice(0, 5).forEach((t) => chipRow.appendChild(createEl('span', 'signal-chip', `#${t}`)));
      card.appendChild(chipRow);
    }

    const actions = createEl('div', 'item-card-actions');
    const left = createEl('div', 'action-btn-group');
    const openBtn = createEl('button', 'btn btn-xs btn-ghost', 'Open');
    openBtn.type = 'button';
    openBtn.addEventListener('click', () => safeOpenExternalUrl(item.url));

    const editBtn = createEl('button', 'btn btn-xs btn-ghost', 'Edit / Reclassify');
    editBtn.type = 'button';
    editBtn.addEventListener('click', () => handlers.onEdit(item));

    left.appendChild(openBtn);
    left.appendChild(editBtn);

    const delBtn = createEl('button', 'btn btn-xs btn-danger', 'Delete');
    delBtn.type = 'button';
    delBtn.addEventListener('click', () => handlers.onDelete(item));

    actions.appendChild(left);
    actions.appendChild(delBtn);
    card.appendChild(actions);
    container.appendChild(card);
  });
}

const JOB_STATUS_OPTIONS: Array<{ value: JobTrackStatus; label: string }> = [
  { value: 'SAVED_OPPORTUNITY', label: 'Saved / Not Applied' },
  { value: 'APPLIED', label: 'Applied' },
  { value: 'INTERVIEW', label: 'Interview' },
  { value: 'OFFER', label: 'Offer' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'EXPIRED', label: 'Expired' },
];

export function formatJobStatusLabel(status: JobTrackStatus): string {
  return JOB_STATUS_OPTIONS.find((s) => s.value === status)?.label || status;
}

export function renderJobsList(
  container: HTMLElement,
  jobs: SavedJobOpportunityRecord[],
  handlers: {
    onStatusChange: (job: SavedJobOpportunityRecord, status: JobTrackStatus) => void;
    onEditReminder: (job: SavedJobOpportunityRecord) => void;
    onDelete: (job: SavedJobOpportunityRecord) => void;
  }
): void {
  clearEl(container);
  if (jobs.length === 0) {
    renderEmptyState(container, 'No saved job opportunities match your filters.');
    return;
  }

  jobs.forEach((job) => {
    const card = createEl('div', 'item-card');
    const head = createEl('div', 'item-card-head');

    const titleWrap = createEl('div', 'flex-1');
    titleWrap.appendChild(createEl('div', 'item-card-title', job.role || 'Unknown Role'));
    titleWrap.appendChild(createEl('div', 'item-card-sub', job.company || 'Unknown'));
    head.appendChild(titleWrap);

    const ageClass = job.postingAge.isExpired
      ? 'age-pill pill-error'
      : job.postingAge.isOld
      ? 'age-pill pill-warn'
      : 'age-pill pill-muted';
    head.appendChild(createEl('span', ageClass, job.postingAge.label));
    card.appendChild(head);

    const chips = createEl('div', 'chip-row');
    if (job.opportunityKind) {
      chips.appendChild(
        createEl('span', 'kind-pill', job.opportunityKind.replace(/_/g, ' '))
      );
    }
    if (job.jobType) chips.appendChild(createEl('span', 'signal-chip', job.jobType));
    if (job.location) chips.appendChild(createEl('span', 'signal-chip', job.location));
    if (job.deadline) {
      chips.appendChild(
        createEl('span', 'signal-chip', `Deadline: ${new Date(job.deadline).toLocaleDateString()}`)
      );
    }
    card.appendChild(chips);

    if (job.reminder) {
      const remTime = new Date(job.reminder.remindAt).toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      card.appendChild(
        createEl('div', 'inline-notice', `Reminder (${job.reminder.timezone}): ${remTime}`)
      );
    }

    const actions = createEl('div', 'item-card-actions');
    const statusSelect = createEl('select', 'af-mini-select') as HTMLSelectElement;
    statusSelect.setAttribute('aria-label', `Status for ${job.role}`);
    JOB_STATUS_OPTIONS.forEach((opt) => {
      const o = document.createElement('option');
      o.value = opt.value;
      o.textContent = opt.label;
      if (job.status === opt.value) o.selected = true;
      statusSelect.appendChild(o);
    });
    statusSelect.addEventListener('change', () => {
      handlers.onStatusChange(job, statusSelect.value as JobTrackStatus);
    });

    const rightBtns = createEl('div', 'action-btn-group');
    const remBtn = createEl(
      'button',
      'btn btn-xs btn-ghost',
      job.reminder ? 'Edit Reminder' : '+ Reminder'
    );
    remBtn.type = 'button';
    remBtn.addEventListener('click', () => handlers.onEditReminder(job));

    if (job.url) {
      const openBtn = createEl('button', 'btn btn-xs btn-ghost', 'Apply Link');
      openBtn.type = 'button';
      openBtn.addEventListener('click', () => safeOpenExternalUrl(job.url));
      rightBtns.appendChild(openBtn);
    }

    const delBtn = createEl('button', 'btn btn-xs btn-danger', 'Delete');
    delBtn.type = 'button';
    delBtn.addEventListener('click', () => handlers.onDelete(job));

    rightBtns.appendChild(remBtn);
    rightBtns.appendChild(delBtn);

    actions.appendChild(statusSelect);
    actions.appendChild(rightBtns);
    card.appendChild(actions);
    container.appendChild(card);
  });
}

export function renderAnalyzeMetadata(
  metaCard: HTMLElement,
  metaList: HTMLElement,
  classified: ClassifiedLinkResult
): void {
  const rows: Array<{ label: string; value: string | null | undefined }> = [];
  if (classified.github) {
    rows.push({ label: 'GitHub Type', value: classified.github.subType });
    rows.push({ label: 'Owner', value: classified.github.owner });
    if (classified.github.repoName) {
      rows.push({ label: 'Repository', value: classified.github.repoName });
    }
    if (classified.github.primaryLanguage) {
      rows.push({ label: 'Language', value: classified.github.primaryLanguage });
    }
    if (classified.github.stars) {
      rows.push({ label: 'Stars', value: classified.github.stars });
    }
    if (classified.github.issueOrPrTitle) {
      rows.push({ label: 'Title', value: classified.github.issueOrPrTitle });
    }
  } else if (classified.description) {
    rows.push({ label: 'Summary', value: classified.description });
  }

  if (rows.length === 0) {
    metaCard.classList.add('hidden');
    return;
  }

  renderKvPairs(metaList, rows);
  metaCard.classList.remove('hidden');
}
