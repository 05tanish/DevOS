import type { ElementType } from 'react';
import {
  BookMarked,
  CalendarCheck,
  FileText,
  HeartPulse,
  History,
  LayoutDashboard,
  Library,
  ListOrdered,
  Settings,
  Sparkles,
} from 'lucide-react';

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
    title: 'Your day',
    items: [
      { label: 'Home', description: 'Your day at a glance', path: '/', Icon: LayoutDashboard },
      { label: 'Planner', description: 'Tasks, deadlines, and progress', path: '/planner', Icon: CalendarCheck },
      { label: 'Priority', description: 'Goals and focused work', path: '/priority', Icon: ListOrdered },
      { label: 'Captures', description: 'Saved items and scans', path: '/captures', Icon: History },
    ],
  },
  {
    title: 'Personal library',
    items: [
      { label: 'Notes', description: 'Your notes and ideas', path: '/notes', Icon: FileText },
      { label: 'Resources', description: 'Saved links and references', path: '/resources', Icon: BookMarked },
      { label: 'Books', description: 'Reading list and progress', path: '/books', Icon: Library },
    ],
  },
  {
    title: 'Job autofill',
    items: [
      { label: 'Autofill Assistant', description: 'Application profile, Q&As, and resumes', path: '/autofill', Icon: Sparkles },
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
