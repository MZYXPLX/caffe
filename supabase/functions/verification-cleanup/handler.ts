// Deletes the verification videos and pictures that have to go. The database says which, and looks for
// itself afterwards whether they are gone: see supabase/migrations/20261229130000_verification_cleanup.sql
// and docs/contracts/verification.md.
//
// Anybody can call it. It takes nothing, tells nothing about the files, and does only what the database
// already asked for, so there is no secret to set up or to lose.

export type DueFile = { id: number; bucket: string; path: string };

type Failure = { message: string } | null;

export type Backend = {
  due(): Promise<{ data: DueFile[] | null; error: Failure }>;
  remove(bucket: string, paths: string[]): Promise<{ error: Failure }>;
  /** How many of these files are still there. */
  checked(ids: number[], error: string | null): Promise<{ data: number | null; error: Failure }>;
};

export type Logger = Pick<Console, 'info' | 'error'>;

function answer(status: number, ok: boolean): Response {
  return new Response(JSON.stringify({ ok }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** One bucket failing does not stop the other. */
export async function cleanUp(backend: Backend, logger: Logger): Promise<boolean> {
  const { data, error } = await backend.due();
  if (error || !data) {
    logger.error(`verification-cleanup: could not read the list: ${error?.message ?? 'no answer'}`);
    return false;
  }

  let ok = true;
  for (const bucket of new Set(data.map((file) => file.bucket))) {
    const files = data.filter((file) => file.bucket === bucket);
    let failure: string | null = null;
    try {
      failure = (await backend.remove(bucket, files.map((file) => file.path))).error?.message ?? null;
    } catch (thrown) {
      failure = thrown instanceof Error ? thrown.message : 'the request to storage failed';
    }
    const after = await backend.checked(files.map((file) => file.id), failure);
    const left = after.error ? files.length : (after.data ?? 0);
    if (left > 0) ok = false;
    const line = `verification-cleanup: ${files.length - left} of ${files.length} deleted from ${bucket}`;
    if (left > 0) logger.error(`${line}. ${failure ?? after.error?.message ?? ''}`.trim());
    else logger.info(line);
  }
  return ok;
}

export async function handleCleanup(request: Request, backend: Backend, logger: Logger = console): Promise<Response> {
  if (request.method !== 'POST') return answer(405, false);
  try {
    return (await cleanUp(backend, logger)) ? answer(200, true) : answer(500, false);
  } catch (thrown) {
    logger.error(`verification-cleanup: ${thrown instanceof Error ? thrown.message : 'failed'}`);
    return answer(500, false);
  }
}
