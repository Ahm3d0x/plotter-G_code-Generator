import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Settings2 } from 'lucide-react';
import type { PenProfile } from '../types/plotter';

interface ProfileSwitcherProps {
  profiles: PenProfile[];
  activeProfile: PenProfile;
  onSelectProfile: (id: string) => void;
  onCreateProfile: (name: string) => void;
  onOpenManager: () => void;
}

export const ProfileSwitcher: React.FC<ProfileSwitcherProps> = ({
  profiles,
  activeProfile,
  onSelectProfile,
  onCreateProfile,
  onOpenManager,
}) => {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
        setCreating(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setCreating(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreateProfile(trimmed);
    setNewName('');
    setCreating(false);
    setOpen(false);
  };

  return (
    <div ref={wrapRef} className="relative min-w-0 max-w-full">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`تبديل البروفايل، الحالي: ${activeProfile.name}`}
        className="inline-flex w-full max-w-[230px] min-w-0 items-center gap-2 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-900 transition-colors hover:border-slate-300 hover:bg-white cursor-pointer min-h-[36px] md:w-auto md:px-3 md:text-sm"
      >
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: activeProfile.color }}
          aria-hidden="true"
        />
        <span className="truncate">{activeProfile.name}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="قائمة البروفايلات"
          className="absolute right-0 top-full z-40 mt-2 w-72 max-w-[calc(100vw-24px)] rounded-xl border border-slate-200 bg-white p-2 shadow-lg md:right-0 md:left-auto"
        >
          <div className="px-2.5 py-1.5 text-xs font-medium text-slate-500">
            بروفايلات الأقلام المحفوظة ({profiles.length})
          </div>
          <div className="max-h-60 space-y-0.5 overflow-y-auto">
            {profiles.map((p) => {
              const isActive = p.id === activeProfile.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  onClick={() => {
                    onSelectProfile(p.id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-right text-sm transition-colors cursor-pointer min-h-[42px] ${
                    isActive
                      ? 'bg-blue-50 font-semibold text-blue-800'
                      : 'text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: p.color }}
                    aria-hidden="true"
                  />
                  <span className="flex-1 truncate">
                    <span className="block truncate">{p.name}</span>
                    <span className="block text-[11px] font-normal text-slate-500">
                      سن <bdi className="font-mono tabular-nums">{p.settings.pen || '0.5'}</bdi> مم · ضغط{' '}
                      <bdi className="font-mono tabular-nums">{p.settings.press || '0.9'}</bdi> · سرعة{' '}
                      <bdi className="font-mono tabular-nums">{p.settings.vd || '50'}</bdi>
                    </span>
                  </span>
                  {isActive && <Check className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          <div className="mt-2 border-t border-slate-100 pt-2">
            {creating ? (
              <form onSubmit={handleCreate} className="flex items-center gap-1.5 px-1">
                <input
                  type="text"
                  autoFocus
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="اسم القلم أو البروفايل"
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 cursor-pointer shrink-0"
                >
                  حفظ
                </button>
              </form>
            ) : (
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setCreating(true)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-200 cursor-pointer min-h-[38px]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>بروفايل جديد</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenManager();
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[38px]"
                >
                  <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>إدارة البروفايلات</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
