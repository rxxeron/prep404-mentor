'use client';

import React, { useEffect, useState } from 'react';

export interface MobileTabItem {
  id: string;
  label: string;
  shortLabel?: string;
  subtitle?: string;
  badge?: number | null;
  icon?: keyof typeof TAB_ICONS;
}

/** Outline icons (24×24 paths) for the bottom bar, so no icon package is needed. */
export const TAB_ICONS = {
  inbox: 'M3 13h5l2 3h4l2-3h5M3 13l3-8h12l3 8v6H3z',
  chat: 'M4 5h16v11H9l-5 4z',
  check: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6',
  archive: 'M3 4h18v4H3zM5 8v12h14V8M10 12h4',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  people: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7M18 14.5a7 7 0 0 1 4 6.5',
  pencil: 'M4 20h4L20 8l-4-4L4 16zM14 6l4 4',
  building: 'M3 10l9-6 9 6M5 10v9M10 10v9M14 10v9M19 10v9M3 20h18',
  paper: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7',
  calendar: 'M4 6h16v15H4zM4 10h16M8 3v4M16 3v4',
  tag: 'M3 12V4h8l10 10-8 8zM7.5 8h.01',
  chart: 'M4 20h16M7 20v-7M12 20V6M17 20v-10',
} as const;

/**
 * Shared <1024px bottom bar for tab-driven consoles (Staff & Mentor).
 * Shows up to 4 primary tabs + More drawer when more than 4 tabs exist.
 */
export function ConsoleMobileTabBar({
  activeId,
  items,
  onSelect,
}: {
  activeId: string;
  items: MobileTabItem[];
  onSelect: (id: string) => void;
}) {
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moreOpen]);

  const hasOverflow = items.length > 4;
  const primary = hasOverflow ? items.slice(0, 4) : items;
  const moreIsActive = hasOverflow && !primary.some((i) => i.id === activeId);

  return (
    <>
      {moreOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="All workspace sections"
          className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50 lg:hidden"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="max-h-[75vh] overflow-y-auto rounded-t-3xl border-t border-white/[0.1] bg-[#2E1426] p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#E5DCE2]">Workspace</span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="min-h-11 rounded-xl border border-white/15 px-3 text-xs font-semibold text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                Close
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {items.map((item) => {
                const active = item.id === activeId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelect(item.id);
                      setMoreOpen(false);
                    }}
                    className={`flex min-h-12 flex-col items-start rounded-xl px-3.5 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
                      active ? 'bg-[#FF7A36] text-white' : 'bg-white/[0.06] text-[#F5EEF3] hover:bg-white/[0.12]'
                    }`}
                  >
                    <span className="text-xs font-bold">{item.label}</span>
                    {item.subtitle && (
                      <span className={`text-[10px] ${active ? 'text-[#FFF4ED]' : 'text-[#C4B5C0]'}`}>
                        {item.subtitle}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <nav
        aria-label="Mobile workspace navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E2DED8] bg-white/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-white/[0.08] dark:bg-[#111827]/95 lg:hidden"
      >
        <div
          className={`mx-auto grid max-w-lg gap-1 py-1.5 ${
            hasOverflow ? 'grid-cols-5' : items.length === 3 ? 'grid-cols-3' : items.length === 2 ? 'grid-cols-2' : 'grid-cols-4'
          }`}
        >
          {primary.map((item) => {
            const active = item.id === activeId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item.id)}
                className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
                  active ? 'text-[#542747] dark:text-[#FDBA74]' : 'text-[#5C5650] dark:text-slate-300'
                }`}
              >
                <span
                  className={`relative flex h-7 min-w-10 items-center justify-center rounded-full px-2 text-xs font-bold ${
                    active ? 'bg-[#FFF4ED] text-[#C2410C] dark:bg-[#FF7A36]/20 dark:text-[#FDBA74]' : ''
                  }`}
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={TAB_ICONS[item.icon ?? 'list']} />
                  </svg>
                  {item.badge != null && item.badge > 0 && (
                    <span className="absolute -right-1 -top-1 rounded-full bg-[#FF7A36] px-1 text-[9px] font-bold text-white">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </span>
                <span className="max-w-full truncate">{item.shortLabel || item.label.split(' ')[0]}</span>
              </button>
            );
          })}
          {hasOverflow && (
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-expanded={moreOpen}
              className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
                moreOpen || moreIsActive ? 'text-[#542747] dark:text-[#FDBA74]' : 'text-[#5C5650] dark:text-slate-300'
              }`}
            >
              <span
                className={`flex h-7 w-10 items-center justify-center rounded-full text-base leading-none ${
                  moreOpen || moreIsActive ? 'bg-[#FFF4ED] text-[#C2410C] dark:bg-[#FF7A36]/20 dark:text-[#FDBA74]' : ''
                }`}
              >
                •••
              </span>
              <span>More</span>
            </button>
          )}
        </div>
      </nav>
    </>
  );
}
