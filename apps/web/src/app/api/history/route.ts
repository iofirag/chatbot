import { NextResponse } from "next/server";
import { getConversationHistory } from "@/lib/qdrant";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const conversationId = String(searchParams.get("conversationId") ?? "").trim();

    if (!conversationId) {
      return NextResponse.json(
        { error: "conversationId query parameter is required." },
        { status: 400 },
      );
    }

    const items = await getConversationHistory(conversationId);
    return NextResponse.json({ conversationId, items });
  } catch (error) {
    const message = error instanceof Error ? error.message : "History fetch failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
