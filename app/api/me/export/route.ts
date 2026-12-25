import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { users, entries } from "@/lib/db/schema";
import { requireAuth, isAuthError } from "@/lib/auth";
import { eq, asc } from "drizzle-orm";

export const dynamic = "force-dynamic";

// GET /api/me/export — download everything Kiv holds about the signed-in
// user as JSON (privacy policy promise, kiv-d-12 / kiv-f-28).
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  try {
    const [user] = await db.select().from(users).where(eq(users.userId, auth.userId)).limit(1);
    const entryRows = await db
      .select()
      .from(entries)
      .where(eq(entries.userId, auth.userId))
      .orderBy(asc(entries.date));

    const payload = {
      exportedAt: new Date().toISOString(),
      account: user
        ? {
            userId: user.userId,
            name: user.name,
            email: user.email,
            reminderTime: user.reminderTime,
            reminderTimezone: user.reminderTimezone,
            reminderChannels: user.reminderChannels,
            createdAt: user.createdAt,
          }
        : { userId: auth.userId, name: auth.name, email: auth.email },
      entries: entryRows.map((e) => ({
        date: e.date,
        mood: e.mood,
        prompt: e.prompt,
        promptResponse: e.promptResponse,
        note: e.note,
        factors: e.factors,
        createdAt: e.createdAt,
      })),
    };

    return new NextResponse(JSON.stringify(payload, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": 'attachment; filename="kiv-export.json"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("GET /api/me/export error:", error);
    return NextResponse.json({ error: "Failed to export data" }, { status: 500 });
  }
}
