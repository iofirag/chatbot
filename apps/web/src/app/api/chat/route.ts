import { NextResponse } from "next/server";
import { chatWithContext } from "@/lib/ollama";
import { searchRelevant, upsertTexts } from "@/lib/qdrant";

type ChatRequest = {
  conversationId?: string;
  message?: string;
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ChatRequest;
    const message = String(body.message ?? "").trim();

    if (!message) {
      return NextResponse.json({ error: "Message is required." }, { status: 400 });
    }

    const conversationId = body.conversationId?.trim() || crypto.randomUUID();

    await upsertTexts({
      conversationId,
      pointType: "user_message",
      texts: [message],
    });

    const hits = await searchRelevant({
      conversationId,
      query: message,
    });

    const contextBlocks = hits.map((hit) => {
      const source = hit.payload.sourceName
        ? `[file: ${hit.payload.sourceName}]`
        : `[${hit.payload.pointType}]`;
      return `${source} ${hit.payload.text}`;
    });

    const answer = await chatWithContext(message, contextBlocks);

    await upsertTexts({
      conversationId,
      pointType: "assistant_message",
      texts: [answer],
    });

    return NextResponse.json({
      conversationId,
      answer,
      retrieved: hits.map((hit) => ({
        id: hit.id,
        score: hit.score,
        pointType: hit.payload.pointType,
        sourceName: hit.payload.sourceName,
        text: hit.payload.text,
      })),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Chat failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
