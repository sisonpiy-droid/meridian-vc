import type { Metadata } from 'next';
import { FounderPortalPublicView } from '@/components/FounderPortalPublicView';

export const metadata: Metadata = {
  title: 'MeridianVC — Secure Founder Diligence Portal',
  description:
    'Confidential external founder diligence upload and questionnaire portal with strict internal-IC visibility isolation.',
  robots: { index: false, follow: false },
};

export default async function FounderPortalPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <FounderPortalPublicView token={token} />;
}
