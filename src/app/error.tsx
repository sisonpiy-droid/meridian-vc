'use client';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F2F4F8] px-6 text-[#121A2E]">
      <div className="w-full max-w-md rounded-2xl border border-[#D9DCE5] bg-white p-7 shadow-sm">
        <p className="font-mono text-[11px] uppercase tracking-wider text-[#4A67E8]">
          MeridianVC · Institutional Safety Boundary
        </p>
        <h1 className="mt-2 font-serif text-3xl text-[#0E1A36]">
          Fund desk view interrupted
        </h1>
        <p className="mt-2 text-sm text-[#4F5361]">
          {error.message || 'A transient client rendering error was caught. Your multi-fund profiles, IC votes, and portfolio ledger are safe.'}
        </p>
        <div className="mt-6 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={reset}
            className="rounded-lg bg-[#0E1A36] px-4 py-2 text-xs font-semibold text-[#F2F4F8] hover:bg-[#1C2A52]"
          >
            Recover Desk
          </button>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') window.location.href = '/';
            }}
            className="rounded-lg border border-[#D9DCE5] bg-[#F2F4F8] px-4 py-2 text-xs font-medium text-[#121A2E] hover:bg-[#E3E6EE]"
          >
            Return to How to Use
          </button>
        </div>
      </div>
    </div>
  );
}
