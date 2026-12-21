import type {
  ApplicationAnswer,
  ApplicationProfilePayload,
  AutofillFieldMapping,
  ExtensionAutofillBundle,
  FieldMatchResult,
  ScanFormResult,
} from '../../types/autofill.js';
import { detectPortal, PORTAL_EXACT_RULES } from './portal-adapters.js';

export interface TargetOption {
  path: string;
  label: string;
}

export const STANDARD_TARGET_OPTIONS: TargetOption[] = [
  { path: 'personal.firstName', label: 'First Name' },
  { path: 'personal.middleName', label: 'Middle Name' },
  { path: 'personal.lastName', label: 'Last Name' },
  { path: 'personal.fullName', label: 'Full Name' },
  { path: 'personal.preferredName', label: 'Preferred Name' },
  { path: 'personal.headline', label: 'Headline / Title' },
  { path: 'personal.summary', label: 'Professional Summary' },
  { path: 'personal.pronouns', label: 'Pronouns' },
  { path: 'contact.email', label: 'Primary Email' },
  { path: 'contact.secondaryEmail', label: 'Secondary Email' },
  { path: 'contact.phone', label: 'Phone Number' },
  { path: 'address.line1', label: 'Street Address Line 1' },
  { path: 'address.city', label: 'City / Current Location' },
  { path: 'address.state', label: 'State / Province' },
  { path: 'address.postalCode', label: 'Postal / ZIP Code' },
  { path: 'address.country', label: 'Country' },
  { path: 'address.fullLocation', label: 'Full Location (City, Country)' },
  { path: 'links.linkedinUrl', label: 'LinkedIn URL' },
  { path: 'links.githubUrl', label: 'GitHub URL' },
  { path: 'links.portfolioUrl', label: 'Portfolio / Website' },
  { path: 'links.leetcodeUrl', label: 'LeetCode URL' },
  { path: 'education[0].institution', label: 'University / Institution' },
  { path: 'education[0].degree', label: 'Degree' },
  { path: 'education[0].fieldOfStudy', label: 'Major / Field of Study' },
  { path: 'education[0].graduationYear', label: 'Graduation Year' },
  { path: 'education[0].gpa', label: 'GPA / CGPA' },
  { path: 'experience[0].company', label: 'Current / Recent Company' },
  { path: 'experience[0].title', label: 'Current / Recent Title' },
  { path: 'skills.joined', label: 'Skills (Comma-Separated)' },
  { path: 'workAuthorization.authorizedToWork', label: 'Authorized to Work' },
  { path: 'workAuthorization.requiresSponsorship', label: 'Requires Sponsorship' },
  { path: 'workAuthorization.visaStatus', label: 'Visa Status' },
  { path: 'workAuthorization.willingToRelocate', label: 'Willing to Relocate' },
  { path: 'workAuthorization.noticePeriod', label: 'Notice Period' },
  { path: 'workAuthorization.expectedSalary', label: 'Expected Compensation' },
  { path: 'workAuthorization.earliestStartDate', label: 'Earliest Start Date' },
  { path: 'workAuthorization.workModePreference', label: 'Work Mode Preference' },
];

const SENSITIVE_FIELD_RE =
  /(password|passcode|ssn|social.?security|passport|credit.?card|card.?number|cvv|cvc|routing.?number|bank.?account|iban|tax.?id|national.?id|aadhaar|pan.?card|one.?time.?code|\botp\b)/i;

