import { getAppEnv } from '../lib/appEnv';
import { simSource } from './sim';
import { emptySource, type DataSource } from './source';

/**
 * Where screens read from. Dev and staging builds read the simulated world (D63); a production
 * build, or one whose environment is unknown (see getAppEnv), gets nothing until the server source
 * exists, and never the world.
 */
export function dataSource(): DataSource {
  return getAppEnv() === 'prod' ? emptySource : simSource;
}
