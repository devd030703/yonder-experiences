'use client';

import { OffersBrowser } from '@/components/offers-browser';
import { ScreenshotUpload } from '@/components/screenshot-upload';
import { useExperiences } from '@/hooks/use-experiences';

export default function HomePage() {
  const { experiences, status, stale, error, refresh } = useExperiences(null);

  return (
    <div className="min-h-screen bg-[#f9f5ed] text-[#22332e]">
      <main className="mx-auto max-w-5xl px-4 pt-5 pb-14 sm:px-8 sm:pt-8">
        <header className="flex items-start justify-between gap-3 border-[#d9cbb7] border-b pb-4">
          <div>
            <p className="font-bold text-[#a65b3b] text-xs uppercase tracking-[0.22em]">
              Independent rewards guide
            </p>
            <h1 className="mt-1 font-extrabold text-2xl tracking-tight sm:text-4xl">
              Yonder Experiences
            </h1>
            <p className="mt-1 text-[#625a50] text-sm">
              Find more value in your points.
            </p>
          </div>
          <a
            className="shrink-0 rounded-full bg-[#22332e] px-3 py-2 font-bold text-white text-xs sm:px-5 sm:text-sm"
            href="#contribute"
          >
            + Add an offer
          </a>
        </header>

        <OffersBrowser
          error={error}
          experiences={experiences}
          refresh={refresh}
          stale={stale}
          status={status}
        />

        <div className="mt-8">
          <ScreenshotUpload onPublished={refresh} />
        </div>
        <p className="mt-5 text-[#675d52] text-xs leading-relaxed">
          Community offers can change. Check the Yonder app before booking. This
          independent site is not affiliated with Yonder.
        </p>
      </main>
      <footer className="border-[#d9cbb7] border-t bg-[#f0e8d9] px-4 py-5 text-center text-[#675d52] text-xs">
        Built by{' '}
        <a
          className="underline"
          href="https://github.com/devd030703/yonder-experiences"
          rel="noopener noreferrer"
          target="_blank"
        >
          Dev Deepak
        </a>
        . Forked from{' '}
        <a
          className="underline"
          href="https://github.com/danbillson/yonder-experiences"
          rel="noopener noreferrer"
          target="_blank"
        >
          Dan Billson’s original repository
        </a>
        .
      </footer>
    </div>
  );
}
