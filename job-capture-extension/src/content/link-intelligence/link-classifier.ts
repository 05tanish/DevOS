import type {
  ClassifiedLinkResult,
  ConfidenceBand,
  DevosResourceType,
  GitHubMeta,
  JobOpportunityMeta,
  LinkCategory,
  OpportunityKind,
  PageInspectionInput,
} from '../../types/link.js';
import { computePostingAge, parseFlexibleDate } from './date-intelligence.js';
import { extractDomain, normalizeCanonicalUrl, sanitizeUntrustedText } from './url-normalizer.js';

const KNOWN_SKILLS = [
  'TypeScript', 'JavaScript', 'React', 'Next.js', 'Node.js', 'Python', 'Go', 'Rust',
  'Java', 'C++', 'PostgreSQL', 'MongoDB', 'Redis', 'Docker', 'Kubernetes', 'AWS',
  'GCP', 'GraphQL', 'PyTorch', 'TensorFlow', 'LLM', 'Machine Learning', 'FastAPI', 'Django',
];

function extractMatchingSkills(text: string): string[] {
  const found: string[] = [];
  for (const skill of KNOWN_SKILLS) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(text)) {
      found.push(skill);
    }
  }
  return found.slice(0, 12);
}

function detectWorkMode(text: string): 'Remote' | 'Hybrid' | 'On-site' | null {
  if (/\bremote\b|\bwork from home\b|\bwfh\b/i.test(text)) return 'Remote';
  if (/\bhybrid\b/i.test(text)) return 'Hybrid';
  if (/\bon-?site\b|\bin-?office\b/i.test(text)) return 'On-site';
  return null;
}

function detectJobType(text: string): 'Internship' | 'Full-time' | 'Part-time' | 'Contract' | null {
  if (/\bintern(ship|s)?\b/i.test(text)) return 'Internship';
  if (/\bfull[\s-]?time\b/i.test(text)) return 'Full-time';
  if (/\bpart[\s-]?time\b/i.test(text)) return 'Part-time';
  if (/\bcontract\b|\bfreelance\b/i.test(text)) return 'Contract';
  return null;
}

