import { db } from "@/db";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

/**
 * Liveness + persistence probe.
 *
 * `mode` tells you where rooms actually live right now:
 *   - "postgres": reachable, rooms survive restarts and are shared by every
 *     instance (required when running on serverless / multiple instances).
 *   - "memory":   fallback; rooms only exist inside one Node process. Fine for
 *     `next start` on a single box, broken on Vercel/Lambda.
 *
 * Point any free uptime pinger at this URL to keep serverless functions warm
 * and (on Supabase free) to stop the project being paused for inactivity.
 */
export async function GET() {
  const started = Date.now();
  if (!db) {
    return Response.json({ ok: true, mode: "memory" });
  }
  try {
    await db.execute(sql`select 1`);
    return Response.json({
      ok: true,
      mode: "postgres",
      latencyMs: Date.now() - started,
    });
  } catch {
    return Response.json({ ok: true, mode: "memory" });
  }
}
