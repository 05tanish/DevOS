import type {
  ClassifiedLinkResult,
  JobOpportunityMeta,
  JobReminderMeta,
  JobTrackStatus,
  LinkCategory,
  PostingAgeInfo,
  SavedLinkMeta,
} from '../types/link.js';
import { CATEGORY_LABELS } from '../types/link.js';
import {
  createJob,
  createResource,
  createTask,
  deleteJob,
  deleteResource,
  deleteTask,
  importJobCompat,
  listJobs,
  listResources,
  listTasks,
  updateJob,
  updateResource,
  updateTask,
  type DevosJobRecord,
  type DevosResourceRecord,
  type DevosTaskRecord,
} from './api.js';
import { getPreferences } from './preferences.js';
import {
  computePostingAge,
  computeReminderDate,
  getBrowserTimezone,
} from '../content/link-intelligence/date-intelligence.js';
import {
  extractDomain,
  normalizeCanonicalUrl,
  sanitizeUntrustedText,
} from '../content/link-intelligence/url-normalizer.js';
import { classifyPageLink } from '../content/link-intelligence/link-classifier.js';

const SAVED_LINKS_META_KEY = 'savedLinksMeta';
const LOCAL_SAVED_LINKS_KEY = 'localSavedLinks';
const JOB_LINK_META_KEY = 'jobLinkMeta';
const LOCAL_SAVED_JOBS_KEY = 'localSavedJobs';
const JOB_REMINDERS_KEY = 'jobReminders';
const LINK_RETRY_QUEUE_KEY = 'linkRetryQueue';
const LAST_CONTEXT_PREVIEW_KEY = 'pendingLinkPreview';

export interface SavedJobOpportunityRecord {
  id: string;
  company: string;
  role: string;
  status: JobTrackStatus;
  rawBackendStatus: string;
  url: string;
  canonicalUrl: string;
  location: string | null;
  jobType: string | null;
  source: string;
  postedAt: string | null;
  postPublishedAt: string | null;
  deadline: string | null;
  postingAge: PostingAgeInfo;
  opportunityKind: string | null;
  notes: string;
  reminder: JobReminderMeta | null;
  createdAt: string;
}

export interface MergedSavedLinkItem {
  id: string;
  title: string;
  url: string;
  canonicalUrl: string;
  domain: string;
  category: LinkCategory;
  subcategory: string;
  description: string;
  tags: string[];
  notes: string;
  confidence: number;
  status: string;
  savedAt: string;
  extractedMetadata?: Record<string, unknown>;
}

export interface QueuedLinkOperation {
  id: string;
  kind: 'SAVE_LINK' | 'SAVE_JOB';
  payload: Record<string, any>;
  localMeta?: Record<string, any>;
  queuedAt: string;
  retryCount: number;
  lastError?: string;
}

function unwrapArray<T>(data: any, key: string): T[] {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data[key])) return data[key];
  if (data && Array.isArray(data.data)) return data.data;
  if (data && data.items && Array.isArray(data.items)) return data.items;
  return [];
}

function mapCategoryToResourceType(category: LinkCategory, url: string): string {
  switch (category) {
    case 'VIDEO':
      return 'YOUTUBE';
    case 'DOCUMENTATION':
      return 'DOCUMENTATION';
    case 'COURSE':
      return 'COURSE';
    case 'ARTICLE':
    case 'CAREER_ADVICE':
      return 'BLOG';
    case 'RESEARCH_PAPER':
      return /\.pdf($|\?)/i.test(url) ? 'PDF' : 'DOCUMENTATION';
    case 'LEARNING_RESOURCE':
      return 'CHEAT_SHEET';
    default:
      return 'WEBSITE';
  }
}

async function readMap<T>(key: string): Promise<Record<string, T>> {
  const res = await chrome.storage.local.get(key);
  return (res[key] && typeof res[key] === 'object' ? res[key] : {}) as Record<string, T>;
}

async function writeMap<T>(key: string, map: Record<string, T>): Promise<void> {
  await chrome.storage.local.set({ [key]: map });
}

export async function getPendingLinkPreview(): Promise<ClassifiedLinkResult | null> {
  const res = await chrome.storage.local.get(LAST_CONTEXT_PREVIEW_KEY);
  return res[LAST_CONTEXT_PREVIEW_KEY] || null;
}

export async function setPendingLinkPreview(preview: ClassifiedLinkResult | null): Promise<void> {
  if (!preview) {
    await chrome.storage.local.remove(LAST_CONTEXT_PREVIEW_KEY);
  } else {
    await chrome.storage.local.set({ [LAST_CONTEXT_PREVIEW_KEY]: preview });
  }
}

