'use client';

import React from 'react';

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'error' | 'info' | 'brand' | 'plum' | 'teal';

const BADGE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'border-[#E2DED8] bg-[#F5F2EC] text-[#3B3632] dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200',
  success: 'border-emerald-300/60 bg-emerald-50 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200',
  warning: 'border-amber-300/60 bg-amber-50 text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200',
  error: 'border-rose-300/60 bg-rose-50 text-rose-800 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-200',
  info: 'border-sky-300/60 bg-sky-50 text-sky-800 dark:border-sky-400/30 dark:bg-sky-400/10 dark:text-sky-200',
  brand: 'border-[#FDBA74]/70 bg-[#FFF4ED] text-[#C2410C] dark:border-[#FF7A36]/35 dark:bg-[#FF7A36]/15 dark:text-[#FDBA74]',
  plum: 'border-[#542747]/30 bg-[#542747]/10 text-[#542747] dark:border-[#C084FC]/30 dark:bg-[#542747]/40 dark:text-[#F3E8FF]',
  teal: 'border-teal-300/60 bg-teal-50 text-teal-800 dark:border-teal-400/30 dark:bg-teal-400/10 dark:text-teal-200',
};

export function ConsoleBadge({
  tone = 'neutral',
  children,
  className = '',
}: {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-tight ${BADGE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

const BUTTON_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-[#FF7A36] text-white hover:bg-[#E85D14] border border-transparent',
  secondary:
    'border border-[#E2DED8] bg-white text-[#1A1715] hover:bg-[#F7F5F2] dark:border-white/[0.14] dark:bg-[#1F2937] dark:text-slate-100 dark:hover:bg-white/[0.08]',
  ghost:
    'border border-transparent bg-transparent text-[#542747] hover:bg-[#542747]/10 dark:text-slate-200 dark:hover:bg-white/[0.08]',
  danger:
    'border border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-400/35 dark:bg-rose-400/10 dark:text-rose-200 dark:hover:bg-rose-400/20',
};

export interface ConsoleButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  loading?: boolean;
  loadingLabel?: string;
}

export function ConsoleButton({
  variant = 'primary',
  loading = false,
  loadingLabel = 'Saving…',
  disabled,
  children,
  className = '',
  type = 'button',
  ...rest
}: ConsoleButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${BUTTON_CLASSES[variant]} ${className}`}
      {...rest}
    >
      {loading && (
        <span
          aria-hidden="true"
          className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      )}
      <span>{loading ? loadingLabel : children}</span>
    </button>
  );
}

export type AvatarTone = 'brand' | 'plum' | 'teal';

const AVATAR_CLASSES: Record<AvatarTone, string> = {
  brand: 'bg-[#FFF4ED] text-[#C2410C] dark:bg-[#FF7A36]/20 dark:text-[#FDBA74]',
  plum: 'bg-[#F5ECF2] text-[#542747] dark:bg-[#542747]/60 dark:text-[#F3E8FF]',
  teal: 'bg-[#EFFCF9] text-[#0F766E] dark:bg-teal-400/20 dark:text-teal-200',
};

export function ConsoleAvatar({
  name,
  tone = 'brand',
  size = 'md',
}: {
  name: string;
  tone?: AvatarTone;
  size?: 'sm' | 'md';
}) {
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'U';
  const dim = size === 'sm' ? 'h-8 w-8 text-[11px]' : 'h-9 w-9 text-xs';
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold ${dim} ${AVATAR_CLASSES[tone]}`}
    >
      {initials}
    </span>
  );
}

export function ConsoleStatCard({
  label,
  value,
  caption,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  caption?: string;
  tone?: 'default' | 'warning' | 'success' | 'error';
}) {
  const borderCls =
    tone === 'warning'
      ? 'border-amber-300/70 dark:border-amber-400/25'
      : tone === 'success'
        ? 'border-emerald-300/70 dark:border-emerald-400/25'
        : tone === 'error'
          ? 'border-rose-300/70 dark:border-rose-400/25'
          : 'border-[#E2DED8] dark:border-white/[0.08]';

  return (
    <div className={`rounded-2xl border bg-white p-4 dark:bg-[#1F2937] ${borderCls}`}>
      <div className="text-xs font-medium text-[#5C5650] dark:text-slate-400">{label}</div>
      <div className="mt-1.5 text-2xl font-extrabold tracking-tight text-[#1A1715] dark:text-white">{value}</div>
      {caption && <div className="mt-1 text-[11px] text-[#5C5650] dark:text-slate-400">{caption}</div>}
    </div>
  );
}
