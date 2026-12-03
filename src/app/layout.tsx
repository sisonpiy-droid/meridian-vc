import type { Metadata } from 'next';
import { Geist, Geist_Mono, Newsreader } from 'next/font/google';
import './globals.css';

const geist = Geist({ subsets: ['latin'], variable: '--font-geist', display: 'swap' });
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono', display: 'swap' });
const newsreader = Newsreader({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  variable: '--font-newsreader',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'MeridianVC — Institutional VC Operating System',
  description:
    'Closed-loop venture capital operating system uniting live IC deal diligence, adversarial partner debate, underwriting-to-portfolio thesis drift detection, and follow-on reserve optimization.',
  openGraph: {
    title: 'MeridianVC — Institutional VC Operating System',
    description:
      'Multi-fund VC SaaS combining 7-node IC diligence, Partner IC voting, underwriting-to-portfolio thesis drift detection, and power-law follow-on reserve optimization.',
    type: 'website',
    siteName: 'MeridianVC',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'MeridianVC — Closed-Loop Institutional VC Operating System',
    description: 'From live IC underwriting to portfolio thesis drift and quarterly LP reporting in one OS.',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable} ${newsreader.variable}`}>
      <body className="min-h-screen bg-[#F2F4F8] text-[#121A2E] font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