export async function findDuplicateSavedLink(urlStr: string): Promise<{
  duplicate: boolean;
  existing?: MergedSavedLinkItem;
}> {
  const canonical = normalizeCanonicalUrl(urlStr);
  const all = await fetchMergedLibrary();
  const match = all.find(
    (item) => normalizeCanonicalUrl(item.canonicalUrl || item.url) === canonical
  );
  return match ? { duplicate: true, existing: match } : { duplicate: false };
}

export async function findDuplicateSavedJob(urlStr: string): Promise<{
  duplicate: boolean;
  existing?: SavedJobOpportunityRecord;
}> {
  const canonical = normalizeCanonicalUrl(urlStr);
  const jobs = await fetchMergedJobOpportunities();
  const match = jobs.find((j) => normalizeCanonicalUrl(j.canonicalUrl || j.url) === canonical);
  return match ? { duplicate: true, existing: match } : { duplicate: false };
}

export async function saveSmartLink(params: {
  classified: ClassifiedLinkResult;
  title?: string;
  category?: LinkCategory;
  subcategory?: string;
  notes?: string;
  tags?: string[];
  forceAllowDuplicate?: boolean;
}): Promise<{
  success: boolean;
  duplicate?: boolean;
  existing?: MergedSavedLinkItem;
  item?: MergedSavedLinkItem;
  queued?: boolean;
  localOnly?: boolean;
  error?: string;
}> {
  const prefs = await getPreferences();
  const { classified } = params;
  const canonicalUrl = normalizeCanonicalUrl(classified.canonicalUrl || classified.originalUrl);
  const category = params.category || classified.category;
  const subcategory = params.subcategory || CATEGORY_LABELS[category] || classified.subcategory;
  const title = sanitizeUntrustedText(params.title || classified.title, 200) || classified.domain;
  const notes = sanitizeUntrustedText(params.notes || '', 2000);
  const cleanTags = Array.from(
    new Set(
      (params.tags || classified.suggestedTags || [])
        .map((t) => sanitizeUntrustedText(t, 32).toLowerCase())
        .filter(Boolean)
    )
  ).slice(0, 10);

  if (prefs.duplicateCheck && !params.forceAllowDuplicate) {
    const dup = await findDuplicateSavedLink(canonicalUrl);
    if (dup.duplicate && dup.existing) {
      return { success: true, duplicate: true, existing: dup.existing };
    }
  }

  const descriptionParts = [
    classified.description ? sanitizeUntrustedText(classified.description, 400) : '',
    notes ? `Notes: ${notes}` : '',
    `[${CATEGORY_LABELS[category] || category}${subcategory ? ` · ${subcategory}` : ''}]`,
  ].filter(Boolean);

  const resourcePayload = {
    title,
    type: mapCategoryToResourceType(category, canonicalUrl),
    url: canonicalUrl,
    tags: cleanTags,
    description: descriptionParts.join('\n\n'),
    status: 'TO_READ',
  };

  const res = await createResource(resourcePayload);
  if (res.success && res.data?.id) {
    const metaMap = await readMap<SavedLinkMeta>(SAVED_LINKS_META_KEY);
    const meta: SavedLinkMeta = {
      resourceId: res.data.id,
      originalUrl: classified.originalUrl,
      canonicalUrl,
      domain: classified.domain || extractDomain(canonicalUrl),
      category,
      subcategory,
      confidence: classified.confidence,
      extractedMetadata: {
        ...(classified.github ? { github: classified.github } : {}),
        notes,
        signals: classified.signals,
      },
      userStatus: 'TO_READ',
      savedAt: new Date().toISOString(),
    };
    metaMap[res.data.id] = meta;
    await writeMap(SAVED_LINKS_META_KEY, metaMap);

    return {
      success: true,
      item: {
        id: res.data.id,
        title,
        url: canonicalUrl,
        canonicalUrl,
        domain: meta.domain,
        category,
        subcategory,
        description: classified.description || '',
        tags: cleanTags,
        notes,
        confidence: classified.confidence,
        status: 'TO_READ',
        savedAt: meta.savedAt,
        extractedMetadata: meta.extractedMetadata,
      },
    };
  }

  if (res.error === 'Not authenticated' || /revoked or expired/i.test(res.error || '')) {
    return { success: false, error: res.error || 'Not authenticated. Connect DevOS first.' };
  }

  // If the server is on an older build where /api/resources doesn't accept X-Extension-Token yet (401 "no token provided"),
  // save cleanly into local extension library without putting it in the network error retry queue.
  if (res.status === 401 || res.status === 403 || res.status === 404) {
    const localId = `local_lnk_${Date.now()}`;
    const localMap = await readMap<MergedSavedLinkItem>(LOCAL_SAVED_LINKS_KEY);
    const localItem: MergedSavedLinkItem = {
      id: localId,
      title,
      url: canonicalUrl,
      canonicalUrl,
      domain: classified.domain || extractDomain(canonicalUrl),
      category,
      subcategory,
      description: classified.description || '',
      tags: cleanTags,
      notes,
      confidence: classified.confidence,
      status: 'LOCAL_ONLY',
      savedAt: new Date().toISOString(),
      extractedMetadata: {
        ...(classified.github ? { github: classified.github } : {}),
        notes,
        signals: classified.signals,
      },
    };
    localMap[localId] = localItem;
    await writeMap(LOCAL_SAVED_LINKS_KEY, localMap);
    return {
      success: true,
      localOnly: true,
      item: localItem,
      error: 'Saved in Extension Library. Deploy latest DevOS backend to sync Resources.',
    };
  }

  if (res.status && res.status >= 400 && res.status < 500) {
    return { success: false, error: res.error || `Request rejected (${res.status}).` };
  }

  await enqueueLinkOperation({
    kind: 'SAVE_LINK',
    payload: resourcePayload,
    localMeta: {
      originalUrl: classified.originalUrl,
      canonicalUrl,
      domain: classified.domain,
      category,
      subcategory,
      confidence: classified.confidence,
      notes,
      github: classified.github,
    },
  });

  return {
    success: true,
    queued: true,
    error: `${res.error || 'Offline'} — queued locally for automatic sync.`,
  };
}

