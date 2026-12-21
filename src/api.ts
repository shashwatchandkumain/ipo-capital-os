import { getActiveProvider } from './services/gmpProvider';
import type { IPOIssue } from './types/domain';

export async function fetchProviderIPOs(workerUrl: string): Promise<IPOIssue[]> {
  const provider = getActiveProvider();
  const { ipos } = await provider.fetchIPOs({ workerUrl });
  return ipos;
}
