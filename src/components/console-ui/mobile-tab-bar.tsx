'use client';

import React, { useEffect, useState } from 'react';

export interface MobileTabItem {
  id: string;
  label: string;
  shortLabel?: string;
  subtitle?: string;
  badge?: number | null;
}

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
                  {(item.shortLabel || item.label).slice(0, 2).toUpperCase()}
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