export async function saveSmartJobOpportunity(params: {
  classified: ClassifiedLinkResult;
  company?: string;
  role?: string;
  location?: string;
  jobType?: string;
  notes?: string;
  forceAllowDuplicate?: boolean;
}): Promise<{
  success: boolean;
  duplicate?: boolean;
  existing?: SavedJobOpportunityRecord;
  job?: SavedJobOpportunityRecord;
  queued?: boolean;
  error?: string;
}> {
  const prefs = await getPreferences();
  const { classified } = params;
  const metaJob: Partial<JobOpportunityMeta> = classified.job || {};
  const targetUrl = normalizeCanonicalUrl(
    metaJob.applicationUrl || classified.canonicalUrl || classified.originalUrl
  );

  if (prefs.duplicateCheck && !params.forceAllowDuplicate) {
    const dup = await findDuplicateSavedJob(targetUrl);
    if (dup.duplicate && dup.existing) {
      return { success: true, duplicate: true, existing: dup.existing };
    }
  }

  const company = sanitizeUntrustedText(params.company || metaJob.company || '', 120) || 'Unknown';
  const role =
    sanitizeUntrustedText(params.role || metaJob.title || classified.title || '', 160) ||
    'Unknown Role';
  const location = sanitizeUntrustedText(params.location || metaJob.location || '', 120) || null;
  const jobType = params.jobType || metaJob.jobType || null;
  const userNotes = sanitizeUntrustedText(params.notes || '', 2000);

  const metaLines = [
    userNotes,
    classified.opportunityKind ? `Kind: ${classified.opportunityKind}` : '',
    metaJob.source ? `Source: ${metaJob.source}` : '',
    metaJob.authorName ? `Shared by: ${metaJob.authorName}` : '',
    metaJob.postedAt ? `Job Posted: ${metaJob.postedAt}` : '',
    metaJob.postPublishedAt ? `Post Published: ${metaJob.postPublishedAt}` : '',
    metaJob.deadline ? `Deadline: ${metaJob.deadline}` : '',
    metaJob.instructions ? `Instructions: ${metaJob.instructions}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  // Always start as WISHLIST ("Saved Opportunity / Not Applied") — never auto-mark APPLIED
  const jobPayload = {
    company,
    role,
    jobUrl: targetUrl,
    sourceUrl: classified.originalUrl,
    source: metaJob.source || classified.domain,
    status: 'WISHLIST',
    location,
    employmentType: jobType,
    skills: metaJob.skills || [],
    notes: metaLines || null,
    description: sanitizeUntrustedText(classified.description || '', 1200) || null,
    extractionStatus: 'dom_extracted',
  };

  let res = await createJob(jobPayload);
  let importedId: string | null = res.success && res.data?.id ? res.data.id : null;
  let createdAtStr = res.data?.createdAt || new Date().toISOString();

  // Compatibility fallback: if deployed backend still only accepts X-Extension-Token on /api/jobs/import
  if (!res.success && (res.status === 401 || res.status === 403 || res.status === 404)) {
    const compatRes = await importJobCompat({
      job: {
        title: role,
        company,
        location,
        description: jobPayload.description,
        employmentType: jobType,
        experienceMin: null,
        experienceMax: null,
        salaryMin: null,
        salaryMax: null,
        skills: metaJob.skills || [],
        education: [],
        postedDate: metaJob.postedAt || metaJob.postPublishedAt || null,
        applicationDeadline: metaJob.deadline || null,
      },
      metadata: {
        source: metaJob.source || classified.domain || 'other',
        sourceUrl: targetUrl,
        pageTitle: classified.title,
        capturedAt: new Date().toISOString(),
        extensionVersion: '1.2.0',
        extractionMethod: 'dom',
        extractionStatus: 'dom_extracted',
        extractionConfidence: classified.confidence,
      },
      status: 'WISHLIST',
    });
    if (compatRes.success) {
      res = { success: true, status: compatRes.status, data: compatRes.data?.job as any };
      importedId = compatRes.data?.job?.id || compatRes.data?.id || `imp_${Date.now()}`;
      createdAtStr = new Date().toISOString();
    }
  }

  if (res.success && importedId) {
    const jobId = importedId;
    const jobMetaMap = await readMap<Record<string, any>>(JOB_LINK_META_KEY);
    jobMetaMap[jobId] = {
      jobId,
      canonicalUrl: targetUrl,
      originalUrl: classified.originalUrl,
      opportunityKind: classified.opportunityKind,
      source: metaJob.source || classified.domain,
      postedAt: metaJob.postedAt || null,
      postedTime: metaJob.postedTime || null,
      postPublishedAt: metaJob.postPublishedAt || null,
      deadline: metaJob.deadline || null,
      jobType,
      workMode: metaJob.workMode || null,
      authorName: metaJob.authorName || null,
      instructions: metaJob.instructions || null,
      notes: userNotes,
      savedAt: new Date().toISOString(),
    };
    await writeMap(JOB_LINK_META_KEY, jobMetaMap);

    const postingAge = computePostingAge({
      postedAt: metaJob.postedAt || null,
      postPublishedAt: metaJob.postPublishedAt || null,
      deadline: metaJob.deadline || null,
    });

    return {
      success: true,
      job: {
        id: jobId,
        company,
        role,
        status: 'SAVED_OPPORTUNITY',
        rawBackendStatus: 'WISHLIST',
        url: targetUrl,
        canonicalUrl: targetUrl,
        location,
        jobType,
        source: metaJob.source || classified.domain,
        postedAt: metaJob.postedAt || null,
        postPublishedAt: metaJob.postPublishedAt || null,
        deadline: metaJob.deadline || null,
        postingAge,
        opportunityKind: classified.opportunityKind,
        notes: userNotes,
        reminder: null,
        createdAt: createdAtStr,
      },
    };
  }

  if (res.error === 'Not authenticated' || /revoked or expired/i.test(res.error || '')) {
    return { success: false, error: res.error || 'Not authenticated. Connect DevOS first.' };
  }

  if (res.status && res.status >= 400 && res.status < 500) {
    // Store locally instead of mis-queueing client/auth rejection
    const localId = `local_job_${Date.now()}`;
    const localJobsMap = await readMap<SavedJobOpportunityRecord>(LOCAL_SAVED_JOBS_KEY);
    const postingAge = computePostingAge({
      postedAt: metaJob.postedAt || null,
      postPublishedAt: metaJob.postPublishedAt || null,
      deadline: metaJob.deadline || null,
    });
    const localJob: SavedJobOpportunityRecord = {
      id: localId,
      company,
      role,
      status: 'SAVED_OPPORTUNITY',
      rawBackendStatus: 'LOCAL_ONLY',
      url: targetUrl,
      canonicalUrl: targetUrl,
      location,
      jobType,
      source: metaJob.source || classified.domain,
      postedAt: metaJob.postedAt || null,
      postPublishedAt: metaJob.postPublishedAt || null,
      deadline: metaJob.deadline || null,
      postingAge,
      opportunityKind: classified.opportunityKind,
      notes: userNotes,
      reminder: null,
      createdAt: new Date().toISOString(),
    };
    localJobsMap[localId] = localJob;
    await writeMap(LOCAL_SAVED_JOBS_KEY, localJobsMap);
    return {
      success: true,
      job: localJob,
      error: res.error,
    };
  }

  await enqueueLinkOperation({
    kind: 'SAVE_JOB',
    payload: jobPayload,
    localMeta: {
      canonicalUrl: targetUrl,
      originalUrl: classified.originalUrl,
      opportunityKind: classified.opportunityKind,
      postedAt: metaJob.postedAt || null,
      postPublishedAt: metaJob.postPublishedAt || null,
      deadline: metaJob.deadline || null,
      jobType,
      notes: userNotes,
    },
  });

  return {
    success: true,
    queued: true,
    error: `${res.error || 'Offline'} — queued locally for automatic sync.`,
  };
}

export async function upsertJobReminder(params: {
  jobId: string;
  jobTitle: string;
  company: string;
  url: string;
  preset: 'today' | 'tomorrow' | '3days' | '7days' | 'deadline' | 'custom';
  customIso?: string | null;
  deadlineIso?: string | null;
}): Promise<{ success: boolean; reminder?: JobReminderMeta; error?: string }> {
  const remindDate = computeReminderDate(params.preset, {
    customIso: params.customIso || null,
    deadline: params.deadlineIso || null,
  });
  if (!remindDate) {
    return { success: false, error: 'Please select a valid reminder date/time.' };
  }

  const remindIso = remindDate.toISOString();
  const timezone = getBrowserTimezone();
  const reminderMap = await readMap<JobReminderMeta>(JOB_REMINDERS_KEY);
  const existingLocal = reminderMap[params.jobId];
  const jobTag = `job:${params.jobId}`;

  // Also check remote tasks so we never create duplicate reminders for the same job
  let existingTaskId = existingLocal?.taskId || null;
  if (!existingTaskId) {
    const remoteTasks = await listTasks(100);
    if (remoteTasks.success) {
      const tasks = unwrapArray<DevosTaskRecord>(remoteTasks.data, 'tasks');
      const found = tasks.find((t) => Array.isArray(t.tags) && t.tags.includes(jobTag));
      if (found) existingTaskId = found.id;
    }
  }

  const taskTitle = `Apply: ${params.jobTitle} @ ${params.company}`;
  const taskDescription = [
    `Application reminder for ${params.jobTitle} at ${params.company}.`,
    `Link: ${params.url}`,
    `Timezone: ${timezone}`,
  ].join('\n');

  let taskId = `local_rem_${params.jobId}`;
  if (!params.jobId.startsWith('local_')) {
    const taskRes = existingTaskId
      ? await updateTask(existingTaskId, {
          title: taskTitle,
          description: taskDescription,
          dueDate: remindIso,
          reminderAt: remindIso,
          status: 'TODO',
        })
      : await createTask({
          title: taskTitle,
          description: taskDescription,
          priority: 'HIGH',
          status: 'TODO',
          category: 'Placement',
          dueDate: remindIso,
          reminderAt: remindIso,
          tags: ['job-reminder', jobTag],
        });

    if (taskRes.success && taskRes.data?.id) {
      taskId = taskRes.data.id;
    } else if (!taskRes.status || taskRes.status >= 500) {
      return { success: false, error: taskRes.error || 'Could not persist reminder in DevOS.' };
    }
  }

  const reminderMeta: JobReminderMeta = {
    taskId,
    jobId: params.jobId,
    jobTitle: params.jobTitle,
    company: params.company,
    remindAt: remindIso,
    timezone,
    preset: params.preset,
    status: 'PENDING',
  };
  reminderMap[params.jobId] = reminderMeta;
  await writeMap(JOB_REMINDERS_KEY, reminderMap);

  const prefs = await getPreferences();
  const alarmName = `job_rem_${params.jobId}`;
  await chrome.alarms.clear(alarmName);
  if (prefs.browserNotifications && remindDate.getTime() > Date.now()) {
    await chrome.alarms.create(alarmName, { when: remindDate.getTime() });
  }

  return { success: true, reminder: reminderMeta };
}

export async function removeJobReminder(jobId: string): Promise<{ success: boolean; error?: string }> {
  const reminderMap = await readMap<JobReminderMeta>(JOB_REMINDERS_KEY);
  const existing = reminderMap[jobId];
  if (existing?.taskId && !existing.taskId.startsWith('local_rem_')) {
    const res = await deleteTask(existing.taskId);
    if (!res.success && !String(res.error || '').includes('404') && res.status !== 401) {
      return { success: false, error: res.error || 'Failed to delete reminder' };
    }
  }
  delete reminderMap[jobId];
  await writeMap(JOB_REMINDERS_KEY, reminderMap);
  await chrome.alarms.clear(`job_rem_${jobId}`);
  return { success: true };
}

export async function updateSavedLinkItem(
  id: string,
  patch: {
    title?: string;
    category?: LinkCategory;
    subcategory?: string;
    notes?: string;
    tags?: string[];
  }
): Promise<{ success: boolean; error?: string }> {
  const metaMap = await readMap<SavedLinkMeta>(SAVED_LINKS_META_KEY);
  const curMeta = metaMap[id];
  const category = patch.category || curMeta?.category || 'BOOKMARK';
  const subcategory = patch.subcategory || CATEGORY_LABELS[category] || curMeta?.subcategory || '';

  const updatePayload: Record<string, any> = {};
  if (patch.title !== undefined) updatePayload.title = sanitizeUntrustedText(patch.title, 200);
  if (patch.tags !== undefined) updatePayload.tags = patch.tags;
  if (patch.category !== undefined) {
    updatePayload.type = mapCategoryToResourceType(category, curMeta?.canonicalUrl || '');
  }
  if (patch.notes !== undefined || patch.category !== undefined) {
    updatePayload.description = [
      patch.notes ? `Notes: ${sanitizeUntrustedText(patch.notes, 2000)}` : '',
      `[${CATEGORY_LABELS[category] || category}${subcategory ? ` · ${subcategory}` : ''}]`,
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  if (id.startsWith('local_lnk_')) {
    const localMap = await readMap<MergedSavedLinkItem>(LOCAL_SAVED_LINKS_KEY);
    if (localMap[id]) {
      localMap[id] = {
        ...localMap[id],
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.tags !== undefined ? { tags: patch.tags } : {}),
        ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
        category,
        subcategory,
      };
      await writeMap(LOCAL_SAVED_LINKS_KEY, localMap);
    }
    return { success: true };
  }

  const res = await updateResource(id, updatePayload);
  if (!res.success) return { success: false, error: res.error };

  if (curMeta) {
    metaMap[id] = {
      ...curMeta,
      category,
      subcategory,
      extractedMetadata: {
        ...(curMeta.extractedMetadata || {}),
        ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
      },
    };
  } else {
    metaMap[id] = {
      resourceId: id,
      originalUrl: '',
      canonicalUrl: '',
      domain: '',
      category,
      subcategory,
      confidence: 1,
      extractedMetadata: patch.notes !== undefined ? { notes: patch.notes } : {},
      savedAt: new Date().toISOString(),
    };
  }
  await writeMap(SAVED_LINKS_META_KEY, metaMap);
  return { success: true };
}

export async function deleteSavedLinkItem(id: string): Promise<{ success: boolean; error?: string }> {
  if (id.startsWith('local_lnk_')) {
    const localMap = await readMap<MergedSavedLinkItem>(LOCAL_SAVED_LINKS_KEY);
    delete localMap[id];
    await writeMap(LOCAL_SAVED_LINKS_KEY, localMap);
    return { success: true };
  }
  const res = await deleteResource(id);
  if (!res.success) return { success: false, error: res.error };
  const metaMap = await readMap<SavedLinkMeta>(SAVED_LINKS_META_KEY);
  delete metaMap[id];
  await writeMap(SAVED_LINKS_META_KEY, metaMap);
  return { success: true };
}

export async function updateJobOpportunityStatus(
  jobId: string,
  status: JobTrackStatus
): Promise<{ success: boolean; error?: string }> {
  if (jobId.startsWith('local_job_')) {
    const localJobsMap = await readMap<SavedJobOpportunityRecord>(LOCAL_SAVED_JOBS_KEY);
    if (localJobsMap[jobId]) {
      localJobsMap[jobId].status = status;
      await writeMap(LOCAL_SAVED_JOBS_KEY, localJobsMap);
    }
    return { success: true };
  }
  const backendStatus = status === 'SAVED_OPPORTUNITY' ? 'WISHLIST' : status;
  const res = await updateJob(jobId, { status: backendStatus });
  if (!res.success) return { success: false, error: res.error };
  return { success: true };
}

export async function deleteSavedJobOpportunity(
  jobId: string
): Promise<{ success: boolean; error?: string }> {
  await removeJobReminder(jobId);
  if (jobId.startsWith('local_job_')) {
    const localJobsMap = await readMap<SavedJobOpportunityRecord>(LOCAL_SAVED_JOBS_KEY);
    delete localJobsMap[jobId];
    await writeMap(LOCAL_SAVED_JOBS_KEY, localJobsMap);
    return { success: true };
  }
  const res = await deleteJob(jobId);
  if (!res.success) return { success: false, error: res.error };
  const jobMetaMap = await readMap<Record<string, any>>(JOB_LINK_META_KEY);
  delete jobMetaMap[jobId];
  await writeMap(JOB_LINK_META_KEY, jobMetaMap);
  return { success: true };
}

export async function fetchMergedLibrary(): Promise<MergedSavedLinkItem[]> {
  const [resResult, metaMap, localMap] = await Promise.all([
    listResources(100),
    readMap<SavedLinkMeta>(SAVED_LINKS_META_KEY),
    readMap<MergedSavedLinkItem>(LOCAL_SAVED_LINKS_KEY),
  ]);
  const resources = resResult.success
    ? unwrapArray<DevosResourceRecord>(resResult.data, 'resources')
    : [];

  const remoteItems = resources
    .filter((r) => Boolean(r.url))
    .map((r) => {
      const meta = metaMap[r.id];
      const url = r.url || '';
      const inferred = meta
        ? null
        : classifyPageLink({ url, title: r.title, metaDescription: r.description || null });
      const category = meta?.category || inferred?.category || 'BOOKMARK';
      return {
        id: r.id,
        title: r.title,
        url,
        canonicalUrl: meta?.canonicalUrl || normalizeCanonicalUrl(url),
        domain: meta?.domain || extractDomain(url),
        category,
        subcategory: meta?.subcategory || CATEGORY_LABELS[category] || '',
        description: r.description || '',
        tags: Array.isArray(r.tags) ? r.tags : [],
        notes: String((meta?.extractedMetadata as any)?.notes || ''),
        confidence: meta?.confidence ?? inferred?.confidence ?? 0.8,
        status: r.status || 'TO_READ',
        savedAt: meta?.savedAt || r.createdAt || new Date().toISOString(),
        extractedMetadata: meta?.extractedMetadata,
      };
    });

  const localItems = Object.values(localMap).sort((a, b) =>
    b.savedAt.localeCompare(a.savedAt)
  );
  return [...localItems, ...remoteItems];
}

export async function fetchMergedJobOpportunities(): Promise<SavedJobOpportunityRecord[]> {
  const [jobsRes, jobMetaMap, localReminders, tasksRes, localJobsMap] = await Promise.all([
    listJobs(100),
    readMap<Record<string, any>>(JOB_LINK_META_KEY),
    readMap<JobReminderMeta>(JOB_REMINDERS_KEY),
    listTasks(100),
    readMap<SavedJobOpportunityRecord>(LOCAL_SAVED_JOBS_KEY),
  ]);

  const jobs = jobsRes.success ? unwrapArray<DevosJobRecord>(jobsRes.data, 'jobs') : [];
  const tasks = tasksRes.success ? unwrapArray<DevosTaskRecord>(tasksRes.data, 'tasks') : [];
  const taskByJobTag = new Map<string, DevosTaskRecord>();
  for (const t of tasks) {
    for (const tag of t.tags || []) {
      if (tag.startsWith('job:')) taskByJobTag.set(tag.slice(4), t);
    }
  }

  const remoteJobs = jobs.map((j) => {
    const meta = jobMetaMap[j.id] || {};
    const remoteTask = taskByJobTag.get(j.id);
    const localRem = localReminders[j.id];
    const reminder: JobReminderMeta | null = remoteTask
      ? {
          taskId: remoteTask.id,
          jobId: j.id,
          jobTitle: j.role,
          company: j.company,
          remindAt: remoteTask.reminderAt || remoteTask.dueDate || localRem?.remindAt || '',
          timezone: localRem?.timezone || getBrowserTimezone(),
          preset: localRem?.preset || 'custom',
          status: remoteTask.status === 'DONE' ? 'DONE' : 'PENDING',
        }
      : localRem || null;

    const postingAge = computePostingAge({
      postedAt: meta.postedAt || null,
      postPublishedAt: meta.postPublishedAt || null,
      deadline: meta.deadline || null,
    });

    const mappedStatus: JobTrackStatus =
      j.status === 'WISHLIST'
        ? 'SAVED_OPPORTUNITY'
        : ((['APPLIED', 'INTERVIEW', 'OFFER', 'REJECTED', 'EXPIRED'].includes(j.status)
            ? j.status
            : 'SAVED_OPPORTUNITY') as JobTrackStatus);

    return {
      id: j.id,
      company: j.company,
      role: j.role,
      status: mappedStatus,
      rawBackendStatus: j.status,
      url: j.jobUrl || j.sourceUrl || '',
      canonicalUrl: meta.canonicalUrl || normalizeCanonicalUrl(j.jobUrl || j.sourceUrl || ''),
      location: j.location || null,
      jobType: meta.jobType || j.employmentType || null,
      source: meta.source || j.source || extractDomain(j.jobUrl || j.sourceUrl || ''),
      postedAt: meta.postedAt || null,
      postPublishedAt: meta.postPublishedAt || null,
      deadline: meta.deadline || null,
      postingAge,
      opportunityKind: meta.opportunityKind || null,
      notes: meta.notes || j.notes || '',
      reminder,
      createdAt: j.createdAt || meta.savedAt || new Date().toISOString(),
    };
  });

  const localJobs = Object.values(localJobsMap).map((lj) => ({
    ...lj,
    reminder: localReminders[lj.id] || lj.reminder || null,
  }));
  return [...localJobs, ...remoteJobs];
}

export async function getLinkRetryQueueCount(): Promise<number> {
  const res = await chrome.storage.local.get(LINK_RETRY_QUEUE_KEY);
  const queue = (res[LINK_RETRY_QUEUE_KEY] || []) as QueuedLinkOperation[];
  return queue.length;
}

export async function enqueueLinkOperation(op: {
  kind: 'SAVE_LINK' | 'SAVE_JOB';
  payload: Record<string, any>;
  localMeta?: Record<string, any>;
}): Promise<void> {
  const res = await chrome.storage.local.get(LINK_RETRY_QUEUE_KEY);
  const queue: QueuedLinkOperation[] = res[LINK_RETRY_QUEUE_KEY] || [];
  queue.push({
    id: `lq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    kind: op.kind,
    payload: op.payload,
    localMeta: op.localMeta,
    queuedAt: new Date().toISOString(),
    retryCount: 0,
  });
  await chrome.storage.local.set({ [LINK_RETRY_QUEUE_KEY]: queue });
}

