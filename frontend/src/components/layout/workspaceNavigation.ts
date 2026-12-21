import type { ElementType } from 'react';
import {
  BookMarked,
  Briefcase,
  CalendarCheck,
  Code2,
  FileText,
  FolderKanban,
  HeartPulse,
  History,
  LayoutDashboard,
  Library,
  Lightbulb,
  ListOrdered,
  Settings,
  Sparkles,
  Trophy,
  UserPlus,
} from 'lucide-react';
import { Github } from '../ui/BrandIcons';

export interface WorkspaceRouteItem {
  label: string;
  description: string;
  path: string;
  Icon: ElementType;
  adminOnly?: boolean;
}

export interface WorkspaceSection {
  title: string;
  items: WorkspaceRouteItem[];
}

export const WORKSPACE_SECTIONS: WorkspaceSection[] = [
  {
    title: 'Daily execution',
    items: [
      { label: 'Home', description: 'Your day at a glance', path: '/', Icon: LayoutDashboard },
      { label: 'Planner', description: 'Tasks, deadlines, and progress', path: '/planner', Icon: CalendarCheck },
      { label: 'Priority', description: 'Goals and focused work', path: '/priority', Icon: ListOrdered },
      { label: 'Captures', description: 'Saved items and scans', path: '/captures', Icon: History },
    ],
  },
  {
    title: 'Career & practice',
    items: [
      { label: 'Job Tracker', description: 'Applications, campus track, and resumes', path: '/jobs', Icon: Briefcase },
      { label: 'Autofill Assistant', description: 'Application profile, Q&As, and resumes', path: '/autofill', Icon: Sparkles },
      { label: 'DSA Tracker', description: 'Problems and review schedule', path: '/dsa', Icon: Code2 },
      { label: 'DSA Concepts', description: 'Patterns and concepts', path: '/dsa-concepts', Icon: Lightbulb },
      { label: 'Contacts', description: 'Recruiters and connections', path: '/contacts', Icon: UserPlus },
    ],
  },
  {
    title: 'Knowledge & projects',
    items: [
      { label: 'Projects', description: 'Milestones and build progress', path: '/projects', Icon: FolderKanban },
      { label: 'Notes', description: 'Your notes and ideas', path: '/notes', Icon: FileText },
      { label: 'Resources', description: 'Saved links and references', path: '/resources', Icon: BookMarked },
      { label: 'Books', description: 'Reading list and progress', path: '/books', Icon: Library },
      { label: 'GitHub', description: 'Commits and coding activity', path: '/github', Icon: Github },
      { label: 'Hackathons', description: 'Events and submissions', path: '/hackathons', Icon: Trophy },
    ],
  },
  {
    title: 'Wellbeing',
    items: [
      { label: 'Life', description: 'Health and daily routines', path: '/life', Icon: HeartPulse },
    ],
  },
  {
    title: 'Account',
    items: [
      { label: 'Settings', description: 'Profile, notifications, and security', path: '/settings', Icon: Settings },
    ],
  },
];

export const WORKSPACE_ROUTES = WORKSPACE_SECTIONS.flatMap((section) => section.items);

export function getWorkspaceRoute(path: string) {
  return WORKSPACE_ROUTES.find((item) => item.path === path);
}