function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[*:\[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildFieldSignature(
  name: string,
  autocomplete: string,
  label: string,
  inputType: string
): string {
  const token = normalizeText(autocomplete || name || label || inputType)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `${inputType}:${token || 'field'}`.slice(0, 120);
}

function isHoneypotOrHidden(el: HTMLElement, inputType: string): boolean {
  if (inputType === 'hidden' || inputType === 'submit' || inputType === 'button' || inputType === 'reset') {
    return true;
  }

  // Many ATS portals visually hide <input type="file"> behind an Upload button/label.
  if (inputType === 'file') {
    return false;
  }

  if (el.getAttribute('aria-hidden') === 'true') {
    return true;
  }

  const inlineStyle = (el.getAttribute('style') || '').toLowerCase();
  if (
    inlineStyle.includes('display: none') ||
    inlineStyle.includes('display:none') ||
    inlineStyle.includes('visibility: hidden') ||
    inlineStyle.includes('visibility:hidden') ||
    inlineStyle.includes('opacity: 0') ||
    inlineStyle.includes('opacity:0')
  ) {
    return true;
  }

  // Check computed style when running in real browser (skip if CSS engine isn't full)
  try {
    const view = el.ownerDocument?.defaultView;
    if (view?.getComputedStyle) {
      const cs = view.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') {
        return true;
      }
    }
  } catch {
    // ignore in minimal DOM tests
  }

  return false;
}

function extractLabelForElement(el: HTMLElement, doc: Document): string {
  const inputType = (el.getAttribute('type') || '').toLowerCase();
  const fieldsetLegend = el.closest('fieldset')?.querySelector('legend')?.textContent?.trim();
  if (inputType === 'radio' && fieldsetLegend) {
    return fieldsetLegend;
  }

  const id = el.getAttribute('id');
  if (id) {
    try {
      const explicitLabel = doc.querySelector(`label[for="${CSS?.escape ? CSS.escape(id) : id}"]`);
      if (explicitLabel?.textContent?.trim()) {
        return explicitLabel.textContent.trim();
      }
    } catch {
      const labels = Array.from(doc.querySelectorAll('label'));
      const matched = labels.find((l) => l.getAttribute('for') === id);
      if (matched?.textContent?.trim()) return matched.textContent.trim();
    }
  }

  const wrappingLabel = el.closest('label');
  if (wrappingLabel?.textContent?.trim()) {
    // Avoid pulling entire radio option if inside a legend/fieldset
    const txt = wrappingLabel.textContent.trim();
    if (txt.length < 180) return txt;
  }

  const ariaLabel = el.getAttribute('aria-label');
  if (ariaLabel?.trim()) return ariaLabel.trim();

  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const texts = labelledBy
      .split(/\s+/)
      .map((refId) => doc.getElementById(refId)?.textContent?.trim())
      .filter(Boolean);
    if (texts.length) return texts.join(' ');
  }

  if (fieldsetLegend) return fieldsetLegend;

  const container =
    el.closest('.application-field, .field, .form-group, .form-field, [data-automation-id], [data-field-id]') ||
    el.parentElement;
  if (container) {
    const labelLike = container.querySelector(
      '.application-label, .field-label, label, [data-qa="label"], h3, h4, strong'
    );
    if (labelLike && !labelLike.contains(el) && labelLike.textContent?.trim()) {
      return labelLike.textContent.trim();
    }
    const prev = el.previousElementSibling;
    if (prev && ['LABEL', 'SPAN', 'DIV', 'P'].includes(prev.tagName) && prev.textContent?.trim()) {
      return prev.textContent.trim();
    }
  }

  return (
    el.getAttribute('placeholder') ||
    el.getAttribute('name') ||
    el.getAttribute('data-automation-id') ||
    ''
  );
}

