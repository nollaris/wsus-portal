import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { getPgPool } from "@/server/db/prisma";

function hashLockKey(lockName: string): [number, number] {
  const digest = createHash("sha256").update(lockName).digest();
  // PostgreSQL pg_try_advisory_lock(int4, int4) takes two signed 32-bit integers
  const key1 = digest.readInt32BE(0);
  const key2 = digest.readInt32BE(4);
  return [key1, key2];
}

export interface AdvisoryLockHandle {
  lockName: string;
  release: () => Promise<void>;
}

/**
 * Acquires a session-level PostgreSQL advisory lock using a dedicated PoolClient.
 * Returns null immediately if another worker/instance already holds the lock.
 */
export async function tryAcquireAdvisoryLock(
  lockName: string
): Promise<AdvisoryLockHandle | null> {
  const pool = getPgPool();
  const client: PoolClient = await pool.connect();
  const [k1, k2] = hashLockKey(lockName);

  try {
    const result = await client.query<{ acquired: boolean }>(
      "SELECT pg_try_advisory_lock($1::int4, $2::int4) AS acquired",
      [k1, k2]
    );
    const acquired = result.rows[0]?.acquired === true;
    if (!acquired) {
      client.release();
      return null;
    }

    let released = false;
    return {
      lockName,
      release: async () => {
        if (released) return;
        released = true;
        try {
          await client.query(
            "SELECT pg_advisory_unlock($1::int4, $2::int4)",
            [k1, k2]
          );
        } finally {
          client.release();
        }
      },
    };
  } catch (error) {
    client.release();
    throw error;
  }
}

export async function withAdvisoryLock<T>(
  lockName: string,
  fn: () => Promise<T>
): Promise<{ acquired: true; result: T } | { acquired: false }> {
  const handle = await tryAcquireAdvisoryLock(lockName);
  if (!handle) {
    return { acquired: false };
  }
  try {
    const result = await fn();
    return { acquired: true, result };
  } finally {
    await handle.release().catch((err) => {
      console.error(`[advisory-lock] failed to release ${lockName}:`, err);
    });
  }
}
