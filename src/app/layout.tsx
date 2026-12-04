import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'MeridianVC — Institutional VC Operating System',
  description:
    'Closed-loop venture capital operating system uniting term sheet modeling, deal pipeline velocity, cross-document financial forensics, and underwriting-to-portfolio thesis drift detection.',
  openGraph: {
    title: 'MeridianVC — Institutional VC Operating System',
    description:
      'Model SAFEs, CCPS, and exit waterfalls, audit founder decks against real financials, and track every portfolio update against the memo you signed.',
    type: 'website',
    siteName: 'MeridianVC',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'MeridianVC — Institutional VC Operating System',
    description:
      'From term sheet math and IC diligence to portfolio thesis drift and follow-on reserve construction in one operating system.',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Inter:wght@400;500;600;700&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;1,6..72,400;1,6..72,500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#F7F7F3] text-[#111715] font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