export function resolveTargetValue(
  targetPath: string | null,
  profile: ApplicationProfilePayload | null,
  answers: ApplicationAnswer[]
): string {
  if (!targetPath || !profile) return '';

  if (targetPath.startsWith('answers.')) {
    const key = targetPath.slice('answers.'.length);
    const ans = answers.find((a) => a.questionKey === key && a.isApproved);
    return ans?.answer || '';
  }

  if (targetPath.startsWith('customFields.')) {
    const key = targetPath.slice('customFields.'.length);
    const cf = profile.customFields.find((c) => c.key === key);
    return cf?.value || '';
  }

  switch (targetPath) {
    case 'personal.firstName':
      return profile.personal.firstName;
    case 'personal.middleName':
      return profile.personal.middleName;
    case 'personal.lastName':
      return profile.personal.lastName;
    case 'personal.preferredName':
      return profile.personal.preferredName;
    case 'personal.fullName':
      return (
        profile.personal.fullName ||
        [profile.personal.firstName, profile.personal.lastName].filter(Boolean).join(' ')
      );
    case 'personal.headline':
      return profile.personal.headline;
    case 'personal.summary':
      return profile.personal.summary;
    case 'personal.pronouns':
      return profile.personal.pronouns;
    case 'contact.email':
      return profile.contact.email;
    case 'contact.secondaryEmail':
      return profile.contact.secondaryEmail;
    case 'contact.phone':
      return profile.contact.countryCode && !profile.contact.phone.startsWith('+')
        ? `${profile.contact.countryCode} ${profile.contact.phone}`.trim()
        : profile.contact.phone;
    case 'address.line1':
      return profile.address.line1;
    case 'address.line2':
      return profile.address.line2;
    case 'address.city':
      return profile.address.city;
    case 'address.state':
      return profile.address.state;
    case 'address.postalCode':
      return profile.address.postalCode;
    case 'address.country':
      return profile.address.country;
    case 'address.fullLocation':
      return [profile.address.city, profile.address.state, profile.address.country]
        .filter(Boolean)
        .join(', ');
    case 'links.linkedinUrl':
      return profile.links.linkedinUrl;
    case 'links.githubUrl':
      return profile.links.githubUrl;
    case 'links.portfolioUrl':
      return profile.links.portfolioUrl;
    case 'links.leetcodeUrl':
      return profile.links.leetcodeUrl;
    case 'links.twitterUrl':
      return profile.links.twitterUrl;
    case 'links.otherUrl':
      return profile.links.otherUrl;
    case 'education[0].institution':
      return profile.education[0]?.institution || '';
    case 'education[0].degree':
      return profile.education[0]?.degree || '';
    case 'education[0].fieldOfStudy':
      return profile.education[0]?.fieldOfStudy || '';
    case 'education[0].graduationYear':
      return profile.education[0]?.graduationYear || profile.education[0]?.endDate.slice(0, 4) || '';
    case 'education[0].gpa':
      return profile.education[0]?.gpa || '';
    case 'education[0].startDate':
      return profile.education[0]?.startDate || '';
    case 'education[0].endDate':
      return profile.education[0]?.endDate || '';
    case 'experience[0].company':
      return profile.experience[0]?.company || '';
    case 'experience[0].title':
      return profile.experience[0]?.title || '';
    case 'experience[0].startDate':
      return profile.experience[0]?.startDate || '';
    case 'experience[0].endDate':
      return profile.experience[0]?.endDate || '';
    case 'experience[0].summary':
      return profile.experience[0]?.summary || '';
    case 'skills.joined':
      return profile.skills.join(', ');
    case 'workAuthorization.authorizedToWork':
      return profile.workAuthorization.authorizedToWork;
    case 'workAuthorization.requiresSponsorship':
      return profile.workAuthorization.requiresSponsorship;
    case 'workAuthorization.visaStatus':
      return profile.workAuthorization.visaStatus;
    case 'workAuthorization.willingToRelocate':
      return profile.workAuthorization.willingToRelocate;
    case 'workAuthorization.noticePeriod':
      return profile.workAuthorization.noticePeriod;
    case 'workAuthorization.expectedSalary':
      return profile.workAuthorization.expectedSalary;
    case 'workAuthorization.earliestStartDate':
      return profile.workAuthorization.earliestStartDate;
    case 'workAuthorization.workModePreference':
      return profile.workAuthorization.workModePreference;
    default:
      return '';
  }
}

interface SemanticPattern {
  targetPath: string;
  label: string;
  autocomplete?: string[];
  patterns: RegExp[];
  confidence: number;
}

