export interface LocalDateTimeParts {
  dateKey: string; // YYYY-MM-DD in user's timezone
  minutesOfDay: number; // 0..1439
  hour: number;
  minute: number;
  timeZone: string;
}

export function isValidTimeZone(tz?: string | null): boolean {
  if (!tz) return false;
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function getUserLocalDateTimeParts(
  date: Date = new Date(),
  timeZone?: string | null
): LocalDateTimeParts {
  const safeTz = isValidTimeZone(timeZone) ? timeZone! : 'UTC';
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }

  const hour = Number(map.hour === '24' ? '0' : map.hour || '0');
  const minute = Number(map.minute || '0');
  const dateKey = `${map.year}-${map.month}-${map.day}`;

  return {
    dateKey,
    minutesOfDay: hour * 60 + minute,
    hour,
    minute,
    timeZone: safeTz,
  };
}

function parseHHMM(value?: string | null): number | null {
  if (!value || !/^\d{2}:\d{2}$/.test(value)) return null;
  const [h, m] = value.split(':').map(Number);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function isWithinQuietHours(
  date: Date,
  timeZone?: string | null,
  quietStart?: string | null,
  quietEnd?: string | null
): boolean {
  const startMin = parseHHMM(quietStart);
  const endMin = parseHHMM(quietEnd);
  if (startMin === null || endMin === null || startMin === endMin) {
    return false;
  }

  const { minutesOfDay } = getUserLocalDateTimeParts(date, timeZone);

  // Overnight window (e.g., 22:30 -> 07:30)
  if (startMin > endMin) {
    return minutesOfDay >= startMin || minutesOfDay < endMin;
  }

  // Same-day window (e.g., 13:00 -> 14:30)
  return minutesOfDay >= startMin && minutesOfDay < endMin;
}

const GENERIC_PUSH_TITLES: Record<string, { title: string; body: string; url: string }> = {
  DSA_REVISION: {
    title: 'DevOS — DSA Revision Due',
    body: 'You have spaced-repetition DSA problems ready for review.',
    url: '/dsa',
  },
  TASK_DUE: {
    title: 'DevOS — Tasks Due',
    body: 'You have scheduled tasks awaiting attention in your planner.',
    url: '/planner',
  },
  JOB_FOLLOWUP: {
    title: 'DevOS — Job Follow-up',
    body: 'Check your job pipeline for pending follow-ups.',
    url: '/jobs',
  },
  INTERVIEW_DATE: {
    title: 'DevOS — Upcoming Interview',
    body: 'You have an upcoming interview scheduled. Open DevOS for details.',
    url: '/college-placement',
  },
  CUSTOM_REMINDER: {
    title: 'DevOS — Reminder',
    body: 'You have a scheduled reminder waiting in DevOS.',
    url: '/',
  },
  PROJECT_DEADLINE: {
    title: 'DevOS — Project Milestone',
    body: 'An active project has an approaching deadline.',
    url: '/projects',
  },
  READING_GOAL: {
    title: 'DevOS — Reading Goal',
    body: 'Continue your reading progress in DevOS Library.',
    url: '/books',
  },
  JOB_UPDATE: {
    title: 'DevOS — Application Update',
    body: 'Open DevOS to view your job application updates.',
    url: '/jobs',
  },
  DAILY_SUMMARY: {
    title: 'DevOS — Daily Summary',
    body: 'Your daily productivity summary is ready.',
    url: '/',
  },
  WEEKLY_REVIEW: {
    title: 'DevOS — Weekly Review',
    body: 'Your weekly review is ready in DevOS.',
    url: '/',
  },
  SYSTEM: {
    title: 'DevOS Notification',
    body: 'You have a new notification in DevOS.',
    url: '/',
  },
};

/**
 * Minimize Web Push payload so sensitive job descriptions, notes, or private
 * data are NEVER sent over third-party push relays.
 */
export function buildGenericPushPayload(source: string, actionUrl?: string | null) {
  const base = GENERIC_PUSH_TITLES[source] || GENERIC_PUSH_TITLES.SYSTEM;
  return {
    title: base.title,
    body: base.body,
    url: actionUrl && actionUrl.startsWith('/') ? actionUrl : base.url,
    tag: `devos-${source.toLowerCase()}`,
  };
}
