import { ComingSoon } from '@/components/ComingSoon';
import { useTopBar } from '@/components/TopBarContext';

/** Admin Reports tab; reports are a later feature. */
export default function ReportsScreen() {
  useTopBar({ title: 'Reports' });
  return <ComingSoon title="Reports" body="Reports are coming soon." />;
}
