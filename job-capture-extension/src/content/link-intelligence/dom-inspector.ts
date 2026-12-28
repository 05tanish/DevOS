import type { PageInspectionInput } from '../../types/link.js';
import { sanitizeUntrustedText } from './url-normalizer.js';

function getMeta(doc: Document, name: string): string | null {
  const el = doc.querySelector(
    `meta[name="${name}"], meta[property="${name}"]`
  ) as HTMLMetaElement | null;
  return el?.content?.trim() || null;
}

function collectAllJsonLd(doc: Document): Array<Record<string, any>> {
  const out: Array<Record<string, any>> = [];
  doc.querySelectorAll('script[type="application/ld+json"]').forEach((script) => {
    try {
      const parsed = JSON.parse(script.textContent || '');
      if (Array.isArray(parsed)) {
        parsed.forEach((item) => item && typeof item === 'object' && out.push(item));
      } else if (parsed && Array.isArray(parsed['@graph'])) {
        parsed['@graph'].forEach((item: any) => item && typeof item === 'object' && out.push(item));
      } else if (parsed && typeof parsed === 'object') {
        out.push(parsed);
      }
    } catch {
      // ignore invalid JSON-LD
    }
  });
  return out.slice(0, 10);
}

export function inspectDocument(doc: Document, urlStr: string): PageInspectionInput {
  let host = '';
  try {
    host = new URL(urlStr).hostname.toLowerCase();
  } catch {
    host = '';
  }

  const canonicalLink =
    (doc.querySelector('link[rel="canonical"]') as HTMLLinkElement | null)?.href || null;
  const h1 = doc.querySelector('h1')?.textContent?.trim() || null;
  const bodySnippet = sanitizeUntrustedText(doc.body?.innerText || doc.body?.textContent || '', 2500);

  const input: PageInspectionInput = {
    url: urlStr,
    canonicalLink,
    title: doc.title || null,
    h1,
    ogTitle: getMeta(doc, 'og:title') || getMeta(doc, 'twitter:title'),
    ogDescription: getMeta(doc, 'og:description') || getMeta(doc, 'twitter:description'),
    ogType: getMeta(doc, 'og:type'),
    ogSiteName: getMeta(doc, 'og:site_name'),
    ogUrl: getMeta(doc, 'og:url'),
    metaDescription: getMeta(doc, 'description'),
    author: getMeta(doc, 'author') || getMeta(doc, 'article:author'),
    publishedTime: getMeta(doc, 'article:published_time') || getMeta(doc, 'datePublished'),
    modifiedTime: getMeta(doc, 'article:modified_time'),
    jsonLdList: collectAllJsonLd(doc),
    visibleTextSnippet: bodySnippet,
  };

  if (host.includes('github.com')) {
    const stars =
      doc.querySelector('#repo-stars-counter-star')?.textContent?.trim() ||
      doc.querySelector('a[href$="/stargazers"] strong')?.textContent?.trim() ||
      null;
    const language =
      doc.querySelector('[data-ga-click*="language"] span.color-fg-default')?.textContent?.trim() ||
      doc.querySelector('.BorderGrid-cell a[href*="/search?l="] span.color-fg-default')?.textContent?.trim() ||
      null;
    const about =
      doc.querySelector('.BorderGrid-cell p.f4')?.textContent?.trim() ||
      getMeta(doc, 'description');
    const issueOrPrTitle =
      doc.querySelector('.js-issue-title, bdi.js-issue-title, h1[data-testid="issue-title"]')?.textContent?.trim() ||
      null;

    input.githubDom = { stars, language, about, issueOrPrTitle };
  }

  if (host.includes('linkedin.com')) {
    const isDirectJob =
      urlStr.includes('/jobs/view/') ||
      urlStr.includes('currentJobId=') ||
      Boolean(doc.querySelector('.job-details-jobs-unified-top-card__job-title, .jobs-unified-top-card__job-title'));

    const postContainer =
      doc.querySelector('.feed-shared-update-v2, [data-urn*="activity"], .occludable-update') ||
      null;

    if (!isDirectJob && (postContainer || urlStr.includes('/posts/') || urlStr.includes('/feed/update/'))) {
      const root = postContainer || doc;
      const postText = sanitizeUntrustedText(
        root.querySelector('.feed-shared-update-v2__description, .update-components-text')?.textContent ||
          bodySnippet,
        4500
      );
      const authorName =
        root.querySelector('.update-components-actor__title span[aria-hidden="true"], .update-components-actor__name')?.textContent?.trim() ||
        null;
      const authorHeadline =
        root.querySelector('.update-components-actor__description')?.textContent?.trim() || null;
      const relativeTime =
        root.querySelector('.update-components-actor__sub-description span[aria-hidden="true"], time')?.textContent?.trim() ||
        null;
      const datetimeAttr =
        root.querySelector('time')?.getAttribute('datetime') || null;
      const externalLinks = Array.from(root.querySelectorAll('a[href^="http"]'))
        .map((a) => (a as HTMLAnchorElement).href)
        .filter(Boolean)
        .slice(0, 10);

      input.socialDom = {
        platform: 'linkedin',
        isFeedPost: true,
        postText,
        authorName,
        authorHeadline,
        relativeTime,
        datetimeAttr,
        externalLinks,
      };
    } else if (isDirectJob) {
      const title =
        doc.querySelector('.job-details-jobs-unified-top-card__job-title, .top-card-layout__title, h1')?.textContent?.trim() ||
        null;
      const company =
        doc.querySelector('.job-details-jobs-unified-top-card__company-name, .topcard__org-name-link')?.textContent?.trim() ||
        null;
      const location =
        doc.querySelector('.job-details-jobs-unified-top-card__bullet, .topcard__flavor--bullet')?.textContent?.trim() ||
        null;
      const description = sanitizeUntrustedText(
        doc.querySelector('.jobs-description-content, .show-more-less-html__markup')?.textContent || '',
        4000
      );
      const postedText =
        doc.querySelector('.posted-time-ago__text, .job-details-jobs-unified-top-card__primary-description-container')?.textContent?.trim() ||
        null;

      input.jobDom = {
        title,
        company,
        location,
        description,
        postedText,
        hasApplyButton: Boolean(doc.querySelector('.jobs-apply-button, button[aria-label*="Apply"]')),
      };
    }
  } else if (host === 'x.com' || host === 'twitter.com') {
    const postText = sanitizeUntrustedText(
      doc.querySelector('[data-testid="tweetText"]')?.textContent || bodySnippet,
      4000
    );
    const datetimeAttr = doc.querySelector('article time')?.getAttribute('datetime') || null;
    const authorName =
      doc.querySelector('[data-testid="User-Name"]')?.textContent?.trim() || null;
    const externalLinks = Array.from(doc.querySelectorAll('article a[href^="http"]'))
      .map((a) => (a as HTMLAnchorElement).href)
      .slice(0, 8);

    input.socialDom = {
      platform: 'x',
      isFeedPost: /\/status\/\d+/.test(urlStr),
      postText,
      authorName,
      datetimeAttr,
      externalLinks,
    };
  } else {
    // Generic ATS / career page signals
    const hasApplyButton = Boolean(
      doc.querySelector(
        '#application_form, form.application-form, [data-automation-id="applyFlowPage"], button[type="submit"], a[href*="apply"], button[aria-label*="Apply"]'
      )
    );
    const companyMeta =
      doc.querySelector('.company-name, [class*="companyName"], [data-qa="company-name"]')?.textContent?.trim() ||
      input.ogSiteName ||
      null;
    input.jobDom = {
      title: h1 || input.ogTitle,
      company: companyMeta,
      hasApplyButton,
      description: bodySnippet,
    };
  }

  return input;
}
