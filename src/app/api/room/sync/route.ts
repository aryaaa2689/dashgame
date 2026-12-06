import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { rooms, roomPlayers } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { roomState, memorySync, memoryResetRoom } from "@/lib/roomStore";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const b = await req.json();
  const code = String(b.code ?? "").toUpperCase();
  const clientId = String(b.clientId ?? "");
  if (!code || !clientId) return NextResponse.json({ error: "bad request" }, { status: 400 });

  if (!db) {
    return handleMemorySync(code, clientId, b);
  }

  try {
    const room = await findDbRoom(code);
    if (!room) return handleMemorySync(code, clientId, b);

    if (b.leave) {
      await db
        .delete(roomPlayers)
        .where(and(eq(roomPlayers.roomCode, code), eq(roomPlayers.clientId, clientId)));
      return NextResponse.json({ ok: true });
    }

    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (typeof b.dist === "number") patch.dist = b.dist;
    if (typeof b.lane === "number") patch.lane = b.lane;
    if (typeof b.hop === "number") patch.hop = b.hop;
    if (typeof b.speed === "number") patch.speed = b.speed;
    if (typeof b.ready === "boolean") patch.ready = b.ready;
    if (typeof b.finishTime === "number") patch.finishTime = b.finishTime;

    const updated = await db
      .update(roomPlayers)
      .set(patch)
      .where(and(eq(roomPlayers.roomCode, code), eq(roomPlayers.clientId, clientId)));

    // Self-healing rejoin: if the heartbeat row was pruned (e.g. the tab was
    // backgrounded and timers throttled), put the player back in the lobby.
    const touched = (updated as unknown as { rowCount?: number }).rowCount ?? 1;
    if (touched === 0 && room.status === "lobby") {
      const existing = await db
        .select({ clientId: roomPlayers.clientId })
        .from(roomPlayers)
        .where(eq(roomPlayers.roomCode, code));
      if (existing.length < room.maxPlayers) {
        await db.insert(roomPlayers).values({
          roomCode: code,
          clientId,
          name: String(b.name ?? "Racer").slice(0, 14),
          color: String(b.color ?? "#ffffff"),
          hat: String(b.hat ?? "none"),
          isHost: existing.length === 0,
        });
      }
    }

    if (typeof b.trackId === "string") {
      await db.update(rooms).set({ trackId: b.trackId }).where(eq(rooms.code, code));
    }

    if (b.reset) {
      await db
        .update(rooms)
        .set({ status: "lobby", startAt: null })
        .where(eq(rooms.code, code));
      await db
        .update(roomPlayers)
        .set({ finishTime: null, dist: 0, lane: 0, hop: 0, speed: 0 })
        .where(eq(roomPlayers.roomCode, code));
    }

    if (b.start && room.status === "lobby") {
      await db
        .update(rooms)
        .set({ status: "racing", startAt: new Date(Date.now() + 4200) })
        .where(eq(rooms.code, code));
    }

    const state = await roomState(code);
    return NextResponse.json(state);
  } catch {
    return handleMemorySync(code, clientId, b);
  }
}

async function findDbRoom(code: string) {
  const [room] = await db!.select().from(rooms).where(eq(rooms.code, code)).limit(1);
  return room ?? null;
}

/** DB-less path — must apply the same writes as the SQL path. */
async function handleMemorySync(code: string, clientId: string, b: Record<string, unknown>) {
  if (b.reset) memoryResetRoom(code);
  const state = memorySync(code, clientId, b as Parameters<typeof memorySync>[2]);
  if (!state) {
    const fallback = await roomState(code);
    if (!fallback) return NextResponse.json({ error: "Room not found" }, { status: 404 });
    return NextResponse.json(fallback);
  }
  return NextResponse.json(state);
}
