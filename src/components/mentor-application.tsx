'use client';

import React from 'react';
import type { EducatorRoleRecord } from '../lib/mentor-api';

interface MentorApplicationProps {
  token: string;
  email: string;
  record: EducatorRoleRecord | null;
  onUpdated: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const MentorApplication: React.FC<MentorApplicationProps> = ({
  email,
  record,
  onUpdated,
  onSignOut,
}) => {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F8F5F2] px-4 py-10 text-[#1A1715]">
      <section className="w-full max-w-lg space-y-5 rounded-[20px] border border-[#E2DED8] bg-white p-8 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <img src="/prep404_horizontal_transparent.png" alt="Prep404" className="h-9 w-auto object-contain" />
          <span className="inline-flex items-center rounded-full bg-[#2E1426] px-3 py-1 text-[11px] font-bold text-white">
            Mentor Portal
          </span>
        </div>

        {record?.status === 'suspended' ? (
          <div className="space-y-2 rounded-2xl border border-rose-200 bg-rose-50 p-5">
            <h1 className="font-display text-lg font-extrabold text-rose-800">Mentor access suspended</h1>
            <p className="text-sm text-rose-900">
              {record.decision_reason || 'Contact your Prep404 admin for details.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-extrabold text-[#1A1715]">Ask your admin for access</h1>
            <p className="text-sm leading-relaxed text-[#5C5650]">
              You are signed in as <strong className="text-[#1A1715]">{email}</strong>, but this account does not have
              Mentor Portal access yet. Ask a Prep404 admin to grant you the Mentor Portal tabs you need in{' '}
              <span className="font-semibold text-[#1A1715]">admin.prep404.app</span>.
            </p>
          </div>
        )}

        <div className="flex flex-wrap gap-3 pt-1">
          <button
            type="button"
            onClick={() => void onUpdated()}
            className="min-h-11 rounded-xl bg-[#FF7A36] px-5 text-sm font-bold text-white transition hover:bg-[#E85D14]"
          >
            Check access again
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="min-h-11 rounded-xl border border-[#E2DED8] bg-white px-5 text-sm font-semibold text-[#5C5650] hover:bg-[#F7F5F2]"
          >
            Sign out
          </button>
        </div>
      </section>
    </main>
  );
};
