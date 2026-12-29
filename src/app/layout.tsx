import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'MeridianVC: does the pitch deck match the accounts?',
  description:
    'Upload a startup’s pitch deck and accounts. See every number that disagrees, where it appears, and what to ask the founder.',
  openGraph: {
    title: 'MeridianVC: does the pitch deck match the accounts?',
    description:
    'Upload a startup’s pitch deck and accounts. See every number that disagrees, where it appears, and what to ask the founder.',
    type: 'website',
    siteName: 'MeridianVC',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'MeridianVC: does the pitch deck match the accounts?',
    description:
    'Upload a startup’s pitch deck and accounts. See every number that disagrees, where it appears, and what to ask the founder.',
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
