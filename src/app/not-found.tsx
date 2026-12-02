import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F5F2EB] px-6 text-[#10211B]">
      <div className="w-full max-w-md rounded-2xl border border-[#DFD9CC] bg-white p-8 text-center shadow-sm">
        <p className="font-mono text-xs uppercase tracking-widest text-[#B68D40]">404 · MeridianVC</p>
        <h1 className="mt-2 font-serif text-3xl text-[#0B251F]">Dossier route not found</h1>
        <p className="mt-2 text-sm text-[#4F615A]">
          Return to MeridianVC to access your multi-fund IC Diligence and Portfolio Reserves OS.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center rounded-lg bg-[#0B251F] px-4 py-2 text-xs font-semibold text-[#F5F2EB] hover:bg-[#13382F]"
        >
          Back to MeridianVC
        </Link>
      </div>
    </div>
  );
}
