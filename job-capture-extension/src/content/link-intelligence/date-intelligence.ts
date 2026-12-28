import type { PostingAgeInfo } from '../../types/link.js';

export function getBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/**
 * Parse ISO timestamps or relative strings ("2h", "3 days ago", "1w", "yesterday", "today")
 * into exact Date + optional HH:mm time string without fabricating unknown dates.
 */
export function parseFlexibleDate(
  raw: string | null | undefined,
  now: Date = new Date()
): { date: Date; timeStr: string | null } | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1. Direct ISO / RFC date parse (if contains year/date separators)
  if (/\d{4}-\d{2}-\d{2}|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/i.test(trimmed)) {
    const d = new Date(trimmed);
    if (!Number.isNaN(d.getTime())) {
      const hasExplicitTime = /\d{1,2}:\d{2}/.test(trimmed);
      const timeStr = hasExplicitTime
        ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
        : null;
      return { date: d, timeStr };
    }
  }

  const lower = trimmed.toLowerCase();

  if (/\btoday\b|\bjust now\b/i.test(lower)) {
    return { date: new Date(now.getTime()), timeStr: null };
  }
  if (/\byesterday\b/i.test(lower)) {
    return { date: new Date(now.getTime() - 24 * 60 * 60 * 1000), timeStr: null };
  }

  // Relative phrases: "3d", "2 days ago", "5h", "1 week ago", "2 months ago"
  const relMatch = lower.match(
    /\b(\d+)\s*(m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days|w|wk|wks|week|weeks|mo|month|months)\b/
  );
  if (relMatch) {
    const n = parseInt(relMatch[1], 10);
    const unit = relMatch[2];
    let msOffset = 0;
    let timeStr: string | null = null;
    if (unit.startsWith('m') && !unit.startsWith('mo')) {
      msOffset = n * 60 * 1000;
      const d = new Date(now.getTime() - msOffset);
      timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    } else if (unit.startsWith('h')) {
      msOffset = n * 60 * 60 * 1000;
      const d = new Date(now.getTime() - msOffset);
      timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    } else if (unit.startsWith('d')) {
      msOffset = n * 24 * 60 * 60 * 1000;
    } else if (unit.startsWith('w')) {
      msOffset = n * 7 * 24 * 60 * 60 * 1000;
    } else if (unit.startsWith('mo')) {
      msOffset = n * 30 * 24 * 60 * 60 * 1000;
    }
    return { date: new Date(now.getTime() - msOffset), timeStr };
  }

  return null;
}

export function computePostingAge(params: {
  postedAt: string | null;
  postPublishedAt: string | null;
  deadline: string | null;
  now?: Date;
  timezone?: string;
}): PostingAgeInfo {
  const now = params.now || new Date();
  const timezone = params.timezone || getBrowserTimezone();
  const parsedDeadline = parseFlexibleDate(params.deadline, now);
  const isExpired = Boolean(parsedDeadline && parsedDeadline.date.getTime() < now.getTime());

  const primaryDateStr = params.postedAt || params.postPublishedAt;
  const parsedPosted = parseFlexibleDate(primaryDateStr, now);

  if (!parsedPosted) {
    return {
      label: isExpired ? 'Deadline passed' : 'Posting date unknown',
      daysOld: null,
      isOld: false,
      isExpired,
      warning: isExpired ? 'Application deadline appears to have passed.' : null,
      timezone,
    };
  }

  const diffMs = Math.max(0, now.getTime() - parsedPosted.date.getTime());
  const daysOld = Math.floor(diffMs / (24 * 60 * 60 * 1000));

  let label: string;
  if (daysOld === 0) label = 'Posted today';
  else if (daysOld === 1) label = 'Posted yesterday';
  else if (daysOld < 7) label = `Posted ${daysOld} days ago`;
  else if (daysOld < 14) label = 'Posted 1 week ago';
  else if (daysOld < 30) label = `Posted ${Math.floor(daysOld / 7)} weeks ago`;
  else label = `Older opportunity (${daysOld}d ago)`;

  const isOld = daysOld >= 21;
  let warning: string | null = null;
  if (isExpired) {
    warning = 'Application deadline has passed.';
  } else if (daysOld >= 30) {
    warning = `This posting is ${daysOld} days old — verify it is still accepting applications.`;
  } else if (isOld) {
    warning = `Opportunity is ${Math.floor(daysOld / 7)} weeks old — apply soon if still open.`;
  }

  return { label, daysOld, isOld, isExpired, warning, timezone };
}

export function computeReminderDate(
  preset: 'today' | 'tomorrow' | '3days' | '7days' | 'deadline' | 'custom',
  options?: { deadline?: string | null; customIso?: string | null; now?: Date }
): Date | null {
  const now = options?.now ? new Date(options.now) : new Date();

  if (preset === 'custom') {
    if (!options?.customIso) return null;
    const d = new Date(options.customIso);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  if (preset === 'deadline' && options?.deadline) {
    const parsed = parseFlexibleDate(options.deadline, now);
    if (!parsed) return null;
    // Default 24h before deadline at 09:00 local, or 2 hours before if already within 24h
    const candidate = new Date(parsed.date.getTime() - 24 * 60 * 60 * 1000);
    if (candidate.getTime() <= now.getTime()) {
      return new Date(Math.min(parsed.date.getTime(), now.getTime() + 2 * 60 * 60 * 1000));
    }
    return candidate;
  }

  const target = new Date(now);
  if (preset === 'today') {
    // 3 hours from now or 18:00 today if earlier
    const evening = new Date(now);
    evening.setHours(18, 0, 0, 0);
    return evening.getTime() > now.getTime() + 30 * 60 * 1000
      ? evening
      : new Date(now.getTime() + 2 * 60 * 60 * 1000);
  }
  if (preset === 'tomorrow') target.setDate(target.getDate() + 1);
  else if (preset === '3days') target.setDate(target.getDate() + 3);
  else if (preset === '7days') target.setDate(target.getDate() + 7);

  target.setHours(10, 0, 0, 0);
  return target;
}