const SEMANTIC_PATTERNS: SemanticPattern[] = [
  {
    targetPath: 'personal.firstName',
    label: 'First Name',
    autocomplete: ['given-name'],
    patterns: [/\b(first|given|legal.?first)\s*name\b/i, /\bfirst_?name\b/i, /\bfname\b/i],
    confidence: 0.92,
  },
  {
    targetPath: 'personal.middleName',
    label: 'Middle Name',
    autocomplete: ['additional-name'],
    patterns: [/\bmiddle\s*name\b/i, /\bmiddle_?initial\b/i],
    confidence: 0.9,
  },
  {
    targetPath: 'personal.lastName',
    label: 'Last Name',
    autocomplete: ['family-name'],
    patterns: [/\b(last|family|sur)\s*name\b/i, /\blast_?name\b/i, /\blname\b/i],
    confidence: 0.92,
  },
  {
    targetPath: 'personal.preferredName',
    label: 'Preferred Name',
    autocomplete: ['nickname'],
    patterns: [/\bpreferred\s*(first\s*)?name\b/i, /\bnickname\b/i],
    confidence: 0.88,
  },
  {
    targetPath: 'personal.fullName',
    label: 'Full Name',
    autocomplete: ['name'],
    patterns: [/\bfull\s*name\b/i, /\byour\s*name\b/i, /^name$/i, /\blegal\s*name\b/i],
    confidence: 0.86,
  },
  {
    targetPath: 'personal.pronouns',
    label: 'Pronouns',
    patterns: [/\bpronouns?\b/i],
    confidence: 0.84,
  },
  {
    targetPath: 'contact.email',
    label: 'Primary Email',
    autocomplete: ['email'],
    patterns: [/\be-?mail(\s*address)?\b/i],
    confidence: 0.94,
  },
  {
    targetPath: 'contact.phone',
    label: 'Phone Number',
    autocomplete: ['tel', 'tel-national'],
    patterns: [/\b(phone|mobile|cell|telephone|contact)\s*(number)?\b/i],
    confidence: 0.91,
  },
  {
    targetPath: 'address.line1',
    label: 'Street Address',
    autocomplete: ['street-address', 'address-line1'],
    patterns: [/\b(street\s*address|address\s*line\s*1)\b/i],
    confidence: 0.88,
  },
  {
    targetPath: 'address.city',
    label: 'City / Current Location',
    autocomplete: ['address-level2'],
    patterns: [/\b(current\s*)?(city|town|municipality)\b/i],
    confidence: 0.86,
  },
  {
    targetPath: 'address.state',
    label: 'State / Province',
    autocomplete: ['address-level1'],
    patterns: [/\b(state|province|region)\b/i],
    confidence: 0.82,
  },
  {
    targetPath: 'address.postalCode',
    label: 'Postal / ZIP Code',
    autocomplete: ['postal-code'],
    patterns: [/\b(postal|zip|pin)\s*(code)?\b/i],
    confidence: 0.89,
  },
  {
    targetPath: 'address.country',
    label: 'Country',
    autocomplete: ['country', 'country-name'],
    patterns: [/\bcountry\b/i],
    confidence: 0.86,
  },
  {
    targetPath: 'address.fullLocation',
    label: 'Location',
    patterns: [/\b(current\s*)?location\b/i, /\bwhere\s+are\s+you\s+based\b/i],
    confidence: 0.81,
  },
  {
    targetPath: 'links.linkedinUrl',
    label: 'LinkedIn URL',
    patterns: [/\blinkedin\b/i],
    confidence: 0.95,
  },
  {
    targetPath: 'links.githubUrl',
    label: 'GitHub URL',
    patterns: [/\bgithub\b/i],
    confidence: 0.95,
  },
  {
    targetPath: 'links.portfolioUrl',
    label: 'Portfolio / Website',
    autocomplete: ['url'],
    patterns: [/\b(portfolio|personal\s*website|website|homepage)\b/i],
    confidence: 0.88,
  },
  {
    targetPath: 'links.leetcodeUrl',
    label: 'LeetCode URL',
    patterns: [/\bleetcode\b/i],
    confidence: 0.92,
  },
  {
    targetPath: 'education[0].institution',
    label: 'University / Institution',
    patterns: [/\b(university|college|school|institution|alma\s*mater)\b/i],
    confidence: 0.88,
  },
  {
    targetPath: 'education[0].degree',
    label: 'Degree',
    patterns: [/\bdegree\b/i, /\bqualification\b/i],
    confidence: 0.84,
  },
  {
    targetPath: 'education[0].fieldOfStudy',
    label: 'Major / Field of Study',
    patterns: [/\b(major|field\s*of\s*study|discipline|specialization|branch)\b/i],
    confidence: 0.84,
  },
  {
    targetPath: 'education[0].graduationYear',
    label: 'Graduation Year',
    patterns: [/\b(expected\s*)?(graduation|grad|passing)\s*(year|date)?\b/i],
    confidence: 0.86,
  },
  {
    targetPath: 'education[0].gpa',
    label: 'GPA / CGPA',
    patterns: [/\b(gpa|cgpa|grade\s*point)\b/i],
    confidence: 0.88,
  },
  {
    targetPath: 'experience[0].company',
    label: 'Current / Recent Company',
    autocomplete: ['organization'],
    patterns: [/\b(current|most\s*recent|previous|last)\s*(company|employer|organization)\b/i, /^company(\s*name)?$/i],
    confidence: 0.83,
  },
  {
    targetPath: 'experience[0].title',
    label: 'Current / Recent Title',
    autocomplete: ['organization-title'],
    patterns: [/\b(current\s*|recent\s*)?(job\s*title|position|designation)\b/i, /\b(current|recent|present)\s+role\b/i],
    confidence: 0.82,
  },
  {
    targetPath: 'skills.joined',
    label: 'Skills',
    patterns: [/\b(technical\s*)?skills\b/i],
    confidence: 0.82,
  },
  {
    targetPath: 'workAuthorization.authorizedToWork',
    label: 'Authorized to Work',
    patterns: [/\b(legally\s*)?authorized\s*to\s*work\b/i, /\bwork\s*authorization\b/i],
    confidence: 0.84,
  },
  {
    targetPath: 'workAuthorization.requiresSponsorship',
    label: 'Requires Sponsorship',
    patterns: [/\b(visa\s*)?sponsorship\b/i, /\brequire.*sponsor/i],
    confidence: 0.84,
  },
  {
    targetPath: 'workAuthorization.willingToRelocate',
    label: 'Willing to Relocate',
    patterns: [/\bwilling\s*to\s*relocate\b/i, /\brelocation\b/i],
    confidence: 0.84,
  },
  {
    targetPath: 'workAuthorization.noticePeriod',
    label: 'Notice Period',
    patterns: [/\bnotice\s*period\b/i, /\bhow\s*soon\s*can\s*you\s*start\b/i],
    confidence: 0.86,
  },
  {
    targetPath: 'workAuthorization.expectedSalary',
    label: 'Expected Compensation',
    patterns: [/\b(expected|desired)\s*(salary|compensation|ctc|pay)\b/i],
    confidence: 0.78, // uncertain by default — user confirms salary carefully!
  },
  {
    targetPath: 'workAuthorization.earliestStartDate',
    label: 'Earliest Start Date',
    patterns: [/\b(earliest|available)\s*start\s*date\b/i],
    confidence: 0.82,
  },
];

