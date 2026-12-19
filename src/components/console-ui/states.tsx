'use client';

import React, { useEffect } from 'react';
import { ConsoleButton } from './primitives';

export function LoadingRows({ count = 4 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className="divide-y divide-[#E2DED8] rounded-2xl border border-[#E2DED8] bg-white dark:divide-white/[0.06] dark:border-white/[0.08] dark:bg-[#1F2937]"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="flex items-center justify-between gap-4 px-5 py-4">
          <div className="flex flex-1 items-center gap-3">
            <div className="h-8 w-8 shrink-0 animate-pulse rounded-full bg-[#EFECE6] dark:bg-white/[0.08]" />
            <div className="flex-1 space-y-2">
              <div className="h-3 w-48 animate-pulse rounded bg-[#EFECE6] dark:bg-white/[0.08]" />
              <div className="h-2.5 w-72 max-w-full animate-pulse rounded bg-[#F5F2EC] dark:bg-white/[0.05]" />
            </div>
          </div>
          <div className="h-8 w-20 animate-pulse rounded-xl bg-[#EFECE6] dark:bg-white/[0.08]" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E2DED8] bg-white px-6 py-10 text-center dark:border-white/[0.08] dark:bg-[#1F2937]">
      <div
        aria-hidden="true"
        className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#FFF4ED] text-lg text-[#C2410C] dark:bg-[#FF7A36]/15 dark:text-[#FDBA74]"
      >
        ✓
      </div>
      <h3 className="text-sm font-bold text-[#1A1715] dark:text-white">{title}</h3>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#5C5650] dark:text-slate-400">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load data',
  description,
  onRetry,
}: {
  title?: string;
  description: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-2xl border border-rose-200 bg-rose-50/60 px-6 py-10 text-center dark:border-rose-400/25 dark:bg-rose-400/10"
    >
      <div
        aria-hidden="true"
        className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-rose-100 text-base font-bold text-rose-700 dark:bg-rose-400/20 dark:text-rose-200"
      >
        !
      </div>
      <h3 className="text-sm font-bold text-rose-900 dark:text-rose-100">{title}</h3>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-rose-800/80 dark:text-rose-200">{description}</p>
      {onRetry && (
        <div className="mt-4">
          <ConsoleButton variant="secondary" onClick={onRetry}>
            Try again
          </ConsoleButton>
        </div>
      )}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="console-confirm-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
    >
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-[#E2DED8] bg-white p-6 shadow-xl dark:border-white/[0.1] dark:bg-[#1F2937]">
        <h3 id="console-confirm-title" className="text-base font-extrabold text-[#1A1715] dark:text-white">
          {title}
        </h3>
        <p className="text-xs leading-relaxed text-[#5C5650] dark:text-slate-300">{description}</p>
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <ConsoleButton variant="ghost" disabled={busy} onClick={onCancel}>
            {cancelLabel}
          </ConsoleButton>
          <ConsoleButton
            variant={danger ? 'danger' : 'primary'}
            loading={busy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </ConsoleButton>
        </div>
      </div>
    </div>
  );
}

export function NoAccessState({
  sectionLabel,
  userName,
  roleLabel,
  primaryActionLabel,
  onPrimaryAction,
  onSignOut,
}: {
  sectionLabel: string;
  userName: string;
  roleLabel: string;
  primaryActionLabel: string;
  onPrimaryAction: () => void;
  onSignOut?: () => void;
}) {
  return (
    <div className="mx-auto max-w-md rounded-2xl border border-[#E2DED8] bg-white p-6 dark:border-white/[0.08] dark:bg-[#1F2937]">
      <h2 className="text-base font-extrabold text-[#1A1715] dark:text-white">
        {sectionLabel} isn&apos;t part of your role
      </h2>
      <p className="mt-1.5 text-xs leading-relaxed text-[#5C5650] dark:text-slate-300">
        You&apos;re signed in as <strong>{userName}</strong> ({roleLabel}). Ask a super admin to add this module to your permissions, or return to your workspace.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <ConsoleButton variant="primary" onClick={onPrimaryAction}>
          {primaryActionLabel}
        </ConsoleButton>
        {onSignOut && (
          <ConsoleButton variant="ghost" onClick={onSignOut}>
            Sign out
          </ConsoleButton>
        )}
      </div>
    </div>
  );
}
