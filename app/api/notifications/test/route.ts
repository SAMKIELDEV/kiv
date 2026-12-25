import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError } from "@/lib/auth";
import { checkMutatingRequest } from "@/lib/config/request-guard";
import { sendPushToUser } from "@/lib/notifications/push";

export async function POST(request: NextRequest) {
  const guard = checkMutatingRequest(request.headers, {});
  if (guard) return NextResponse.json({ error: guard }, { status: 403 });
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  try {
    const result = await sendPushToUser(auth.userId, {
      title: "Kiv test notification",
      body: "This is a test to confirm your reminders are working.",
    });

    if (result.attempted === 0) {
      return NextResponse.json({ error: "No subscriptions found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    // Log the detail on the server; the browser only gets a generic message.
    console.error("POST /api/notifications/test error:", error);
    return NextResponse.json({ error: "Could not send a test notification" }, { status: 500 });
  }
}
