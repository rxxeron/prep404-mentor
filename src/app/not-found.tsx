import Link from 'next/link';

export default function MentorNotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F8F5F2] px-4 py-12 text-[#1A1715]">
      <section className="w-full max-w-xl overflow-hidden rounded-[24px] border border-[#E2DED8] bg-white shadow-sm">
        <div className="flex items-center justify-between bg-[#2E1426] px-6 py-4 text-white">
          <img src="/prep404_horizontal_light_text.png" alt="Prep404" className="h-9 w-auto object-contain" />
          <span className="rounded-full bg-[#FF7A36]/20 px-3 py-1 text-[11px] font-bold text-[#FF9B66]">
            HTTP 404
          </span>
        </div>

        <div className="space-y-5 p-8 text-center">
          <div className="mx-auto inline-flex items-baseline gap-2 rounded-2xl border border-[#E2DED8] bg-[#FFF3E6] px-6 py-3">
            <span className="font-display text-5xl font-extrabold tracking-tight text-[#45204F]">4</span>
            <span className="font-display text-5xl font-extrabold tracking-tight text-[#FF7A36]">04</span>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#C2410C]">
              Route not found · mentor.prep404.app
            </p>
            <h1 className="font-display text-2xl font-extrabold text-[#1A1715] sm:text-3xl">
              Failure not found — just this page
            </h1>
            <p className="mx-auto max-w-md text-sm leading-relaxed text-[#5C5650]">
              The mentor queue or student doubt session route you opened doesn&apos;t exist or has already closed.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#FF7A36] px-5 text-sm font-bold text-white transition hover:bg-[#E85D14]"
            >
              Back to Mentor Queue
            </Link>
            <a
              href="https://prep404.app"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#CBC5BD] bg-white px-5 text-sm font-semibold text-[#1A1715] transition hover:bg-[#F7F5F2]"
            >
              Go to Prep404.app
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
