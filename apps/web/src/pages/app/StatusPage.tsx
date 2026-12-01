import { SystemStatus } from '../../features/system-status/SystemStatus';
import { useTitle } from '../../lib/useTitle';

export function StatusPage() {
  useTitle('System status');
  return <SystemStatus />;
}
