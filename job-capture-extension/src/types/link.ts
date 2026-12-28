export type LinkCategory =
  | 'GITHUB'
  | 'JOB_OPPORTUNITY'
  | 'ARTICLE'
  | 'DOCUMENTATION'
  | 'AI_TOOL'
  | 'DEV_TOOL'
  | 'LEARNING_RESOURCE'
  | 'COURSE'
  | 'RESEARCH_PAPER'
  | 'PRODUCT'
  | 'EVENT_HACKATHON'
  | 'PROFILE'
  | 'COMPANY'
  | 'VIDEO'
  | 'CAREER_ADVICE'
  | 'BOOKMARK'
  | 'OTHER';

export type ConfidenceBand = 'high' | 'medium' | 'low';

export type OpportunityKind =
  | 'direct_listing'
  | 'social_opportunity'
  | 'recruiter_post'
  | 'referral'
  | 'internship_announcement'
  | 'career_page'
  | 'career_advice'
  | 'not_job';

export type DevosResourceType =
  | 'YOUTUBE'
  | 'WEBSITE'
  | 'PDF'
  | 'IMAGE'
  | 'COURSE'
  | 'PLAYLIST'
  | 'BLOG'
  | 'DOCUMENTATION'
  | 'CHEAT_SHEET';

export type JobTrackStatus =
  | 'SAVED_OPPORTUNITY'
  | 'WISHLIST'
  | 'APPLIED'
  | 'INTERVIEW'
  | 'OFFER'
  | 'REJECTED'
  | 'EXPIRED';

export interface GitHubMeta {
  subType: 'Repository' | 'Issue' | 'Pull Request' | 'Discussion' | 'Profile' | 'Project';
  owner: string;
  repoName: string | null;
  primaryLanguage: string | null;
  stars: string | null;
  issueOrPrTitle: string | null;
}

export interface JobOpportunityMeta {
  title: string | null;
  company: string | null;
  location: string | null;
  workMode: 'Remote' | 'Hybrid' | 'On-site' | null;
  jobType: 'Internship' | 'Full-time' | 'Part-time' | 'Contract' | null;
  experience: string | null;
  skills: string[];
  applicationUrl: string | null;
  deadline: string | null;
  postedAt: string | null;
  postedTime: string | null;
  postPublishedAt: string | null;
  source: string;
  authorName: string | null;
  instructions: string | null;
}

export interface PostingAgeInfo {
  label: string;
  daysOld: number | null;
  isOld: boolean;
  isExpired: boolean;
  warning: string | null;
  timezone: string;
}

export interface PageInspectionInput {
  url: string;
  canonicalLink?: string | null;
  title?: string | null;
  h1?: string | null;
  ogTitle?: string | null;
  ogDescription?: string | null;
  ogType?: string | null;
  ogSiteName?: string | null;
  ogUrl?: string | null;
  metaDescription?: string | null;
  author?: string | null;
  publishedTime?: string | null;
  modifiedTime?: string | null;
  jsonLdList?: Array<Record<string, any>>;
  githubDom?: {
    stars?: string | null;
    language?: string | null;
    about?: string | null;
    issueOrPrTitle?: string | null;
  };
  socialDom?: {
    platform?: 'linkedin' | 'x';
    isFeedPost?: boolean;
    postText?: string | null;
    authorName?: string | null;
    authorHeadline?: string | null;
    relativeTime?: string | null;
    datetimeAttr?: string | null;
    externalLinks?: string[];
  };
  jobDom?: {
    title?: string | null;
    company?: string | null;
    location?: string | null;
    employmentType?: string | null;
    description?: string | null;
    postedText?: string | null;
    deadlineText?: string | null;
    hasApplyButton?: boolean;
  };
  visibleTextSnippet?: string | null;
}

export interface ClassifiedLinkResult {
  originalUrl: string;
  canonicalUrl: string;
  domain: string;
  title: string;
  description: string;
  category: LinkCategory;
  subcategory: string;
  confidence: number;
  confidenceBand: ConfidenceBand;
  recommendedResourceType: DevosResourceType;
  signals: string[];
  suggestedTags: string[];
  isJobOpportunity: boolean;
  opportunityKind: OpportunityKind | null;
  github: GitHubMeta | null;
  job: JobOpportunityMeta | null;
  postingAge: PostingAgeInfo;
  extractedAt: string;
}

export interface SavedLinkMeta {
  resourceId: string;
  originalUrl: string;
  canonicalUrl: string;
  domain: string;
  category: LinkCategory;
  subcategory: string;
  confidence: number;
  extractedMetadata?: Record<string, unknown>;
  userStatus?: string;
  savedAt: string;
}

export interface JobReminderMeta {
  taskId: string;
  jobId: string;
  jobTitle: string;
  company: string;
  remindAt: string;
  timezone: string;
  preset: string;
  status: 'PENDING' | 'DONE';
}

export interface ExtensionPreferences {
  defaultReminderPreset: 'today' | 'tomorrow' | '3days' | '7days' | 'none';
  aiClassificationConsent: boolean;
  browserNotifications: boolean;
  duplicateCheck: boolean;
}

export const CATEGORY_LABELS: Record<LinkCategory, string> = {
  GITHUB: 'GitHub',
  JOB_OPPORTUNITY: 'Job Opportunity',
  ARTICLE: 'Articles & Blogs',
  DOCUMENTATION: 'Technical Docs',
  AI_TOOL: 'AI Tools',
  DEV_TOOL: 'Developer Tools',
  LEARNING_RESOURCE: 'Learning Resources',
  COURSE: 'Courses',
  RESEARCH_PAPER: 'Research Papers',
  PRODUCT: 'Products',
  EVENT_HACKATHON: 'Events & Hackathons',
  PROFILE: 'People & Profiles',
  COMPANY: 'Companies',
  VIDEO: 'Videos',
  CAREER_ADVICE: 'Career Advice',
  BOOKMARK: 'General Bookmarks',
  OTHER: 'Other',
};
