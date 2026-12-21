import { z } from 'zod';

const cleanString = (max: number) => z.string().trim().max(max).optional().default('');

export const EducationEntrySchema = z.object({
  id: z.string().trim().min(1).max(64),
  institution: z.string().trim().max(200).default(''),
  degree: z.string().trim().max(150).default(''),
  fieldOfStudy: cleanString(150),
  startDate: cleanString(30),
  endDate: cleanString(30),
  graduationYear: cleanString(10),
  gpa: cleanString(20),
  coursework: cleanString(400),
  current: z.boolean().optional().default(false),
});

export const ExperienceEntrySchema = z.object({
  id: z.string().trim().min(1).max(64),
  company: z.string().trim().max(200).default(''),
  title: z.string().trim().max(200).default(''),
  location: cleanString(150),
  employmentType: cleanString(80),
  startDate: cleanString(30),
  endDate: cleanString(30),
  current: z.boolean().optional().default(false),
  summary: cleanString(2500),
  highlights: z.array(z.string().trim().max(500)).max(20).optional().default([]),
});

export const ProjectEntrySchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: z.string().trim().max(200).default(''),
  role: cleanString(150),
  url: cleanString(500),
  techStack: z.array(z.string().trim().max(60)).max(30).optional().default([]),
  summary: cleanString(2000),
  highlights: z.array(z.string().trim().max(500)).max(15).optional().default([]),
});

export const CertificationEntrySchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: z.string().trim().max(200).default(''),
  issuer: cleanString(150),
  issueDate: cleanString(30),
  expiryDate: cleanString(30),
  credentialId: cleanString(120),
  credentialUrl: cleanString(500),
});

export const LanguageEntrySchema = z.object({
  id: z.string().trim().min(1).max(64),
  language: z.string().trim().max(80).default(''),
  proficiency: cleanString(80),
});

export const CustomFieldEntrySchema = z.object({
  id: z.string().trim().min(1).max(64),
  key: z.string().trim().min(1).max(80).regex(/^[a-zA-Z0-9_.-]+$/, 'Key must be alphanumeric with _ . -'),
  label: z.string().trim().min(1).max(160),
  value: z.string().trim().max(2000).default(''),
  group: cleanString(80),
});

export const ApplicationProfilePayloadSchema = z.object({
  personal: z.object({
    firstName: cleanString(100),
    middleName: cleanString(100),
    lastName: cleanString(100),
    preferredName: cleanString(100),
    fullName: cleanString(220),
    headline: cleanString(220),
    summary: cleanString(3000),
    pronouns: cleanString(50),
  }).default({}),
  contact: z.object({
    email: cleanString(200),
    secondaryEmail: cleanString(200),
    phone: cleanString(40),
    countryCode: cleanString(12),
    preferredContact: cleanString(40),
  }).default({}),
  address: z.object({
    line1: cleanString(200),
    line2: cleanString(200),
    city: cleanString(120),
    state: cleanString(120),
    postalCode: cleanString(30),
    country: cleanString(120),
  }).default({}),
  links: z.object({
    linkedinUrl: cleanString(500),
    githubUrl: cleanString(500),
    portfolioUrl: cleanString(500),
    leetcodeUrl: cleanString(500),
    twitterUrl: cleanString(500),
    otherUrl: cleanString(500),
  }).default({}),
  workAuthorization: z.object({
    authorizedToWork: cleanString(80),
    requiresSponsorship: cleanString(80),
    visaStatus: cleanString(120),
    willingToRelocate: cleanString(80),
    noticePeriod: cleanString(80),
    earliestStartDate: cleanString(40),
    expectedSalary: cleanString(80),
    currency: cleanString(16),
    workModePreference: cleanString(60),
  }).default({}),
  skills: z.array(z.string().trim().max(80)).max(150).default([]),
  education: z.array(EducationEntrySchema).max(20).default([]),
  experience: z.array(ExperienceEntrySchema).max(30).default([]),
  projects: z.array(ProjectEntrySchema).max(40).default([]),
  certifications: z.array(CertificationEntrySchema).max(40).default([]),
  languages: z.array(LanguageEntrySchema).max(25).default([]),
  customFields: z.array(CustomFieldEntrySchema).max(100).default([]),
});

export type ApplicationProfilePayload = z.infer<typeof ApplicationProfilePayloadSchema>;

export const ProfileUpdateBodySchema = z.object({
  profile: ApplicationProfilePayloadSchema,
  expectedVersion: z.number().int().min(1).optional(),
});

export const AnswerUpsertSchema = z.object({
  id: z.string().trim().max(64).optional(),
  questionKey: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9_.-]+$/i, 'questionKey must contain only letters, digits, _, ., -'),
  questionPrompt: z.string().trim().min(3).max(500),
  category: z.enum(['GENERAL', 'BEHAVIORAL', 'LOGISTICS', 'COMPANY_SPECIFIC', 'TECHNICAL']).default('GENERAL'),
  answer: z.string().trim().min(1).max(8000),
  tags: z.array(z.string().trim().max(40)).max(15).optional().default([]),
  isApproved: z.boolean().optional().default(true),
  isAiGenerated: z.boolean().optional().default(false),
});

export const MappingUpsertSchema = z.object({
  domain: z.string().trim().min(1).max(200),
  portalType: z.string().trim().min(1).max(50).default('generic'),
  fieldSignature: z.string().trim().min(1).max(200),
  rawLabel: z.string().trim().min(1).max(300),
  targetPath: z.string().trim().min(1).max(200),
  confidence: z.number().min(0).max(1).optional().default(1.0),
  approvedByUser: z.boolean().optional().default(true),
});

export const SitePolicyUpsertSchema = z.object({
  domain: z.string().trim().min(1).max(200),
  mode: z.enum(['ASK_ALWAYS', 'ALLOW', 'BLOCK']),
  portalType: z.string().trim().max(50).optional(),
});

export const AiDraftQuestionSchema = z.object({
  question: z.string().trim().min(3).max(1000),
  companyName: z.string().trim().max(200).optional().default(''),
  roleTitle: z.string().trim().max(200).optional().default(''),
  jobDescription: z.string().trim().max(4000).optional().default(''),
  maxWords: z.number().int().min(30).max(500).optional().default(180),
});

export const FillAuditBodySchema = z.object({
  domain: z.string().trim().min(1).max(200),
  portalType: z.string().trim().max(50).default('generic'),
  pageUrl: z.string().trim().max(1000).optional(),
  filledCount: z.number().int().min(0).max(500),
  skippedCount: z.number().int().min(0).max(500),
  stepLabel: z.string().trim().max(120).optional(),
  documentIds: z.array(z.string().trim().max(64)).max(10).optional().default([]),
});

export function createEmptyProfilePayload(): ApplicationProfilePayload {
  return ApplicationProfilePayloadSchema.parse({});
}

export function computeProfileCompleteness(p: ApplicationProfilePayload): number {
  const checks = [
    Boolean(p.personal.firstName && p.personal.lastName),
    Boolean(p.contact.email && p.contact.phone),
    Boolean(p.address.city && p.address.country),
    Boolean(p.links.linkedinUrl || p.links.githubUrl || p.links.portfolioUrl),
    p.education.length > 0,
    p.skills.length >= 3,
    p.experience.length > 0 || p.projects.length > 0,
    Boolean(p.workAuthorization.authorizedToWork || p.workAuthorization.noticePeriod),
  ];
  const score = checks.filter(Boolean).length;
  return Math.round((score / checks.length) * 100);
}
