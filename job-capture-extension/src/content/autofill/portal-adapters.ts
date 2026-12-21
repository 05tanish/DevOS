import type { PortalType } from '../../types/autofill.js';

export interface PortalDetection {
  portalType: PortalType;
  portalName: string;
  domain: string;
}

export interface PortalRule {
  portal: PortalType | '*';
  matchAttr: (meta: {
    name: string;
    id: string;
    automationId: string;
    autocomplete: string;
    label: string;
  }) => boolean;
  targetPath: string;
  confidence: number;
}

export function detectPortal(urlStr: string, doc: Document): PortalDetection {
  let host = '';
  try {
    host = new URL(urlStr).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    host = '';
  }

  if (
    host.includes('myworkdayjobs.com') ||
    host.includes('workday.com') ||
    doc.querySelector('[data-automation-id^="legalNameSection"], [data-automation-id="applyFlowPage"]')
  ) {
    return { portalType: 'workday', portalName: 'Workday', domain: host };
  }

  if (
    host.includes('greenhouse.io') ||
    doc.querySelector('#application_form, form[action*="greenhouse"]')
  ) {
    return { portalType: 'greenhouse', portalName: 'Greenhouse', domain: host };
  }

  if (
    host.includes('lever.co') ||
    doc.querySelector('form.application-form, [data-qa="application-form"]')
  ) {
    return { portalType: 'lever', portalName: 'Lever', domain: host };
  }

  if (
    host.includes('linkedin.com') &&
    (doc.querySelector('.jobs-easy-apply-modal, [data-test-modal-id="easy-apply-modal"]') ||
      urlStr.includes('/jobs'))
  ) {
    return { portalType: 'linkedin', portalName: 'LinkedIn Easy Apply', domain: host };
  }

  if (
    host.includes('ashbyhq.com') ||
    host.includes('smartrecruiters.com') ||
    host.includes('icims.com') ||
    host.includes('workable.com') ||
    host.includes('breezy.hr') ||
    host.includes('rippling.com')
  ) {
    return { portalType: 'custom', portalName: host || 'ATS Portal', domain: host };
  }

  return { portalType: 'generic', portalName: host || 'Career Portal', domain: host };
}

export const PORTAL_EXACT_RULES: PortalRule[] = [
  // ─── Workday data-automation-id selectors ─────────────────────────────
  {
    portal: 'workday',
    matchAttr: (m) => m.automationId.includes('legalfirstname') || m.automationId === 'legalnamesection_firstname',
    targetPath: 'personal.firstName',
    confidence: 0.96,
  },
  {
    portal: 'workday',
    matchAttr: (m) => m.automationId.includes('legalmiddlename') || m.automationId === 'legalnamesection_middlename',
    targetPath: 'personal.middleName',
    confidence: 0.95,
  },
  {
    portal: 'workday',
    matchAttr: (m) => m.automationId.includes('legallastname') || m.automationId === 'legalnamesection_lastname',
    targetPath: 'personal.lastName',
    confidence: 0.96,
  },
  {
    portal: 'workday',
    matchAttr: (m) => m.automationId.includes('addresssection_addressline1'),
    targetPath: 'address.line1',
    confidence: 0.95,
  },
  {
    portal: 'workday',
    matchAttr: (m) => m.automationId.includes('addresssection_city'),
    targetPath: 'address.city',
    confidence: 0.95,
  },
  {
    portal: 'workday',
    matchAttr: (m) => m.automationId.includes('addresssection_postalcode'),
    targetPath: 'address.postalCode',
    confidence: 0.95,
  },
  {
    portal: 'workday',
    matchAttr: (m) => m.automationId.includes('phonenumber'),
    targetPath: 'contact.phone',
    confidence: 0.95,
  },
  {
    portal: 'workday',
    matchAttr: (m) => m.automationId.includes('email'),
    targetPath: 'contact.email',
    confidence: 0.95,
  },
  {
    portal: 'workday',
    matchAttr: (m) => m.automationId.includes('school') || m.automationId.includes('university'),
    targetPath: 'education[0].institution',
    confidence: 0.92,
  },

  // ─── Greenhouse selectors ─────────────────────────────────────────────
  {
    portal: 'greenhouse',
    matchAttr: (m) => m.name === 'job_application[first_name]' || m.id === 'first_name',
    targetPath: 'personal.firstName',
    confidence: 0.98,
  },
  {
    portal: 'greenhouse',
    matchAttr: (m) => m.name === 'job_application[last_name]' || m.id === 'last_name',
    targetPath: 'personal.lastName',
    confidence: 0.98,
  },
  {
    portal: 'greenhouse',
    matchAttr: (m) => m.name === 'job_application[email]' || m.id === 'email',
    targetPath: 'contact.email',
    confidence: 0.98,
  },
  {
    portal: 'greenhouse',
    matchAttr: (m) => m.name === 'job_application[phone]' || m.id === 'phone',
    targetPath: 'contact.phone',
    confidence: 0.98,
  },
  {
    portal: 'greenhouse',
    matchAttr: (m) => m.name.includes('location') || m.id === 'job_application_location',
    targetPath: 'address.fullLocation',
    confidence: 0.92,
  },

  // ─── Lever selectors ──────────────────────────────────────────────────
  {
    portal: 'lever',
    matchAttr: (m) => m.name === 'name',
    targetPath: 'personal.fullName',
    confidence: 0.97,
  },
  {
    portal: 'lever',
    matchAttr: (m) => m.name === 'email',
    targetPath: 'contact.email',
    confidence: 0.98,
  },
  {
    portal: 'lever',
    matchAttr: (m) => m.name === 'phone',
    targetPath: 'contact.phone',
    confidence: 0.98,
  },
  {
    portal: 'lever',
    matchAttr: (m) => m.name === 'org',
    targetPath: 'experience[0].company',
    confidence: 0.92,
  },
  {
    portal: 'lever',
    matchAttr: (m) => m.name === 'urls[LinkedIn]' || m.name.toLowerCase() === 'urls[linkedin]',
    targetPath: 'links.linkedinUrl',
    confidence: 0.98,
  },
  {
    portal: 'lever',
    matchAttr: (m) => m.name === 'urls[GitHub]' || m.name.toLowerCase() === 'urls[github]',
    targetPath: 'links.githubUrl',
    confidence: 0.98,
  },
  {
    portal: 'lever',
    matchAttr: (m) => m.name === 'urls[Portfolio]' || m.name.toLowerCase() === 'urls[portfolio]',
    targetPath: 'links.portfolioUrl',
    confidence: 0.98,
  },
];
