'use client';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F5F2EB] px-6 text-[#10211B]">
      <div className="w-full max-w-md rounded-2xl border border-[#DFD9CC] bg-white p-7 shadow-sm">
        <p className="font-mono text-[11px] uppercase tracking-wider text-[#B68D40]">
          MeridianVC · Institutional Safety Boundary
        </p>
        <h1 className="mt-2 font-serif text-3xl text-[#0B251F]">
          Fund desk view interrupted
        </h1>
        <p className="mt-2 text-sm text-[#4F615A]">
          {error.message || 'A transient client rendering error was caught. Your multi-fund profiles, IC votes, and portfolio ledger are safe.'}
        </p>
        <div className="mt-6 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={reset}
            className="rounded-lg bg-[#0B251F] px-4 py-2 text-xs font-semibold text-[#F5F2EB] hover:bg-[#13382F]"
          >
            Recover Desk
          </button>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') window.location.href = '/';
            }}
            className="rounded-lg border border-[#DFD9CC] bg-[#F5F2EB] px-4 py-2 text-xs font-medium text-[#10211B] hover:bg-[#EAE4D7]"
          >
            Return to How to Use
          </button>
        </div>
      </div>
    </div>
  );
}
