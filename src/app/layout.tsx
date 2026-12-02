import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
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
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,500;0,600;0,700;1,500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#F5F2EB] text-[#10211B] font-sans antialiased selection:bg-[#0B251F] selection:text-[#F5F2EB]">
        {children}
      </body>
    </html>
  );
}
