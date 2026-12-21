export type PortalType =
  | 'workday'
  | 'greenhouse'
  | 'lever'
  | 'linkedin'
  | 'custom'
  | 'generic';

export type AutofillSiteMode = 'ASK_ALWAYS' | 'ALLOW' | 'BLOCK';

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

export interface ApplicationAnswer {
  id: string;
  questionKey: string;
  questionPrompt: string;
  category: string;
  answer: string;
  tags: string[];
  isApproved: boolean;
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
}

export interface AutofillDocument {
  id: string;
  docType: 'RESUME' | 'COVER_LETTER' | 'TRANSCRIPT' | 'PORTFOLIO' | 'CERTIFICATE' | 'OTHER';
  label: string;
  versionLabel: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  isDefault: boolean;
}

export interface AutofillSitePolicy {
  id?: string;
  domain: string;
  mode: AutofillSiteMode;
  portalType: string | null;
}

export interface ExtensionAutofillBundle {
  blocked: boolean;
  domain: string | null;
  policy: AutofillSitePolicy | null;
  version: number;
  completeness: number;
  profile: ApplicationProfilePayload | null;
  answers: ApplicationAnswer[];
  mappings: AutofillFieldMapping[];
  documents: AutofillDocument[];
}

export type FieldMatchStatus = 'ready' | 'uncertain' | 'missing' | 'unsupported' | 'file_input';

export interface FieldMatchResult {
  fieldId: string;
  fieldSignature: string;
  rawLabel: string;
  tagName: string;
  inputType: string;
  status: FieldMatchStatus;
  confidence: number;
  targetPath: string | null;
  targetLabel: string;
  proposedValue: string;
  selected: boolean;
  source: 'mapping_override' | 'portal_adapter' | 'semantic_matcher' | 'answer_bank' | 'custom_field' | 'blocked' | 'file_input' | 'none';
  acceptAttr?: string;
  reason?: string;
}

export interface ScanFormResult {
  portalType: PortalType;
  portalName: string;
  domain: string;
  pageTitle: string;
  companyGuess: string;
  roleGuess: string;
  stepSignature: string;
  fields: FieldMatchResult[];
}
