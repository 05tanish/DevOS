const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'fbclid',
  'gclid',
  'dclid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'igshid',
  'si',
  'trk',
  'trkinfo',
  'trackingid',
  'refid',
  'lipi',
  'licu',
  'eBP',
]);

export function sanitizeUntrustedText(raw: string | null | undefined, maxLen = 4000): string {
  if (!raw) return '';
  return raw
    .replace(/[\u200B-\u200D\uFEFF\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function extractDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

/**
 * Normalize a webpage URL to a canonical deduplication key without tracking noise.
 */
export function normalizeCanonicalUrl(rawUrl: string, htmlCanonical?: string | null): string {
  const candidate = (htmlCanonical || rawUrl || '').trim();
  let parsed: URL;
  try {
    parsed = new URL(candidate, rawUrl || undefined);
  } catch {
    try {
      parsed = new URL(rawUrl);
    } catch {
      return rawUrl.trim();
    }
  }

  // Only accept http(s) URLs; never allow javascript:/data:
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return '';
  }

  const host = parsed.hostname.toLowerCase();

  // LinkedIn job canonicalization (/jobs/view/123456 or ?currentJobId=123456)
  if (host.includes('linkedin.com')) {
    const viewMatch = parsed.pathname.match(/\/jobs\/view\/(\d+)/);
    if (viewMatch) {
      return `https://www.linkedin.com/jobs/view/${viewMatch[1]}`;
    }
    const curJobId = parsed.searchParams.get('currentJobId');
    if (curJobId && /^\d+$/.test(curJobId)) {
      return `https://www.linkedin.com/jobs/view/${curJobId}`;
    }
  }

  // Remove tracking query params while preserving meaningful query params
  const kept = new URLSearchParams();
  for (const [k, v] of parsed.searchParams.entries()) {
    const lower = k.toLowerCase();
    if (TRACKING_PARAMS.has(lower) || lower.startsWith('utm_')) continue;
    kept.append(k, v);
  }

  parsed.hash = '';
  const cleanSearch = kept.toString();
  const cleanPath =
    parsed.pathname.length > 1 ? parsed.pathname.replace(/\/+$/, '') : parsed.pathname;

  return `${parsed.protocol}//${host}${parsed.port ? `:${parsed.port}` : ''}${cleanPath}${
    cleanSearch ? `?${cleanSearch}` : ''
  }`;
}
