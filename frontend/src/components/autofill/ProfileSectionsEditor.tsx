import { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';
import { Label } from '../ui/label';
import type {
  ApplicationProfilePayload,
  CertificationEntry,
  CustomFieldEntry,
  EducationEntry,
  ExperienceEntry,
  LanguageEntry,
  ProjectEntry,
} from '../../types/autofill';

interface Props {
  profile: ApplicationProfilePayload;
  onChange: (next: ApplicationProfilePayload) => void;
}

function makeId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  type?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <Input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="bg-background/80 h-9 text-sm"
      />
    </div>
  );
}

export function ProfileSectionsEditor({ profile, onChange }: Props) {
  const [skillInput, setSkillInput] = useState('');

  const updateGroup = <K extends keyof ApplicationProfilePayload>(
    key: K,
    value: ApplicationProfilePayload[K]
  ) => {
    onChange({ ...profile, [key]: value });
  };

  const addSkillsFromInput = () => {
    const items = skillInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!items.length) return;
    const set = new Set(profile.skills);
    items.forEach((s) => {
      if (set.size < 150) set.add(s);
    });
    updateGroup('skills', Array.from(set));
    setSkillInput('');
  };

  const addEducation = () => {
    const entry: EducationEntry = {
      id: makeId('edu'),
      institution: '',
      degree: '',
      fieldOfStudy: '',
      startDate: '',
      endDate: '',
      graduationYear: '',
      gpa: '',
      coursework: '',
      current: false,
    };
    updateGroup('education', [...profile.education, entry]);
  };

  const addExperience = () => {
    const entry: ExperienceEntry = {
      id: makeId('exp'),
      company: '',
      title: '',
      location: '',
      employmentType: 'Full-time',
      startDate: '',
      endDate: '',
      current: false,
      summary: '',
      highlights: [],
    };
    updateGroup('experience', [...profile.experience, entry]);
  };

  const addProject = () => {
    const entry: ProjectEntry = {
      id: makeId('proj'),
      name: '',
      role: '',
      url: '',
      techStack: [],
      summary: '',
      highlights: [],
    };
    updateGroup('projects', [...profile.projects, entry]);
  };

  const addCertification = () => {
    const entry: CertificationEntry = {
      id: makeId('cert'),
      name: '',
      issuer: '',
      issueDate: '',
      expiryDate: '',
      credentialId: '',
      credentialUrl: '',
    };
    updateGroup('certifications', [...profile.certifications, entry]);
  };

  const addLanguage = () => {
    const entry: LanguageEntry = {
      id: makeId('lang'),
      language: '',
      proficiency: 'Fluent',
    };
    updateGroup('languages', [...profile.languages, entry]);
  };

  const addCustomField = () => {
    const entry: CustomFieldEntry = {
      id: makeId('cf'),
      key: `custom_field_${profile.customFields.length + 1}`,
      label: '',
      value: '',
      group: 'General',
    };
    updateGroup('customFields', [...profile.customFields, entry]);
  };

  return (
    <div className="space-y-6">
      {/* Personal Information */}
      <section className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Personal Identity</h3>
          <p className="text-xs text-muted-foreground">Core identity fields used across all portals.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <Field
            label="First / Given Name"
            value={profile.personal.firstName}
            onChange={(v) => updateGroup('personal', { ...profile.personal, firstName: v })}
            placeholder="Alex"
          />
          <Field
            label="Middle Name"
            value={profile.personal.middleName}
            onChange={(v) => updateGroup('personal', { ...profile.personal, middleName: v })}
          />
          <Field
            label="Last / Family Name"
            value={profile.personal.lastName}
            onChange={(v) => updateGroup('personal', { ...profile.personal, lastName: v })}
            placeholder="Morgan"
          />
          <Field
            label="Preferred Name"
            value={profile.personal.preferredName}
            onChange={(v) => updateGroup('personal', { ...profile.personal, preferredName: v })}
          />
          <Field
            label="Full Legal Name"
            value={profile.personal.fullName}
            onChange={(v) => updateGroup('personal', { ...profile.personal, fullName: v })}
            placeholder="Alex Morgan"
          />
          <Field
            label="Headline / Current Title"
            value={profile.personal.headline}
            onChange={(v) => updateGroup('personal', { ...profile.personal, headline: v })}
            placeholder="Full-Stack Software Engineer"
          />
          <Field
            label="Pronouns (Optional)"
            value={profile.personal.pronouns}
            onChange={(v) => updateGroup('personal', { ...profile.personal, pronouns: v })}
            placeholder="he/him, she/her, they/them"
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Professional Summary</Label>
          <Textarea
            rows={3}
            value={profile.personal.summary}
            onChange={(e) => updateGroup('personal', { ...profile.personal, summary: e.target.value })}
            placeholder="Concise background summary reused for cover note & intro boxes..."
            className="bg-background/80 text-sm"
          />
        </div>
      </section>

      {/* Contact & Address */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h3 className="text-sm font-semibold text-foreground">Contact Details</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Field
              label="Primary Email"
              type="email"
              value={profile.contact.email}
              onChange={(v) => updateGroup('contact', { ...profile.contact, email: v })}
              placeholder="alex@example.com"
            />
            <Field
              label="Secondary Email"
              type="email"
              value={profile.contact.secondaryEmail}
              onChange={(v) => updateGroup('contact', { ...profile.contact, secondaryEmail: v })}
            />
            <Field
              label="Country Code"
              value={profile.contact.countryCode}
              onChange={(v) => updateGroup('contact', { ...profile.contact, countryCode: v })}
              placeholder="+91 or +1"
            />
            <Field
              label="Phone Number"
              type="tel"
              value={profile.contact.phone}
              onChange={(v) => updateGroup('contact', { ...profile.contact, phone: v })}
              placeholder="9876543210"
            />
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h3 className="text-sm font-semibold text-foreground">Address & Location</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Field
              label="Address Line 1"
              value={profile.address.line1}
              onChange={(v) => updateGroup('address', { ...profile.address, line1: v })}
            />
            <Field
              label="Address Line 2"
              value={profile.address.line2}
              onChange={(v) => updateGroup('address', { ...profile.address, line2: v })}
            />
            <Field
              label="City / Current Location"
              value={profile.address.city}
              onChange={(v) => updateGroup('address', { ...profile.address, city: v })}
              placeholder="Bengaluru"
            />
            <Field
              label="State / Province"
              value={profile.address.state}
              onChange={(v) => updateGroup('address', { ...profile.address, state: v })}
              placeholder="Karnataka"
            />
            <Field
              label="Postal / ZIP Code"
              value={profile.address.postalCode}
              onChange={(v) => updateGroup('address', { ...profile.address, postalCode: v })}
            />
            <Field
              label="Country"
              value={profile.address.country}
              onChange={(v) => updateGroup('address', { ...profile.address, country: v })}
              placeholder="India"
            />
          </div>
        </section>
      </div>

      {/* Links & Work Authorization */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h3 className="text-sm font-semibold text-foreground">Profile Links</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Field
              label="LinkedIn URL"
              type="url"
              value={profile.links.linkedinUrl}
              onChange={(v) => updateGroup('links', { ...profile.links, linkedinUrl: v })}
              placeholder="https://linkedin.com/in/username"
            />
            <Field
              label="GitHub URL"
              type="url"
              value={profile.links.githubUrl}
              onChange={(v) => updateGroup('links', { ...profile.links, githubUrl: v })}
              placeholder="https://github.com/username"
            />
            <Field
              label="Portfolio / Website"
              type="url"
              value={profile.links.portfolioUrl}
              onChange={(v) => updateGroup('links', { ...profile.links, portfolioUrl: v })}
              placeholder="https://yourportfolio.dev"
            />
            <Field
              label="LeetCode / Competitive Profile"
              type="url"
              value={profile.links.leetcodeUrl}
              onChange={(v) => updateGroup('links', { ...profile.links, leetcodeUrl: v })}
            />
            <Field
              label="X / Twitter URL"
              type="url"
              value={profile.links.twitterUrl}
              onChange={(v) => updateGroup('links', { ...profile.links, twitterUrl: v })}
            />
            <Field
              label="Other URL"
              type="url"
              value={profile.links.otherUrl}
              onChange={(v) => updateGroup('links', { ...profile.links, otherUrl: v })}
            />
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h3 className="text-sm font-semibold text-foreground">Work Authorization & Logistics</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Field
              label="Authorized to Work"
              value={profile.workAuthorization.authorizedToWork}
              onChange={(v) =>
                updateGroup('workAuthorization', { ...profile.workAuthorization, authorizedToWork: v })
              }
              placeholder="Yes"
            />
            <Field
              label="Requires Visa Sponsorship"
              value={profile.workAuthorization.requiresSponsorship}
              onChange={(v) =>
                updateGroup('workAuthorization', { ...profile.workAuthorization, requiresSponsorship: v })
              }
              placeholder="No"
            />
            <Field
              label="Visa / Citizenship Status"
              value={profile.workAuthorization.visaStatus}
              onChange={(v) =>
                updateGroup('workAuthorization', { ...profile.workAuthorization, visaStatus: v })
              }
            />
            <Field
              label="Willing to Relocate"
              value={profile.workAuthorization.willingToRelocate}
              onChange={(v) =>
                updateGroup('workAuthorization', { ...profile.workAuthorization, willingToRelocate: v })
              }
              placeholder="Yes"
            />
            <Field
              label="Notice Period"
              value={profile.workAuthorization.noticePeriod}
              onChange={(v) =>
                updateGroup('workAuthorization', { ...profile.workAuthorization, noticePeriod: v })
              }
              placeholder="Immediate / 30 days"
            />
            <Field
              label="Expected Compensation"
              value={profile.workAuthorization.expectedSalary}
              onChange={(v) =>
                updateGroup('workAuthorization', { ...profile.workAuthorization, expectedSalary: v })
              }
              placeholder="e.g. 18 LPA or 120000"
            />
            <Field
              label="Earliest Start Date"
              value={profile.workAuthorization.earliestStartDate}
              onChange={(v) =>
                updateGroup('workAuthorization', { ...profile.workAuthorization, earliestStartDate: v })
              }
              placeholder="YYYY-MM-DD or Immediate"
            />
            <Field
              label="Work Mode Preference"
              value={profile.workAuthorization.workModePreference}
              onChange={(v) =>
                updateGroup('workAuthorization', { ...profile.workAuthorization, workModePreference: v })
              }
              placeholder="Remote / Hybrid / Onsite"
            />
          </div>
        </section>
      </div>

      {/* Skills */}
      <section className="rounded-xl border border-border bg-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Skills & Technical Knowledge</h3>
            <p className="text-xs text-muted-foreground">Comma-separated skills used for multi-select tags & screening prompts.</p>
          </div>
          <span className="text-xs text-muted-foreground font-mono">{profile.skills.length}/150</span>
        </div>
        <div className="flex gap-2">
          <Input
            value={skillInput}
            onChange={(e) => setSkillInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addSkillsFromInput();
              }
            }}
            placeholder="TypeScript, React, PostgreSQL, Docker..."
            className="bg-background/80 h-9 text-sm"
          />
          <Button type="button" variant="secondary" size="sm" onClick={addSkillsFromInput}>
            Add
          </Button>
        </div>
        {profile.skills.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {profile.skills.map((skill) => (
              <span
                key={skill}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs bg-secondary text-secondary-foreground border border-border"
              >
                {skill}
                <button
                  type="button"
                  onClick={() =>
                    updateGroup(
                      'skills',
                      profile.skills.filter((s) => s !== skill)
                    )
                  }
                  aria-label={`Remove skill ${skill}`}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Education */}
      <section className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Education History</h3>
            <p className="text-xs text-muted-foreground">Primary degree first (used automatically for single-degree portals).</p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={addEducation}>
            <Plus className="w-3.5 h-3.5 mr-1.5" /> Add Education
          </Button>
        </div>
        {profile.education.length === 0 ? (
          <p className="text-xs text-muted-foreground">No education entries added yet.</p>
        ) : (
          <div className="space-y-4">
            {profile.education.map((edu, idx) => (
              <div key={edu.id} className="rounded-lg border border-border/80 bg-background/40 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">Education #{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateGroup(
                        'education',
                        profile.education.filter((e) => e.id !== edu.id)
                      )
                    }
                    className="text-xs text-destructive hover:underline inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <Field
                    label="University / Institution"
                    value={edu.institution}
                    onChange={(v) => {
                      const next = [...profile.education];
                      next[idx] = { ...edu, institution: v };
                      updateGroup('education', next);
                    }}
                  />
                  <Field
                    label="Degree"
                    value={edu.degree}
                    onChange={(v) => {
                      const next = [...profile.education];
                      next[idx] = { ...edu, degree: v };
                      updateGroup('education', next);
                    }}
                    placeholder="B.Tech / B.S."
                  />
                  <Field
                    label="Major / Field of Study"
                    value={edu.fieldOfStudy}
                    onChange={(v) => {
                      const next = [...profile.education];
                      next[idx] = { ...edu, fieldOfStudy: v };
                      updateGroup('education', next);
                    }}
                    placeholder="Computer Science"
                  />
                  <Field
                    label="Graduation Year"
                    value={edu.graduationYear}
                    onChange={(v) => {
                      const next = [...profile.education];
                      next[idx] = { ...edu, graduationYear: v };
                      updateGroup('education', next);
                    }}
                    placeholder="2026"
                  />
                  <Field
                    label="Start Date"
                    value={edu.startDate}
                    onChange={(v) => {
                      const next = [...profile.education];
                      next[idx] = { ...edu, startDate: v };
                      updateGroup('education', next);
                    }}
                    placeholder="2022-08"
                  />
                  <Field
                    label="End Date"
                    value={edu.endDate}
                    onChange={(v) => {
                      const next = [...profile.education];
                      next[idx] = { ...edu, endDate: v };
                      updateGroup('education', next);
                    }}
                    placeholder="2026-05"
                  />
                  <Field
                    label="GPA / CGPA"
                    value={edu.gpa}
                    onChange={(v) => {
                      const next = [...profile.education];
                      next[idx] = { ...edu, gpa: v };
                      updateGroup('education', next);
                    }}
                  />
                  <Field
                    label="Coursework / Honors"
                    value={edu.coursework}
                    onChange={(v) => {
                      const next = [...profile.education];
                      next[idx] = { ...edu, coursework: v };
                      updateGroup('education', next);
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Work Experience */}
      <section className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Work Experience</h3>
            <p className="text-xs text-muted-foreground">Most recent role first; also informs Current Company & Current Title fields.</p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={addExperience}>
            <Plus className="w-3.5 h-3.5 mr-1.5" /> Add Experience
          </Button>
        </div>
        {profile.experience.length === 0 ? (
          <p className="text-xs text-muted-foreground">No work experience added yet.</p>
        ) : (
          <div className="space-y-4">
            {profile.experience.map((exp, idx) => (
              <div key={exp.id} className="rounded-lg border border-border/80 bg-background/40 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">Role #{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateGroup(
                        'experience',
                        profile.experience.filter((e) => e.id !== exp.id)
                      )
                    }
                    className="text-xs text-destructive hover:underline inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <Field
                    label="Company"
                    value={exp.company}
                    onChange={(v) => {
                      const next = [...profile.experience];
                      next[idx] = { ...exp, company: v };
                      updateGroup('experience', next);
                    }}
                  />
                  <Field
                    label="Job Title"
                    value={exp.title}
                    onChange={(v) => {
                      const next = [...profile.experience];
                      next[idx] = { ...exp, title: v };
                      updateGroup('experience', next);
                    }}
                  />
                  <Field
                    label="Location"
                    value={exp.location}
                    onChange={(v) => {
                      const next = [...profile.experience];
                      next[idx] = { ...exp, location: v };
                      updateGroup('experience', next);
                    }}
                  />
                  <Field
                    label="Employment Type"
                    value={exp.employmentType}
                    onChange={(v) => {
                      const next = [...profile.experience];
                      next[idx] = { ...exp, employmentType: v };
                      updateGroup('experience', next);
                    }}
                  />
                  <Field
                    label="Start Date"
                    value={exp.startDate}
                    onChange={(v) => {
                      const next = [...profile.experience];
                      next[idx] = { ...exp, startDate: v };
                      updateGroup('experience', next);
                    }}
                    placeholder="2024-06"
                  />
                  <Field
                    label="End Date"
                    value={exp.endDate}
                    onChange={(v) => {
                      const next = [...profile.experience];
                      next[idx] = { ...exp, endDate: v };
                      updateGroup('experience', next);
                    }}
                    placeholder="Present or 2024-12"
                  />
                  <div className="flex items-end pb-1.5">
                    <label className="inline-flex items-center gap-2 text-xs text-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={exp.current}
                        onChange={(e) => {
                          const next = [...profile.experience];
                          next[idx] = { ...exp, current: e.target.checked };
                          updateGroup('experience', next);
                        }}
                      />
                      Currently working here
                    </label>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Role Summary & Impact</Label>
                  <Textarea
                    rows={2}
                    value={exp.summary}
                    onChange={(e) => {
                      const next = [...profile.experience];
                      next[idx] = { ...exp, summary: e.target.value };
                      updateGroup('experience', next);
                    }}
                    className="bg-background/80 text-sm"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Projects */}
      <section className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Projects & Achievements</h3>
            <p className="text-xs text-muted-foreground">Used for project links & grounded AI application question drafting.</p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={addProject}>
            <Plus className="w-3.5 h-3.5 mr-1.5" /> Add Project
          </Button>
        </div>
        {profile.projects.length === 0 ? (
          <p className="text-xs text-muted-foreground">No projects added yet (or click Sync from DevOS above).</p>
        ) : (
          <div className="space-y-4">
            {profile.projects.map((proj, idx) => (
              <div key={proj.id} className="rounded-lg border border-border/80 bg-background/40 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">Project #{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateGroup(
                        'projects',
                        profile.projects.filter((p) => p.id !== proj.id)
                      )
                    }
                    className="text-xs text-destructive hover:underline inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Field
                    label="Project Name"
                    value={proj.name}
                    onChange={(v) => {
                      const next = [...profile.projects];
                      next[idx] = { ...proj, name: v };
                      updateGroup('projects', next);
                    }}
                  />
                  <Field
                    label="Role"
                    value={proj.role}
                    onChange={(v) => {
                      const next = [...profile.projects];
                      next[idx] = { ...proj, role: v };
                      updateGroup('projects', next);
                    }}
                  />
                  <Field
                    label="Project / GitHub URL"
                    value={proj.url}
                    onChange={(v) => {
                      const next = [...profile.projects];
                      next[idx] = { ...proj, url: v };
                      updateGroup('projects', next);
                    }}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Summary</Label>
                  <Textarea
                    rows={2}
                    value={proj.summary}
                    onChange={(e) => {
                      const next = [...profile.projects];
                      next[idx] = { ...proj, summary: e.target.value };
                      updateGroup('projects', next);
                    }}
                    className="bg-background/80 text-sm"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Certifications & Languages */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">Certifications</h3>
            <Button type="button" variant="outline" size="sm" onClick={addCertification}>
              <Plus className="w-3.5 h-3.5 mr-1" /> Add
            </Button>
          </div>
          {profile.certifications.map((cert, idx) => (
            <div key={cert.id} className="rounded-lg border border-border/80 bg-background/40 p-3 space-y-2.5">
              <div className="flex justify-between items-center">
                <span className="text-xs text-muted-foreground">Certificate #{idx + 1}</span>
                <button
                  type="button"
                  onClick={() =>
                    updateGroup(
                      'certifications',
                      profile.certifications.filter((c) => c.id !== cert.id)
                    )
                  }
                  className="text-xs text-destructive"
                >
                  Remove
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Field
                  label="Certification Name"
                  value={cert.name}
                  onChange={(v) => {
                    const next = [...profile.certifications];
                    next[idx] = { ...cert, name: v };
                    updateGroup('certifications', next);
                  }}
                />
                <Field
                  label="Issuer"
                  value={cert.issuer}
                  onChange={(v) => {
                    const next = [...profile.certifications];
                    next[idx] = { ...cert, issuer: v };
                    updateGroup('certifications', next);
                  }}
                />
              </div>
            </div>
          ))}
        </section>

        <section className="rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">Languages</h3>
            <Button type="button" variant="outline" size="sm" onClick={addLanguage}>
              <Plus className="w-3.5 h-3.5 mr-1" /> Add
            </Button>
          </div>
          {profile.languages.map((lang, idx) => (
            <div key={lang.id} className="flex items-end gap-2">
              <div className="flex-1">
                <Field
                  label="Language"
                  value={lang.language}
                  onChange={(v) => {
                    const next = [...profile.languages];
                    next[idx] = { ...lang, language: v };
                    updateGroup('languages', next);
                  }}
                  placeholder="English"
                />
              </div>
              <div className="flex-1">
                <Field
                  label="Proficiency"
                  value={lang.proficiency}
                  onChange={(v) => {
                    const next = [...profile.languages];
                    next[idx] = { ...lang, proficiency: v };
                    updateGroup('languages', next);
                  }}
                  placeholder="Native / Fluent / Conversational"
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() =>
                  updateGroup(
                    'languages',
                    profile.languages.filter((l) => l.id !== lang.id)
                  )
                }
                aria-label="Remove language"
              >
                <Trash2 className="w-4 h-4 text-destructive" />
              </Button>
            </div>
          ))}
        </section>
      </div>

      {/* Custom Fields */}
      <section className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Custom Application Fields</h3>
            <p className="text-xs text-muted-foreground">
              Add portal-specific fields not covered above (e.g. referral_source, desired_team, citizenship).
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={addCustomField}>
            <Plus className="w-3.5 h-3.5 mr-1.5" /> Add Custom Field
          </Button>
        </div>
        {profile.customFields.length === 0 ? (
          <p className="text-xs text-muted-foreground">No custom fields defined yet.</p>
        ) : (
          <div className="space-y-3">
            {profile.customFields.map((cf, idx) => (
              <div key={cf.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end rounded-lg border border-border/80 bg-background/40 p-3">
                <div className="sm:col-span-3">
                  <Field
                    label="Field Key"
                    value={cf.key}
                    onChange={(v) => {
                      const next = [...profile.customFields];
                      next[idx] = { ...cf, key: v.replace(/[^a-zA-Z0-9_.-]/g, '_') };
                      updateGroup('customFields', next);
                    }}
                  />
                </div>
                <div className="sm:col-span-4">
                  <Field
                    label="Label"
                    value={cf.label}
                    onChange={(v) => {
                      const next = [...profile.customFields];
                      next[idx] = { ...cf, label: v };
                      updateGroup('customFields', next);
                    }}
                    placeholder="How did you hear about us?"
                  />
                </div>
                <div className="sm:col-span-4">
                  <Field
                    label="Value"
                    value={cf.value}
                    onChange={(v) => {
                      const next = [...profile.customFields];
                      next[idx] = { ...cf, value: v };
                      updateGroup('customFields', next);
                    }}
                    placeholder="Company Careers Site"
                  />
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() =>
                      updateGroup(
                        'customFields',
                        profile.customFields.filter((item) => item.id !== cf.id)
                      )
                    }
                    aria-label="Remove custom field"
                  >
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
