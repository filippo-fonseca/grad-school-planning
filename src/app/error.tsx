"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
      <h1 className="text-4xl font-semibold tracking-tight">This page didn&apos;t load</h1>
      <p className="mt-3 text-muted">Your data is safe. This is usually a brief connection problem.</p>
      <button type="button" className="btn btn-primary mt-6" onClick={reset}>Try again</button>
    </main>
  );
}