export async function processLinkRetryQueue(): Promise<{ synced: number; remaining: number }> {
  const res = await chrome.storage.local.get(LINK_RETRY_QUEUE_KEY);
  const queue: QueuedLinkOperation[] = res[LINK_RETRY_QUEUE_KEY] || [];
  if (queue.length === 0) return { synced: 0, remaining: 0 };

  const remaining: QueuedLinkOperation[] = [];
  let synced = 0;

  for (const item of queue) {
    try {
      if (item.kind === 'SAVE_LINK') {
        const result = await createResource(item.payload as any);
        if (result.success && result.data?.id) {
          synced++;
          if (item.localMeta) {
            const metaMap = await readMap<SavedLinkMeta>(SAVED_LINKS_META_KEY);
            metaMap[result.data.id] = {
              resourceId: result.data.id,
              originalUrl: item.localMeta.originalUrl || item.payload.url,
              canonicalUrl: item.localMeta.canonicalUrl || item.payload.url,
              domain: item.localMeta.domain || extractDomain(item.payload.url),
              category: item.localMeta.category || 'BOOKMARK',
              subcategory: item.localMeta.subcategory || '',
              confidence: item.localMeta.confidence ?? 0.8,
              extractedMetadata: {
                github: item.localMeta.github,
                notes: item.localMeta.notes || '',
              },
              savedAt: new Date().toISOString(),
            };
            await writeMap(SAVED_LINKS_META_KEY, metaMap);
          }
          continue;
        }
        if (result.status === 401 && !/revoked or expired/i.test(result.error || '')) {
          // Migrate legacy 401 items into local library instead of endlessly re-queueing
          const localId = `local_lnk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
          const localMap = await readMap<MergedSavedLinkItem>(LOCAL_SAVED_LINKS_KEY);
          localMap[localId] = {
            id: localId,
            title: item.payload.title || 'Saved Link',
            url: item.payload.url || '',
            canonicalUrl: item.localMeta?.canonicalUrl || item.payload.url || '',
            domain: item.localMeta?.domain || extractDomain(item.payload.url || ''),
            category: item.localMeta?.category || 'BOOKMARK',
            subcategory: item.localMeta?.subcategory || '',
            description: item.payload.description || '',
            tags: item.payload.tags || [],
            notes: item.localMeta?.notes || '',
            confidence: item.localMeta?.confidence ?? 0.8,
            status: 'LOCAL_ONLY',
            savedAt: item.queuedAt || new Date().toISOString(),
          };
          await writeMap(LOCAL_SAVED_LINKS_KEY, localMap);
          synced++;
          continue;
        }
        item.lastError = result.error;
      } else if (item.kind === 'SAVE_JOB') {
        const result = await createJob(item.payload as any);
        if (result.success && result.data?.id) {
          synced++;
          if (item.localMeta) {
            const jobMetaMap = await readMap<Record<string, any>>(JOB_LINK_META_KEY);
            jobMetaMap[result.data.id] = {
              jobId: result.data.id,
              ...item.localMeta,
              savedAt: new Date().toISOString(),
            };
            await writeMap(JOB_LINK_META_KEY, jobMetaMap);
          }
          continue;
        }
        if (result.status === 401 && !/revoked or expired/i.test(result.error || '')) {
          // Migrate legacy 401 items into local library instead of endlessly re-queueing
          const localId = `local_lnk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
          const localMap = await readMap<MergedSavedLinkItem>(LOCAL_SAVED_LINKS_KEY);
          localMap[localId] = {
            id: localId,
            title: item.payload.title || 'Saved Link',
            url: item.payload.url || '',
            canonicalUrl: item.localMeta?.canonicalUrl || item.payload.url || '',
            domain: item.localMeta?.domain || extractDomain(item.payload.url || ''),
            category: item.localMeta?.category || 'BOOKMARK',
            subcategory: item.localMeta?.subcategory || '',
            description: item.payload.description || '',
            tags: item.payload.tags || [],
            notes: item.localMeta?.notes || '',
            confidence: item.localMeta?.confidence ?? 0.8,
            status: 'LOCAL_ONLY',
            savedAt: item.queuedAt || new Date().toISOString(),
          };
          await writeMap(LOCAL_SAVED_LINKS_KEY, localMap);
          synced++;
          continue;
        }
        item.lastError = result.error;
      }
      item.retryCount++;
      if (item.retryCount < 6) remaining.push(item);
    } catch {
      item.retryCount++;
      if (item.retryCount < 6) remaining.push(item);
    }
  }

  await chrome.storage.local.set({ [LINK_RETRY_QUEUE_KEY]: remaining });
  return { synced, remaining: remaining.length };
}
