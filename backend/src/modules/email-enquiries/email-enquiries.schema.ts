import { z } from 'zod';

export const EMAIL_ENQUIRY_STATUSES = [
  'SENT',
  'REPLIED',
  'FOLLOW_UP_REQUIRED',
  'NO_RESPONSE',
  'REJECTED',
  'CONVERTED_TO_APPLICATION',
] as const;

export const JOB_STATUS_VALUES = [
  'WISHLIST',
  'APPLIED',
  'OA',
  'INTERVIEW',
  'REJECTED',
  'OFFER',
  'SELECTED',
] as const;

const optionalHttpUrlSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === null || val === undefined) return null;
    const trimmed = val.trim();
    if (!trimmed) return null;
    return trimmed;
  })
  .refine(
    (val) => {
      if (val === null) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Company website must be a valid http:// or https:// URL' }
  );

const optionalNullableString = (maxLen: number) =>
  z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (val === null || val === undefined) return null;
      const trimmed = val.trim();
      return trimmed ? trimmed : null;
    })
    .refine((val) => val === null || val.length <= maxLen, {
      message: `Must be at most ${maxLen} characters`,
    });

const requiredDateSchema = z
  .union([z.string(), z.date()])
  .transform((val, ctx) => {
    const d = val instanceof Date ? val : new Date(val);
    if (Number.isNaN(d.getTime())) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid date' });
      return z.NEVER;
    }
    return d;
  });

const optionalNullableDateSchema = z
  .union([z.string(), z.date(), z.null(), z.undefined()])
  .transform((val, ctx) => {
    if (val === null || val === undefined) return null;
    if (typeof val === 'string' && !val.trim()) return null;
    const d = val instanceof Date ? val : new Date(val);
    if (Number.isNaN(d.getTime())) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid follow-up date' });
      return z.NEVER;
    }
    return d;
  });

export const createEnquirySchema = z
  .object({
    companyName: z.string().trim().min(1, 'Company name is required').max(150),
    companyWebsite: optionalHttpUrlSchema.optional(),
    hrEmail: z.string().trim().email('Valid HR / recipient email is required').max(254),
    dateSent: requiredDateSchema.optional(),
    resumeAttached: z.boolean().optional().default(false),
    resumeVersion: optionalNullableString(150).optional(),
    status: z.enum(EMAIL_ENQUIRY_STATUSES).optional().default('SENT'),
    followUpDate: optionalNullableDateSchema.optional(),
    notes: optionalNullableString(5000).optional(),
  })
  .strict();

export const updateEnquirySchema = z
  .object({
    companyName: z.string().trim().min(1, 'Company name cannot be empty').max(150).optional(),
    companyWebsite: optionalHttpUrlSchema.optional(),
    hrEmail: z.string().trim().email('Valid HR / recipient email is required').max(254).optional(),
    dateSent: requiredDateSchema.optional(),
    resumeAttached: z.boolean().optional(),
    resumeVersion: optionalNullableString(150).optional(),
    status: z.enum(EMAIL_ENQUIRY_STATUSES).optional(),
    followUpDate: optionalNullableDateSchema.optional(),
    notes: optionalNullableString(5000).optional(),
  })
  .strict();

export const listEnquiriesQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  status: z.enum(EMAIL_ENQUIRY_STATUSES).optional(),
  overdue: z.enum(['true', 'false']).optional(),
  sortBy: z.enum(['dateSent', 'followUpDate', 'companyName', 'createdAt']).optional().default('dateSent'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(200).optional().default(100),
});

export const convertEnquirySchema = z.object({
  company: z.string().trim().min(1).max(150).optional(),
  role: z.string().trim().min(1, 'Job position / role is required').max(150),
  jobUrl: optionalHttpUrlSchema.optional(),
  status: z.enum(JOB_STATUS_VALUES).optional().default('APPLIED'),
  appliedDate: requiredDateSchema.optional(),
  location: optionalNullableString(150).optional(),
  salary: optionalNullableString(150).optional(),
  notes: optionalNullableString(5000).optional(),
  contactId: optionalNullableString(100).optional(),
  resumeId: optionalNullableString(100).optional(),
});

export type CreateEnquiryInput = z.infer<typeof createEnquirySchema>;
export type UpdateEnquiryInput = z.infer<typeof updateEnquirySchema>;
export type ListEnquiriesQuery = z.infer<typeof listEnquiriesQuerySchema>;
export type ConvertEnquiryInput = z.infer<typeof convertEnquirySchema>;