function extractFirstExternalApplyUrl(links: string[] | undefined, postText: string): string | null {
  for (const l of links || []) {
    try {
      const host = new URL(l).hostname.toLowerCase();
      if (!host.includes('linkedin.com') && !host.includes('twitter.com') && !host.includes('x.com')) {
        return l;
      }
    } catch {
      // ignore invalid
    }
  }
  const urlMatch = postText.match(/https?:\/\/[^\s)>"']+/i);
  if (urlMatch) {
    const candidate = urlMatch[0];
    if (!candidate.includes('linkedin.com/in/') && !candidate.includes('linkedin.com/feed')) {
      return candidate;
    }
  }
  return null;
}

function extractSocialJobFields(
  postText: string,
  authorName: string | null,
  platform: string,
  originalUrl: string,
  postedAt: string | null,
  postedTime: string | null,
  postPublishedAt: string | null,
  externalLinks?: string[]
): JobOpportunityMeta {
  // Never fabricate title/company if not clearly signaled
  let company: string | null = null;
  const companyPatterns = [
    /(?:we(?:'re| are)\s+hiring\s+at|join\s+us\s+at|openings?\s+at|hiring\s+for)\s+([A-Z][A-Za-z0-9&.\- ]{1,40})/,
    /at\s+([A-Z][A-Za-z0-9&.\-]{2,30})(?:\s+for|\s*[!.,\n])/,
  ];
  for (const rx of companyPatterns) {
    const m = postText.match(rx);
    if (m?.[1]) {
      const cand = m[1].trim();
      if (!/^(the|a|an|our|my|this|remote|hybrid|full|intern)$/i.test(cand)) {
        company = cand;
        break;
      }
    }
  }

  let title: string | null = null;
  const rolePatterns = [
    /(?:hiring|looking\s+for|seeking|referring\s+for)\s+(?:an?\s+)?([A-Z0-9][A-Za-z0-9\/+\- ]{2,45}?(?:Interns?|Engineers?|Developers?|Designers?|Scientists?|Analysts?|Managers?))/i,
    /role\s*[:\-]\s*([^\n.;]{3,60})/i,
    /position\s*[:\-]\s*([^\n.;]{3,60})/i,
  ];
  for (const rx of rolePatterns) {
    const m = postText.match(rx);
    if (m?.[1]) {
      title = m[1].trim();
      break;
    }
  }

  let location: string | null = null;
  const locMatch = postText.match(/location\s*[:\-]\s*([^\n.;]{2,50})/i);
  if (locMatch?.[1]) location = locMatch[1].trim();

  let deadline: string | null = null;
  const dlMatch = postText.match(/(?:deadline|apply\s+by|last\s+date)\s*[:\-]?\s*([A-Za-z0-9,/\- ]{4,30})/i);
  if (dlMatch?.[1]) deadline = dlMatch[1].trim();

  const expMatch = postText.match(/(\d+\s*(?:\+|-|to)?\s*\d*\s*years?\s*(?:of\s+experience)?)/i);
  const appUrl = extractFirstExternalApplyUrl(externalLinks, postText) || originalUrl;

  let instructions: string | null = null;
  if (/\bdm\s+me\b|\bmessage\s+me\b|\bcomment\s+"?interested"?\b/i.test(postText)) {
    instructions = 'Check author post instructions (DM / comment / apply link).';
  } else if (/email|resume\s+to/i.test(postText)) {
    const emailMatch = postText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    instructions = emailMatch ? `Send resume to ${emailMatch[0]}` : 'See post instructions for application details.';
  }

  return {
    title,
    company,
    location,
    workMode: detectWorkMode(postText),
    jobType: detectJobType(postText),
    experience: expMatch?.[1] || null,
    skills: extractMatchingSkills(postText),
    applicationUrl: appUrl,
    deadline,
    postedAt,
    postedTime,
    postPublishedAt,
    source: platform,
    authorName,
    instructions,
  };
}

function classifyGitHub(input: PageInspectionInput, canonicalUrl: string): {
  github: GitHubMeta;
  subcategory: GitHubMeta['subType'];
  confidence: number;
} {
  const u = new URL(canonicalUrl);
  const parts = u.pathname.split('/').filter(Boolean);
  const owner = parts[0] || 'github';
  const repoName = parts[1] || null;

  let subType: GitHubMeta['subType'] = 'Repository';
  if (parts[0] === 'orgs' || parts.includes('projects')) {
    subType = 'Project';
  } else if (parts.length === 1 && owner !== 'explore' && owner !== 'topics') {
    subType = 'Profile';
  } else if (parts[2] === 'issues' && parts[3]) {
    subType = 'Issue';
  } else if (parts[2] === 'pull' && parts[3]) {
    subType = 'Pull Request';
  } else if (parts[2] === 'discussions' && parts[3]) {
    subType = 'Discussion';
  }

  return {
    subcategory: subType,
    confidence: 0.97,
    github: {
      subType,
      owner,
      repoName: subType === 'Profile' ? null : repoName,
      primaryLanguage: input.githubDom?.language || null,
      stars: input.githubDom?.stars || null,
      issueOrPrTitle: input.githubDom?.issueOrPrTitle || null,
    },
  };
}

function toConfidenceBand(confidence: number): ConfidenceBand {
  if (confidence >= 0.8) return 'high';
  if (confidence >= 0.55) return 'medium';
  return 'low';
}

function mapCategoryToResourceType(category: LinkCategory, url: string): DevosResourceType {
  if (url.toLowerCase().endsWith('.pdf')) return 'PDF';
  switch (category) {
    case 'VIDEO':
      return 'YOUTUBE';
    case 'COURSE':
      return 'COURSE';
    case 'DOCUMENTATION':
      return 'DOCUMENTATION';
    case 'RESEARCH_PAPER':
      return 'PDF';
    case 'ARTICLE':
    case 'CAREER_ADVICE':
      return 'BLOG';
    default:
      return 'WEBSITE';
  }
}

export function classifyPageLink(input: PageInspectionInput, now: Date = new Date()): ClassifiedLinkResult {
  const originalUrl = input.url.trim();
  const canonicalUrl = normalizeCanonicalUrl(originalUrl, input.canonicalLink || input.ogUrl);
  const domain = extractDomain(canonicalUrl);

  const rawTitle = sanitizeUntrustedText(
    input.ogTitle || input.h1 || input.title || domain || originalUrl,
    300
  );
  const rawDesc = sanitizeUntrustedText(
    input.ogDescription || input.metaDescription || input.githubDom?.about || input.visibleTextSnippet || '',
    1000
  );
  const combinedText = sanitizeUntrustedText(
    `${rawTitle} ${rawDesc} ${input.visibleTextSnippet || ''} ${input.socialDom?.postText || ''} ${input.jobDom?.description || ''}`,
    6000
  );

  const signals: string[] = [];
  let category: LinkCategory = 'BOOKMARK';
  let subcategory = 'Web Link';
  let confidence = 0.45;
  let opportunityKind: OpportunityKind | null = null;
  let github: GitHubMeta | null = null;
  let job: JobOpportunityMeta | null = null;

  // ── 1. GitHub Intelligence ──────────────────────────────────────────
  if (domain === 'github.com' || domain.endsWith('.github.com')) {
    const gh = classifyGitHub(input, canonicalUrl);
    category = 'GITHUB';
    subcategory = gh.subcategory;
    confidence = gh.confidence;
    github = gh.github;
    signals.push(`GitHub ${gh.subcategory}`);
  }

  // ── 2. Structured JSON-LD JobPosting ────────────────────────────────
  const jobPostingLd = (input.jsonLdList || []).find((ld) => {
    const t = ld?.['@type'];
    return t === 'JobPosting' || (Array.isArray(t) && t.includes('JobPosting'));
  });

  if (!github && jobPostingLd) {
    category = 'JOB_OPPORTUNITY';
    subcategory = 'Direct Job Listing';
    opportunityKind = 'direct_listing';
    confidence = 0.96;
    signals.push('Structured JobPosting schema');

    const datePostedParsed = parseFlexibleDate(jobPostingLd.datePosted, now);
    const orgName =
      typeof jobPostingLd.hiringOrganization === 'string'
        ? jobPostingLd.hiringOrganization
        : jobPostingLd.hiringOrganization?.name || null;
    const loc =
      typeof jobPostingLd.jobLocation === 'string'
        ? jobPostingLd.jobLocation
        : jobPostingLd.jobLocation?.address?.addressLocality ||
          (Array.isArray(jobPostingLd.jobLocation)
            ? jobPostingLd.jobLocation[0]?.address?.addressLocality
            : null) ||
          null;
    const descText = sanitizeUntrustedText(
      typeof jobPostingLd.description === 'string' ? jobPostingLd.description : rawDesc,
      3000
    );

    job = {
      title: sanitizeUntrustedText(jobPostingLd.title, 200) || null,
      company: sanitizeUntrustedText(orgName, 160) || null,
      location: sanitizeUntrustedText(loc, 140) || null,
      workMode: detectWorkMode(`${loc || ''} ${descText}`),
      jobType: detectJobType(
        `${Array.isArray(jobPostingLd.employmentType) ? jobPostingLd.employmentType[0] : jobPostingLd.employmentType || ''} ${jobPostingLd.title || ''} ${descText}`
      ),
      experience: null,
      skills: extractMatchingSkills(descText),
      applicationUrl: canonicalUrl,
      deadline: jobPostingLd.validThrough ? String(jobPostingLd.validThrough) : null,
      postedAt: jobPostingLd.datePosted ? String(jobPostingLd.datePosted) : null,
      postedTime: datePostedParsed?.timeStr || null,
      postPublishedAt: null,
      source: input.ogSiteName || domain,
      authorName: null,
      instructions: null,
    };
  }

  // ── 3. Direct Job Listing URLs & ATS Portals (when no JSON-LD) ──────
  const atsHosts = [
    'greenhouse.io',
    'lever.co',
    'myworkdayjobs.com',
    'ashbyhq.com',
    'smartrecruiters.com',
    'icims.com',
    'workable.com',
    'breezy.hr',
    'rippling.com',
    'indeed.com',
    'naukri.com',
  ];
  const isLinkedInDirectJob =
    domain.includes('linkedin.com') &&
    (canonicalUrl.includes('/jobs/view/') ||
      canonicalUrl.includes('/jobs/collections/') ||
      canonicalUrl.includes('currentJobId='));
  const isAtsHost = atsHosts.some((h) => domain.includes(h));
  const isCareerJobPage =
    /(?:^|\.)careers\.|^jobs\./i.test(domain) ||
    /\/(careers|jobs)\/[^/]+/i.test(canonicalUrl);

  if (category === 'BOOKMARK' && (isLinkedInDirectJob || isAtsHost || (isCareerJobPage && input.jobDom?.hasApplyButton))) {
    category = 'JOB_OPPORTUNITY';
    const isDirect = isLinkedInDirectJob || isAtsHost;
    subcategory = isDirect ? 'Direct Job Listing' : 'Company Career Page';
    opportunityKind = isDirect ? 'direct_listing' : 'career_page';
    confidence = isDirect ? 0.93 : 0.84;
    signals.push(isAtsHost ? `ATS domain (${domain})` : 'Direct job listing structure');

    const parsedPost = parseFlexibleDate(input.jobDom?.postedText || input.publishedTime, now);
    const desc = sanitizeUntrustedText(input.jobDom?.description || rawDesc, 3000);
    job = {
      title: sanitizeUntrustedText(input.jobDom?.title || input.h1 || rawTitle, 200) || null,
      company: sanitizeUntrustedText(input.jobDom?.company || input.ogSiteName, 160) || null,
      location: sanitizeUntrustedText(input.jobDom?.location, 140) || null,
      workMode: detectWorkMode(`${input.jobDom?.location || ''} ${desc}`),
      jobType: detectJobType(`${input.jobDom?.employmentType || ''} ${rawTitle} ${desc}`),
      experience: null,
      skills: extractMatchingSkills(desc),
      applicationUrl: canonicalUrl,
      deadline: input.jobDom?.deadlineText || null,
      postedAt: parsedPost ? parsedPost.date.toISOString() : null,
      postedTime: parsedPost?.timeStr || null,
      postPublishedAt: null,
      source: input.ogSiteName || domain,
      authorName: null,
      instructions: null,
    };
  }

  // ── 4. Social Platforms (LinkedIn Posts / X Posts): Listing vs Social Opportunity vs Advice ─
  const isSocialPost =
    input.socialDom?.isFeedPost ||
    (domain.includes('linkedin.com') &&
      (canonicalUrl.includes('/feed/update/') ||
        canonicalUrl.includes('/posts/') ||
        canonicalUrl.includes('ugcPost'))) ||
    ((domain === 'x.com' || domain === 'twitter.com') && /\/status\/\d+/.test(canonicalUrl));

  if (category === 'BOOKMARK' && isSocialPost) {
    const postText = sanitizeUntrustedText(
      input.socialDom?.postText || rawDesc || input.visibleTextSnippet || '',
      5000
    );
    const headline = sanitizeUntrustedText(input.socialDom?.authorHeadline, 200);
    const authorName = sanitizeUntrustedText(input.socialDom?.authorName || input.author, 120) || null;
    const platformLabel = domain.includes('linkedin.com') ? 'LinkedIn Post' : 'X Post';

    const hasHiringIntent =
      /\b(we('?re| are)\s+hiring|is\s+hiring|now\s+hiring|open\s+(?:role|roles|position|positions)|looking\s+for\s+(?:an?\s+)?(?:[a-z0-9/+-]+\s+){0,4}(?:intern|engineer|developer|designer|analyst|scientist|manager|architect)s?|apply\s+(?:here|now|at|via|today)|send\s+(?:your\s+)?(?:resume|cv)|dm\s+(?:me\s+)?(?:your\s+)?(?:resume|cv)|referring\s+for|happy\s+to\s+refer|join\s+(?:our|my)\s+team)\b/i.test(
        postText
      );
    const hasReferralCue =
      /\b(happy\s+to\s+refer|referr?(?:al|ing)\s+for|dm\s+for\s+referral|drop\s+your\s+resume\s+for\s+referral)\b/i.test(
        postText
      );
    const hasInternshipCue =
      /\b(hiring.*intern|intern(ship)?\s+(?:opening|role|opportunity|program)|(?:ai|ml|software|sde|swe|frontend|backend)\s+interns?)\b/i.test(
        postText
      );
    const isRecruiterAuthor = /\b(recruiter|talent\s+acquisition|sourcer|hiring\s+manager|people\s+ops)\b/i.test(
      headline
    );
    const isCareerAdvice =
      !hasHiringIntent &&
      /\b(interview\s+tips|career\s+advice|resume\s+tips|how\s+i\s+(?:got|cracked)|mistakes\s+to\s+avoid|roadmap|preparation\s+guide|unpopular\s+opinion)\b/i.test(
        postText
      );
    const isPersonalAnnouncementOnly =
      !hasHiringIntent &&
      /\b(excited\s+to\s+(?:share|announce)\s+that\s+i\s+(?:joined|started)|thrilled\s+to\s+join|layoffs|job\s+market\s+is)\b/i.test(
        postText
      );

    const parsedRel = parseFlexibleDate(
      input.socialDom?.datetimeAttr || input.socialDom?.relativeTime || input.publishedTime,
      now
    );
    const postPubIso = parsedRel ? parsedRel.date.toISOString() : null;

    if (hasHiringIntent) {
      category = 'JOB_OPPORTUNITY';
      if (hasReferralCue) {
        subcategory = 'Referral Opportunity';
        opportunityKind = 'referral';
      } else if (hasInternshipCue) {
        subcategory = 'Internship Announcement';
        opportunityKind = 'internship_announcement';
      } else if (isRecruiterAuthor) {
        subcategory = 'Recruiter Post';
        opportunityKind = 'recruiter_post';
      } else {
        subcategory = 'Socially Shared Opportunity';
        opportunityKind = 'social_opportunity';
      }
      confidence = 0.87;
      signals.push(`${platformLabel} with hiring cues (${subcategory})`);
      job = extractSocialJobFields(
        postText,
        authorName,
        platformLabel,
        canonicalUrl,
        null, // Social post publish time is tracked separately from formal JobPosting.datePosted
        parsedRel?.timeStr || null,
        postPubIso,
        input.socialDom?.externalLinks
      );
    } else if (isCareerAdvice) {
      category = 'CAREER_ADVICE';
      subcategory = `${platformLabel} Advice`;
      opportunityKind = 'career_advice';
      confidence = 0.82;
      signals.push('Career guidance post without direct opening');
    } else if (isPersonalAnnouncementOnly) {
      category = 'OTHER';
      subcategory = `${platformLabel} Update`;
      opportunityKind = 'not_job';
      confidence = 0.78;
      signals.push('Social update mentioning jobs without active role');
    } else {
      category = 'BOOKMARK';
      subcategory = platformLabel;
      opportunityKind = 'not_job';
      confidence = 0.65;
      signals.push(`General ${platformLabel}`);
    }
  }

  // ── 5. People Profiles & Companies ──────────────────────────────────
  if (category === 'BOOKMARK') {
    if (
      (domain.includes('linkedin.com') && /\/in\/[^/]+/i.test(canonicalUrl)) ||
      domain.includes('leetcode.com/u') ||
      (domain.includes('leetcode.com') && /^\/u\/[^/]+/i.test(new URL(canonicalUrl).pathname))
    ) {
      category = 'PROFILE';
      subcategory = 'Developer / Professional Profile';
      confidence = 0.93;
      signals.push('Profile URL structure');
    } else if (domain.includes('linkedin.com') && /\/company\/[^/]+/i.test(canonicalUrl)) {
      category = 'COMPANY';
      subcategory = 'Company Page';
      confidence = 0.91;
      signals.push('LinkedIn Company Page');
    }
  }

  // ── 6. Research Papers, Docs, Videos, Hackathons, Courses, Tools, Articles ──
  if (category === 'BOOKMARK') {
    if (
      domain.includes('arxiv.org') ||
      domain.includes('openreview.net') ||
      domain.includes('semanticscholar.org') ||
      domain.includes('scholar.google.') ||
      domain.includes('doi.org') ||
      domain.includes('dl.acm.org') ||
      domain.includes('ieeexplore.ieee.org') ||
      (/\.pdf$/i.test(canonicalUrl) && /\b(abstract|theorem|et al|methodology|references|arxiv)\b/i.test(combinedText))
    ) {
      category = 'RESEARCH_PAPER';
      subcategory = 'Academic / Technical Paper';
      confidence = 0.93;
      signals.push(`Research repository / paper cues (${domain})`);
    } else if (
      domain.includes('devpost.com') ||
      domain.includes('devfolio.co') ||
      domain.includes('unstop.com') ||
      domain.includes('mlh.io') ||
      domain.includes('lu.ma') ||
      (/\bhackathon\b/i.test(combinedText) && /\b(register|prizes?|submit|timeline)\b/i.test(combinedText))
    ) {
      category = 'EVENT_HACKATHON';
      subcategory = 'Hackathon / Tech Event';
      confidence = 0.89;
      signals.push('Hackathon / event platform signals');
    } else if (
      domain === 'youtube.com' ||
      domain === 'm.youtube.com' ||
      domain === 'youtu.be' ||
      domain.includes('vimeo.com') ||
      domain.includes('loom.com') ||
      (input.ogType || '').startsWith('video')
    ) {
      category = 'VIDEO';
      subcategory = domain.includes('youtu') ? 'YouTube Video' : 'Video Resource';
      confidence = 0.94;
      signals.push('Video domain / OpenGraph video metadata');
    } else if (
      domain.startsWith('docs.') ||
      domain.includes('developer.') ||
      domain.includes('readthedocs') ||
      domain === 'developer.mozilla.org' ||
      domain === 'react.dev' ||
      domain === 'nodejs.org' ||
      domain === 'typescriptlang.org' ||
      /\/docs(\/|$)|\/reference(\/|$)|\/api-reference/i.test(canonicalUrl)
    ) {
      category = 'DOCUMENTATION';
      subcategory = 'API / Framework Documentation';
      confidence = 0.9;
      signals.push('Documentation URL / structural cues');
    } else if (
      domain.includes('coursera.org') ||
      domain.includes('udemy.com') ||
      domain.includes('edx.org') ||
      domain.includes('udacity.com') ||
      domain.includes('frontendmasters.com') ||
      domain.includes('deeplearning.ai')
    ) {
      category = 'COURSE';
      subcategory = 'Structured Course';
      confidence = 0.91;
      signals.push(`Course platform (${domain})`);
    } else if (
      domain.includes('huggingface.co') ||
      domain.includes('openai.com') ||
      domain.includes('anthropic.com') ||
      domain.includes('perplexity.ai') ||
      domain.includes('replicate.com') ||
      (/\b(ai assistant|llm|prompt|text-to-|generative ai|copilot)\b/i.test(combinedText) &&
        /\b(try|pricing|features|api|model)\b/i.test(combinedText))
    ) {
      category = 'AI_TOOL';
      subcategory = 'AI Product / Platform';
      confidence = domain.includes('huggingface') || domain.includes('openai') || domain.includes('anthropic') ? 0.9 : 0.72;
      signals.push('AI platform & capability cues');
    } else if (
      domain.includes('npmjs.com') ||
      domain.includes('pypi.org') ||
      domain.includes('crates.io') ||
      domain.includes('hub.docker.com') ||
      domain.includes('vercel.com') ||
      domain.includes('supabase.com') ||
      domain.includes('postman.com')
    ) {
      category = 'DEV_TOOL';
      subcategory = 'Package / Developer Tool';
      confidence = 0.88;
      signals.push(`Developer registry / tool (${domain})`);
    } else if (
      domain.includes('roadmap.sh') ||
      domain.includes('neetcode.io') ||
      domain.includes('geeksforgeeks.org') ||
      domain.includes('freecodecamp.org') ||
      domain.includes('baeldung.com') ||
      /\b(cheat\s*sheet|tutorial|study\s*guide|interview\s*prep)\b/i.test(combinedText)
    ) {
      category = 'LEARNING_RESOURCE';
      subcategory = 'Guide / Study Resource';
      confidence = 0.82;
      signals.push('Learning platform / tutorial cues');
    } else if (
      domain.includes('producthunt.com') ||
      (/\b(pricing|sign up|get started|for teams|features)\b/i.test(combinedText) && !domain.includes('blog'))
    ) {
      category = 'PRODUCT';
      subcategory = 'Software Product';
      confidence = domain.includes('producthunt') ? 0.9 : 0.65;
      signals.push('Product landing page cues');
    } else if (
      domain.includes('medium.com') ||
      domain.includes('dev.to') ||
      domain.includes('substack.com') ||
      domain.includes('hashnode.') ||
      domain.includes('engineering.') ||
      domain.startsWith('blog.') ||
      (input.ogType || '').toLowerCase() === 'article' ||
      (input.jsonLdList || []).some((ld) => ['Article', 'BlogPosting', 'NewsArticle', 'TechArticle'].includes(String(ld?.['@type'])))
    ) {
      category = 'ARTICLE';
      subcategory = 'Engineering / Tech Blog';
      confidence = 0.88;
      signals.push('Article OpenGraph / JSON-LD metadata');
    } else if (/\bcareer\b|\bhiring\b|\bjobs?\b/i.test(rawTitle) && !/\bapply\b/i.test(combinedText)) {
      category = 'BOOKMARK';
      subcategory = 'Career / Industry Mention';
      confidence = 0.5;
      signals.push('Ambiguous page — user review recommended');
    } else {
      confidence = 0.45;
      signals.push('Generic webpage metadata');
    }
  }

  const postingAge = computePostingAge({
    postedAt: job?.postedAt || null,
    postPublishedAt: job?.postPublishedAt || input.publishedTime || null,
    deadline: job?.deadline || null,
    now,
  });

  const tags = Array.from(
    new Set(
      [
        category.toLowerCase().replace('_', '-'),
        domain.split('.')[0],
        ...(github?.primaryLanguage ? [github.primaryLanguage.toLowerCase()] : []),
        ...(job?.skills?.slice(0, 4).map((s) => s.toLowerCase()) || []),
      ].filter((t): t is string => Boolean(t && t.length > 1))
    )
  ).slice(0, 8);

  return {
    originalUrl,
    canonicalUrl,
    domain,
    title: rawTitle || domain || 'Saved Link',
    description: rawDesc,
    category,
    subcategory,
    confidence: Math.round(confidence * 100) / 100,
    confidenceBand: toConfidenceBand(confidence),
    recommendedResourceType: mapCategoryToResourceType(category, canonicalUrl),
    signals,
    suggestedTags: tags,
    isJobOpportunity: category === 'JOB_OPPORTUNITY',
    opportunityKind,
    github,
    job,
    postingAge,
    extractedAt: now.toISOString(),
  };
}
