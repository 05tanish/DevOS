import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Command } from 'cmdk';
import { Plus, Search, Sparkles } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { usePwaStore } from '../../stores/pwaStore';
import { useUIStore } from '../../stores/uiStore';
import { WORKSPACE_SECTIONS } from './workspaceNavigation';

export function CommandPalette() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { openAssistant } = usePwaStore();
  const { commandPaletteOpen, closeCommandPalette, openCommandPalette } = useUIStore();
  const [search, setSearch] = useState('');

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'k' || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      if (commandPaletteOpen) closeCommandPalette();
      else openCommandPalette();
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [commandPaletteOpen, closeCommandPalette, openCommandPalette]);

  if (!commandPaletteOpen) return null;

  const runCommand = (action: () => void) => {
    action();
    closeCommandPalette();
    setSearch('');
  };

  const visibleSections = WORKSPACE_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) =>
      item.path !== '/captures' && item.path !== '/life' && (!item.adminOnly || user?.role === 'ADMIN')
    ),
  })).filter((section) => section.items.length > 0);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-start justify-center px-4 pt-[min(15vh,7rem)]"
      onClick={closeCommandPalette}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search DevOS"
        className="w-full max-w-lg bg-card border border-border rounded-xl shadow-2xl overflow-hidden"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            closeCommandPalette();
          }
        }}
      >
        <Command className="flex flex-col max-h-[min(70vh,35rem)]">
          <div className="flex items-center border-b border-border px-3">
            <Search className="w-4 h-4 text-muted-foreground shrink-0 mr-2" aria-hidden="true" />
            <Command.Input
              autoFocus
              aria-label="Search modules and actions"
              placeholder="Search modules and actions…"
              value={search}
              onValueChange={setSearch}
              className="flex h-12 w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 text-foreground"
            />
            <kbd className="hidden sm:inline-flex shrink-0 px-1.5 py-0.5 rounded border border-border bg-background text-[10px] font-mono text-muted-foreground">ESC</kbd>
          </div>

          <Command.List className="overflow-y-auto p-2">
            <Command.Empty className="py-8 text-center text-sm text-muted-foreground">
              No matching modules or actions.
            </Command.Empty>

            <Command.Group heading="Quick actions" className="text-xs font-semibold text-muted-foreground px-2 py-1">
              <Command.Item
                value="new task planner"
                onSelect={() => runCommand(() => navigate('/planner?action=new'))}
                className="flex items-center gap-2 px-3 py-2.5 rounded-md text-sm text-foreground cursor-pointer transition-colors data-[selected=true]:bg-secondary"
              >
                <Plus className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                <span>New task</span>
              </Command.Item>
              <Command.Item
                value="assistant ai help"
                onSelect={() => runCommand(openAssistant)}
                className="flex items-center gap-2 px-3 py-2.5 rounded-md text-sm text-foreground cursor-pointer transition-colors data-[selected=true]:bg-secondary"
              >
                <Sparkles className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                <span>Open assistant</span>
              </Command.Item>
            </Command.Group>

            {visibleSections.map((section) => (
              <Command.Group key={section.title} heading={section.title} className="text-xs font-semibold text-muted-foreground px-2 py-1">
                {section.items.map(({ label, description, path, Icon }) => (
                  <Command.Item
                    key={path}
                    value={`${label} ${description}`}
                    onSelect={() => runCommand(() => navigate(path))}
                    className="flex items-center gap-2 px-3 py-2.5 rounded-md text-sm text-foreground cursor-pointer transition-colors data-[selected=true]:bg-secondary"
                  >
                    <Icon className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            ))}
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
