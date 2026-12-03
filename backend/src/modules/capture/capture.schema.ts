import { z } from 'zod';

export const CaptureCategorySchema = z.enum(['AUTO', 'JOB', 'DSA', 'NOTE', 'TASK', 'DOCUMENT']);
export type CaptureCategoryInput = z.infer<typeof CaptureCategorySchema>;

export const DocumentClassificationSchema = z.enum([
  'RESUME',
  'CERTIFICATE',
  'REFERENCE',
  'STUDY_MATERIAL',
  'GENERAL',
]);

export const ExtractedJobSchema = z.object({
  company: z.string().max(200).nullable().default(null),
  role: z.string().max(200).nullable().default(null),
  description: z.string().max(6000).nullable().default(null),
  location: z.string().max(200).nullable().default(null),
  workMode: z.enum(['REMOTE', 'HYBRID', 'ONSITE', 'UNKNOWN']).nullable().default(null),
  salary: z.string().max(200).nullable().default(null),
  skills: z.array(z.string().max(80)).max(30).default([]),
  experienceRequirements: z.string().max(500).nullable().default(null),
  applicationUrl: z.string().max(500).nullable().default(null),
  deadline: z.string().max(100).nullable().default(null),
});

export const ExtractedDsaSchema = z.object({
  problemTitle: z.string().max(250).nullable().default(null),
  problemStatement: z.string().max(6000).nullable().default(null),
  platform: z.enum(['LEETCODE', 'GFG', 'CODEFORCES', 'CODECHEF', 'HACKERRANK']).nullable().default(null),
  topic: z.string().max(100).nullable().default(null),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).nullable().default(null),
  sourceUrl: z.string().max(500).nullable().default(null),
  notes: z.string().max(4000).nullable().default(null),
});

export const ExtractedNoteSchema = z.object({
  title: z.string().max(200).nullable().default(null),
  content: z.string().max(12000).default(''),
  category: z.string().max(100).nullable().default(null),
  tags: z.array(z.string().max(50)).max(15).default([]),
});

export const ExtractedTaskSchema = z.object({
  title: z.string().max(200).nullable().default(null),
  description: z.string().max(2000).nullable().default(null),
  dueDate: z.string().max(60).nullable().default(null),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).default('MEDIUM'),
  projectName: z.string().max(150).nullable().default(null),
});

export const ExtractedDocumentSchema = z.object({
  title: z.string().max(200).nullable().default(null),
  classification: DocumentClassificationSchema.default('GENERAL'),
  summary: z.string().max(4000).nullable().default(null),
  tags: z.array(z.string().max(50)).max(15).default([]),
});

export const ExtractionEnvelopeSchema = z.object({
  detectedCategory: z.enum(['JOB', 'DSA', 'NOTE', 'TASK', 'DOCUMENT']),
  confidence: z.number().min(0).max(1).default(0.75),
  title: z.string().max(200).nullable().default(null),
  summary: z.string().max(500).nullable().default(null),
  job: ExtractedJobSchema.optional(),
  dsa: ExtractedDsaSchema.optional(),
  note: ExtractedNoteSchema.optional(),
  task: ExtractedTaskSchema.optional(),
  document: ExtractedDocumentSchema.optional(),
});

export type ExtractionEnvelope = z.infer<typeof ExtractionEnvelopeSchema>;

export const ConfirmCaptureSaveSchema = z.discriminatedUnion('targetType', [
  z.object({
    targetType: z.literal('JOB'),
    company: z.string().trim().min(1, 'Company is required').max(200),
    role: z.string().trim().min(1, 'Role is required').max(200),
    description: z.string().max(8000).optional().nullable(),
    location: z.string().max(200).optional().nullable(),
    workMode: z.string().max(50).optional().nullable(),
    salary: z.string().max(200).optional().nullable(),
    skills: z.array(z.string().max(80)).max(30).optional().default([]),
    experienceRequirements: z.string().max(500).optional().nullable(),
    applicationUrl: z.string().max(500).optional().nullable(),
    deadline: z.string().max(100).optional().nullable(),
  }),
  z.object({
    targetType: z.literal('DSA'),
    problemTitle: z.string().trim().min(1, 'Problem title is required').max(250),
    problemStatement: z.string().max(8000).optional().nullable(),
    platform: z.enum(['LEETCODE', 'GFG', 'CODEFORCES', 'CODECHEF', 'HACKERRANK']).default('LEETCODE'),
    difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).default('MEDIUM'),
    topic: z.enum([
      'ARRAYS', 'STRINGS', 'HASHING', 'LINKED_LIST', 'STACK', 'QUEUE',
      'TREE', 'BST', 'HEAP', 'GRAPH', 'DP', 'GREEDY', 'BACKTRACKING',
      'TRIE', 'SEGMENT_TREE', 'BINARY_SEARCH', 'SLIDING_WINDOW', 'TWO_POINTERS',
    ]).optional().default('ARRAYS'),
    sourceUrl: z.string().max(500).optional().nullable(),
    notes: z.string().max(6000).optional().nullable(),
  }),
  z.object({
    targetType: z.literal('NOTE'),
    title: z.string().trim().min(1, 'Note title is required').max(200),
    content: z.string().max(20000).default(''),
    category: z.string().max(100).optional().nullable(),
    tags: z.array(z.string().max(50)).max(15).optional().default([]),
  }),
  z.object({
    targetType: z.literal('TASK'),
    title: z.string().trim().min(1, 'Task title is required').max(200),
    description: z.string().max(3000).optional().nullable(),
    dueDate: z.string().max(60).optional().nullable(),
    priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
    category: z.string().max(100).optional().nullable(),
  }),
  z.object({
    targetType: z.literal('DOCUMENT'),
    title: z.string().trim().min(1, 'Document title is required').max(200),
    classification: DocumentClassificationSchema.default('GENERAL'),
    summary: z.string().max(4000).optional().nullable(),
    tags: z.array(z.string().max(50)).max(15).optional().default([]),
  }),
]);

export type ConfirmCaptureSaveInput = z.infer<typeof ConfirmCaptureSaveSchema>;
