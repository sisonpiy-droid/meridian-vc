import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F2F4F8] px-6 text-[#121A2E]">
      <div className="w-full max-w-md rounded-2xl border border-[#D9DCE5] bg-white p-8 text-center shadow-sm">
        <p className="font-mono text-xs uppercase tracking-widest text-[#4A67E8]">404 · MeridianVC</p>
        <h1 className="mt-2 font-serif text-3xl text-[#0E1A36]">Dossier route not found</h1>
        <p className="mt-2 text-sm text-[#4F5361]">
          Return to MeridianVC to access your multi-fund IC Diligence and Portfolio Reserves OS.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center rounded-lg bg-[#0E1A36] px-4 py-2 text-xs font-semibold text-[#F2F4F8] hover:bg-[#1C2A52]"
        >
          Back to MeridianVC
        </Link>
      </div>
    </div>
  );
}