function scoreTextSimilarity(a: string, b: string): number {
  const tokA = new Set(
    normalizeText(a)
      .split(/\s+/)
      .filter((t) => t.length > 2)
  );
  const tokB = new Set(
    normalizeText(b)
      .split(/\s+/)
      .filter((t) => t.length > 2)
  );
  if (tokA.size === 0 || tokB.size === 0) return 0;
  let overlap = 0;
  tokA.forEach((t) => {
    if (tokB.has(t)) overlap++;
  });
  return overlap / Math.max(tokA.size, tokB.size);
}

function collectControlElements(doc: Document): HTMLElement[] {
  const elements: HTMLElement[] = [];
  const seen = new Set<HTMLElement>();

  const walk = (root: Document | ShadowRoot | Element) => {
    const nodes = root.querySelectorAll('input, textarea, select, [role="combobox"]');
    nodes.forEach((node) => {
      const el = node as HTMLElement;
      if (!seen.has(el)) {
        seen.add(el);
        elements.push(el);
      }
    });
    root.querySelectorAll('*').forEach((child) => {
      if ((child as HTMLElement).shadowRoot) {
        walk((child as HTMLElement).shadowRoot!);
      }
    });
  };

  walk(doc);
  return elements;
}

function getTargetLabel(targetPath: string, profile: ApplicationProfilePayload | null, answers: ApplicationAnswer[]): string {
  const std = STANDARD_TARGET_OPTIONS.find((o) => o.path === targetPath);
  if (std) return std.label;
  if (targetPath.startsWith('answers.')) {
    const key = targetPath.slice('answers.'.length);
    return answers.find((a) => a.questionKey === key)?.questionPrompt || `Answer: ${key}`;
  }
  if (targetPath.startsWith('customFields.')) {
    const key = targetPath.slice('customFields.'.length);
    return profile?.customFields.find((c) => c.key === key)?.label || `Custom: ${key}`;
  }
  return targetPath;
}

