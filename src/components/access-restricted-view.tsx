import Link from 'next/link';

export interface MentorAccessRestrictedProps {
  title?: string;
  description?: string;
  requiredRole?: string;
  email?: string;
  onSignOut?: () => void;
}

export function MentorAccessRestrictedView({
  title = 'Access Restricted',
  description = 'Your signed-in account does not yet hold verified mentor access for live student doubt sessions.',
  requiredRole = 'Verified Mentor',
  email,
  onSignOut,
}: MentorAccessRestrictedProps) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F8F5F2] px-4 py-12 text-[#1A1715]">
      <section
        aria-labelledby="restricted-heading"
        className="w-full max-w-xl overflow-hidden rounded-[24px] border border-[#E2DED8] bg-white shadow-sm"
      >
        <div className="flex items-center justify-between bg-[#2E1426] px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <img src="/prep404_horizontal_light_text.png" alt="Prep404" className="h-9 w-auto object-contain" />
            <span className="hidden rounded-full border border-white/15 px-2.5 py-0.5 text-[11px] font-medium text-[#C4B5C0] sm:inline-block">
              Mentor Portal
            </span>
          </div>
          <span className="rounded-full bg-rose-500/20 px-3 py-1 text-[11px] font-bold text-rose-200">
            403 Restricted
          </span>
        </div>

        <div className="space-y-5 p-8">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#FDBA74] bg-[#FFF4ED] text-[#C2410C]">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6 fill-none stroke-current" strokeWidth="2">
                <rect x="4" y="11" width="16" height="10" rx="2" />
                <path d="M8 11V7a4 4 0 1 1 8 0v4" />
              </svg>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#C2410C]">
                Mentor approval required
              </p>
              <h1 id="restricted-heading" className="font-display text-2xl font-extrabold text-[#1A1715]">
                {title}
              </h1>
              <p className="text-sm leading-relaxed text-[#5C5650]">{description}</p>
            </div>
          </div>

          <div className="space-y-2 rounded-2xl border border-[#E2DED8] bg-[#F7F5F2] p-4 text-xs text-[#5C5650]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[#1A1715]">Required role</span>
              <span className="rounded-full bg-[#2E1426] px-2.5 py-0.5 font-semibold text-white">
                {requiredRole}
              </span>
            </div>
            {email && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#1A1715]">Signed in as</span>
                <span className="font-mono text-[#1A1715]">{email}</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#FF7A36] px-5 text-sm font-bold text-white transition hover:bg-[#E85D14]"
            >
              Return to Mentor Portal
            </Link>
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#CBC5BD] bg-white px-5 text-sm font-semibold text-[#1A1715] transition hover:bg-[#F7F5F2]"
              >
                Switch Account
              </button>
            )}
            <a
              href="https://app.prep404.app"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#E2DED8] bg-white px-5 text-sm font-semibold text-[#5C5650] transition hover:bg-[#F7F5F2]"
            >
              Student App
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
