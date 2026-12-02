import evalResults from '@/data/eval-results.json';
import { MeridianApp } from '@/components/MeridianApp';
import type { EvalReport } from '@/lib/vc/types';

export default function HomePage() {
  return <MeridianApp evalReport={evalResults as EvalReport} />;
}
