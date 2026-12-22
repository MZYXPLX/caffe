import { getAppEnv } from '../lib/appEnv';
import { liveSource } from './live/source';
import { realDataOn } from './realData';
import { simSource } from './sim';
import type { DataSource } from './source';

/**
 * Where screens read from. A production build, or one whose environment is unknown (see
 * getAppEnv), always reads the server, and never the world. Dev and staging builds read the
 * simulated world (D63), unless "Real data" is on in the preview page (A1).
 */
export function dataSource(): DataSource {
  if (getAppEnv() === 'prod') return liveSource;
  return realDataOn() ? liveSource : simSource;
}
