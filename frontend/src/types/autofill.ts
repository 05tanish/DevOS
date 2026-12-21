export interface EducationEntry {
  id: string;
  institution: string;
  degree: string;
  fieldOfStudy: string;
  startDate: string;
  endDate: string;
  graduationYear: string;
  gpa: string;
  coursework: string;
  current: boolean;
}

export interface ExperienceEntry {
  id: string;
  company: string;
  title: string;
  location: string;
  employmentType: string;
  startDate: string;
  endDate: string;
  current: boolean;
  summary: string;
  highlights: string[];
}

export interface ProjectEntry {
  id: string;
  name: string;
  role: string;
  url: string;
  techStack: string[];
  summary: string;
  highlights: string[];
}

export interface CertificationEntry {
  id: string;
  name: string;
  issuer: string;
  issueDate: string;
  expiryDate: string;
  credentialId: string;
  credentialUrl: string;
}

export interface LanguageEntry {
  id: string;
  language: string;
  proficiency: string;
}

export interface CustomFieldEntry {
  id: string;
  key: string;
  label: string;
  value: string;
  group: string;
}

export interface ApplicationProfilePayload {
  personal: {
    firstName: string;
    middleName: string;
    lastName: string;
    preferredName: string;
    fullName: string;
    headline: string;
    summary: string;
    pronouns: string;
  };
  contact: {
    email: string;
    secondaryEmail: string;
    phone: string;
    countryCode: string;
    preferredContact: string;
  };
  address: {
    line1: string;
    line2: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  links: {
    linkedinUrl: string;
    githubUrl: string;
    portfolioUrl: string;
    leetcodeUrl: string;
    twitterUrl: string;
    otherUrl: string;
  };
  workAuthorization: {
    authorizedToWork: string;
    requiresSponsorship: string;
    visaStatus: string;
    willingToRelocate: string;
    noticePeriod: string;
    earliestStartDate: string;
    expectedSalary: string;
    currency: string;
    workModePreference: string;
  };
  skills: string[];
  education: EducationEntry[];
  experience: ExperienceEntry[];
  projects: ProjectEntry[];
  certifications: CertificationEntry[];
  languages: LanguageEntry[];
  customFields: CustomFieldEntry[];
}

export interface ApplicationProfileResponse {
  exists: boolean;
  version: number;
  completeness: number;
  lastSyncedAt: string | null;
  updatedAt: string | null;
  profile: ApplicationProfilePayload;
}

export type AutofillAnswerCategory =
  | 'GENERAL'
  | 'BEHAVIORAL'
  | 'LOGISTICS'
  | 'COMPANY_SPECIFIC'
  | 'TECHNICAL';

export interface ApplicationAnswer {
  id: string;
  questionKey: string;
  questionPrompt: string;
  category: AutofillAnswerCategory;
  answer: string;
  tags: string[];
  isApproved: boolean;
  isAiGenerated: boolean;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

export type AutofillDocumentType =
  | 'RESUME'
  | 'COVER_LETTER'
  | 'TRANSCRIPT'
  | 'PORTFOLIO'
  | 'CERTIFICATE'
  | 'OTHER';

export interface AutofillDocument {
  id: string;
  docType: AutofillDocumentType;
  label: string;
  versionLabel: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  sha256: string;
  isDefault: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AutofillFieldMapping {
  id: string;
  domain: string;
  portalType: string;
  fieldSignature: string;
  rawLabel: string;
  targetPath: string;
  confidence: number;
  approvedByUser: boolean;
  usageCount: number;
  lastUsedAt: string | null;
  updatedAt: string;
}

export type AutofillSiteMode = 'ASK_ALWAYS' | 'ALLOW' | 'BLOCK';

export interface AutofillSitePolicy {
  id: string;
  domain: string;
  mode: AutofillSiteMode;
  portalType: string | null;
  lastAccessedAt: string | null;
  updatedAt: string;
}

export interface AutofillAuditEvent {
  id: string;
  action: string;
  resourceType: string;
  status: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export const EMPTY_APPLICATION_PROFILE: ApplicationProfilePayload = {
  personal: {
    firstName: '',
    middleName: '',
    lastName: '',
    preferredName: '',
    fullName: '',
    headline: '',
    summary: '',
    pronouns: '',
  },
  contact: {
    email: '',
    secondaryEmail: '',
    phone: '',
    countryCode: '',
    preferredContact: '',
  },
  address: {
    line1: '',
    line2: '',
    city: '',
    state: '',
    postalCode: '',
    country: '',
  },
  links: {
    linkedinUrl: '',
    githubUrl: '',
    portfolioUrl: '',
    leetcodeUrl: '',
    twitterUrl: '',
    otherUrl: '',
  },
  workAuthorization: {
    authorizedToWork: '',
    requiresSponsorship: '',
    visaStatus: '',
    willingToRelocate: '',
    noticePeriod: '',
    earliestStartDate: '',
    expectedSalary: '',
    currency: '',
    workModePreference: '',
  },
  skills: [],
  education: [],
  experience: [],
  projects: [],
  certifications: [],
  languages: [],
  customFields: [],
};
