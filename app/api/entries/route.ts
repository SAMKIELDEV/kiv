import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { entries as entriesTable } from "@/lib/db/schema";
import { requireAuth, isAuthError } from "@/lib/auth";
import { checkMutatingRequest } from "@/lib/config/request-guard";
import { resolveEntryDate } from "@/lib/utils/local-date";
import { eq, and, desc } from "drizzle-orm";

// POST /api/entries — create today's entry
export async function POST(request: NextRequest) {
  const guard = checkMutatingRequest(request.headers, { requireJson: true });
  if (guard) return NextResponse.json({ error: guard }, { status: 403 });
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  try {
    const body = await request.json();
    const { mood, prompt, promptResponse, note, factors, date, timezone } = body;

    if (!Number.isInteger(mood) || mood < 1 || mood > 5) {
      return NextResponse.json(
        { error: "Mood must be between 1 and 5" },
        { status: 400 }
      );
    }

    const today = resolveEntryDate(date, timezone);
    if (!today) {
      return NextResponse.json(
        { error: "That date does not match your timezone. Refresh and try again." },
        { status: 400 }
      );
    }
    const cleanPrompt = typeof prompt === "string" ? prompt.slice(0, 500) : "";
    const cleanResponse = typeof promptResponse === "string" ? promptResponse.slice(0, 5000) : "";
    const cleanNote = typeof note === "string" && note.length > 0 ? note.slice(0, 5000) : null;
    const cleanFactors = Array.isArray(factors)
      ? factors.filter((f): f is string => typeof f === "string").slice(0, 20)
      : [];

    const [existing] = await db
      .select()
      .from(entriesTable)
      .where(and(eq(entriesTable.userId, auth.userId), eq(entriesTable.date, today)))
      .limit(1);

    if (existing) {
      return NextResponse.json(
        { error: "Already checked in today", entry: existing },
        { status: 409 }
      );
    }

    const [entry] = await db
      .insert(entriesTable)
      .values({
        userId: auth.userId,
        date: today,
        mood,
        prompt: cleanPrompt,
        promptResponse: cleanResponse,
        note: cleanNote,
        factors: cleanFactors,
      })
      .returning();

    return NextResponse.json(entry, { status: 201 });
  } catch (error) {
    console.error("POST /api/entries error:", error);
    return NextResponse.json(
      { error: "Failed to create entry" },
      { status: 500 }
    );
  }
}

// GET /api/entries — get all entries for authenticated user
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  try {
    const entriesList = await db
      .select()
      .from(entriesTable)
      .where(eq(entriesTable.userId, auth.userId))
      .orderBy(desc(entriesTable.date));

    return NextResponse.json(entriesList);
  } catch (error) {
    console.error("GET /api/entries error:", error);
    return NextResponse.json(
      { error: "Failed to fetch entries" },
      { status: 500 }
    );
  }
}