export function scanApplicationForm(
  doc: Document,
  urlStr: string,
  bundle: ExtensionAutofillBundle,
  previouslyFilledSignatures: string[] = []
): ScanFormResult {
  const portal = detectPortal(urlStr, doc);
  const controls = collectControlElements(doc);
  const profile = bundle.profile;
  const answers = bundle.answers || [];
  const mappings: AutofillFieldMapping[] = bundle.mappings || [];

  const fields: FieldMatchResult[] = [];
  const seenRadioNames = new Set<string>();
  const alreadyFilledSet = new Set(previouslyFilledSignatures);

  controls.forEach((el, idx) => {
    const tagName = el.tagName.toLowerCase();
    const rawType = (el.getAttribute('type') || (tagName === 'textarea' ? 'textarea' : tagName)).toLowerCase();

    if ((el as HTMLInputElement).disabled || (el as HTMLInputElement).readOnly) return;
    if (isHoneypotOrHidden(el, rawType)) return;

    // Deduplicate radio groups into one logical entry
    const nameAttr = el.getAttribute('name') || '';
    if (rawType === 'radio' && nameAttr) {
      if (seenRadioNames.has(nameAttr)) return;
      seenRadioNames.add(nameAttr);
    }

    const idAttr = el.getAttribute('id') || '';
    const autoAttr = (el.getAttribute('autocomplete') || '').toLowerCase();
    const placeholderAttr = el.getAttribute('placeholder') || '';
    const automationId = (el.getAttribute('data-automation-id') || '').toLowerCase();
    const rawLabel = extractLabelForElement(el, doc) || nameAttr || placeholderAttr || `Field ${idx + 1}`;

    // Assign stable local DOM handle for this scan session
    const fieldId = `devos-af-${idx}`;
    el.setAttribute('data-devos-af-id', fieldId);

    const fieldSignature = buildFieldSignature(nameAttr || automationId, autoAttr, rawLabel, rawType);

    // 1. Strict blocklist for passwords / high-sensitivity payment/government IDs
    const combinedText = `${rawLabel} ${nameAttr} ${idAttr} ${placeholderAttr} ${autoAttr}`;
    if (rawType === 'password' || SENSITIVE_FIELD_RE.test(combinedText)) {
      fields.push({
        fieldId,
        fieldSignature,
        rawLabel,
        tagName,
        inputType: rawType,
        status: 'unsupported',
        confidence: 0,
        targetPath: null,
        targetLabel: 'Blocked sensitive field',
        proposedValue: '',
        selected: false,
        source: 'blocked',
        reason: 'Sensitive auth/government/payment fields are never autofilled.',
      });
      return;
    }

    // 2. Resume / Document file inputs (handled via explicit user document selector!)
    if (rawType === 'file') {
      fields.push({
        fieldId,
        fieldSignature,
        rawLabel,
        tagName,
        inputType: 'file',
        status: 'file_input',
        confidence: 0.95,
        targetPath: null,
        targetLabel: 'Document Upload Input',
        proposedValue: '',
        selected: false,
        source: 'file_input',
        acceptAttr: el.getAttribute('accept') || '',
        reason: 'Requires explicit Upload action in Resume section.',
      });
      return;
    }

    // 3. Match priority:
    //    (a) User-saved domain mapping override -> confidence 1.0
    const override =
      mappings.find((m) => m.domain === portal.domain && m.fieldSignature === fieldSignature) ||
      mappings.find((m) => m.domain === '*' && m.fieldSignature === fieldSignature);

    let matchedPath: string | null = null;
    let confidence = 0;
    let source: FieldMatchResult['source'] = 'none';

    if (override) {
      matchedPath = override.targetPath;
      confidence = 1.0;
      source = 'mapping_override';
    }

    //    (b) Dedicated portal adapter rule
    if (!matchedPath) {
      const rule = PORTAL_EXACT_RULES.find(
        (r) =>
          (r.portal === portal.portalType || r.portal === '*') &&
          r.matchAttr({
            name: nameAttr,
            id: idAttr,
            automationId,
            autocomplete: autoAttr,
            label: normalizeText(rawLabel),
          })
      );
      if (rule) {
        matchedPath = rule.targetPath;
        confidence = rule.confidence;
        source = 'portal_adapter';
      }
    }

    //    (c) For textareas, prefer answer_bank before short semantic input patterns
    if (!matchedPath && tagName === 'textarea' && answers.length > 0) {
      let bestAns: { key: string; score: number } | null = null;
      for (const ans of answers) {
        if (!ans.isApproved) continue;
        const s = scoreTextSimilarity(rawLabel, ans.questionPrompt);
        if (s >= 0.45 && (!bestAns || s > bestAns.score)) {
          bestAns = { key: ans.questionKey, score: s };
        }
      }
      if (bestAns) {
        matchedPath = `answers.${bestAns.key}`;
        confidence = bestAns.score >= 0.75 ? 0.88 : 0.68;
        source = 'answer_bank';
      }
    }

    //    (d) Semantic autocomplete / label / name matcher
    if (!matchedPath) {
      for (const pat of SEMANTIC_PATTERNS) {
        if (pat.autocomplete && autoAttr && pat.autocomplete.includes(autoAttr)) {
          matchedPath = pat.targetPath;
          confidence = Math.max(pat.confidence, 0.92);
          source = 'semantic_matcher';
          break;
        }
        const searchStr = `${rawLabel} ${placeholderAttr} ${nameAttr} ${idAttr}`;
        if (pat.patterns.some((rx) => rx.test(searchStr))) {
          matchedPath = pat.targetPath;
          confidence = pat.confidence;
          source = 'semantic_matcher';
          break;
        }
      }
    }

    //    (d) Match against user custom fields
    if (!matchedPath && profile?.customFields?.length) {
      let bestCf: { key: string; score: number } | null = null;
      for (const cf of profile.customFields) {
        const s = Math.max(
          scoreTextSimilarity(rawLabel, cf.label),
          scoreTextSimilarity(nameAttr, cf.key)
        );
        if (s >= 0.6 && (!bestCf || s > bestCf.score)) {
          bestCf = { key: cf.key, score: s };
        }
      }
      if (bestCf) {
        matchedPath = `customFields.${bestCf.key}`;
        confidence = Math.min(0.95, 0.65 + bestCf.score * 0.3);
        source = 'custom_field';
      }
    }

    //    (e) Match against approved reusable answers (especially for textareas & open questions)
    if (!matchedPath && answers.length > 0) {
      let bestAns: { key: string; score: number } | null = null;
      for (const ans of answers) {
        if (!ans.isApproved) continue;
        const s = scoreTextSimilarity(rawLabel, ans.questionPrompt);
        if (s >= 0.45 && (!bestAns || s > bestAns.score)) {
          bestAns = { key: ans.questionKey, score: s };
        }
      }
      if (bestAns) {
        matchedPath = `answers.${bestAns.key}`;
        confidence = bestAns.score >= 0.75 ? 0.88 : 0.68;
        source = 'answer_bank';
      }
    }

    if (!matchedPath) {
      fields.push({
        fieldId,
        fieldSignature,
        rawLabel,
        tagName,
        inputType: rawType,
        status: 'unsupported',
        confidence: 0,
        targetPath: null,
        targetLabel: 'Unmapped field',
        proposedValue: '',
        selected: false,
        source: 'none',
        reason: rawType === 'textarea' ? 'Open question — draft with AI or remap manually.' : 'No automatic match found — remap below if needed.',
      });
      return;
    }

    const proposedValue = resolveTargetValue(matchedPath, profile, answers);
    const targetLabel = getTargetLabel(matchedPath, profile, answers);

    if (!proposedValue) {
      fields.push({
        fieldId,
        fieldSignature,
        rawLabel,
        tagName,
        inputType: rawType,
        status: 'missing',
        confidence,
        targetPath: matchedPath,
        targetLabel,
        proposedValue: '',
        selected: false,
        source,
        reason: `Profile value empty for ${targetLabel}.`,
      });
      return;
    }

    const isHighConfidence = confidence >= 0.8;
    const isAlreadyFilled = alreadyFilledSet.has(fieldSignature);
    fields.push({
      fieldId,
      fieldSignature,
      rawLabel,
      tagName,
      inputType: rawType,
      status: isHighConfidence ? 'ready' : 'uncertain',
      confidence,
      targetPath: matchedPath,
      targetLabel,
      proposedValue,
      // High-confidence fields default checked unless already filled on this multi-step page;
      // uncertain fields are NEVER pre-selected!
      selected: isHighConfidence && !isAlreadyFilled,
      source,
      reason: !isHighConfidence
        ? 'Uncertain match — review value and check explicitly before filling.'
        : isAlreadyFilled
        ? 'Already filled on a previous step.'
        : undefined,
    });
  });

  const heading =
    doc.querySelector('h1')?.textContent?.trim() ||
    doc.querySelector('.posting-headline h2')?.textContent?.trim() ||
    doc.title ||
    '';

  let companyGuess = portal.portalName;
  if (portal.portalType === 'greenhouse' || portal.portalType === 'lever') {
    const segs = new URL(urlStr).pathname.split('/').filter(Boolean);
    if (segs[0]) companyGuess = segs[0].replace(/[-_]/g, ' ');
  }

  return {
    portalType: portal.portalType,
    portalName: portal.portalName,
    domain: portal.domain,
    pageTitle: doc.title || '',
    companyGuess,
    roleGuess: heading.slice(0, 140),
    stepSignature: fields.map((f) => f.fieldSignature).slice(0, 20).join('|'),
    fields,
  };
}
