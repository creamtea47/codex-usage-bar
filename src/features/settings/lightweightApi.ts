import type { LightweightMeasurement } from '@/contracts/settings';
import { invoke } from '@/platform/ipc';

export const lightweightApi = {
  measurement: () => invoke<LightweightMeasurement | null>('get_lightweight_measurement'),
  enter: () => invoke<void>('enter_lightweight'),
};
