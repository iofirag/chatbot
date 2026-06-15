import { NextResponse } from "next/server";
import { chunkText, fileToText } from "@/lib/chunking";
import { config } from "@/lib/config";
import { upsertTexts } from "@/lib/qdrant";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const conversationId =
      String(formData.get("conversationId") ?? "").trim() || crypto.randomUUID();
    const files = formData.getAll("files").filter((entry): entry is File => {
      return entry instanceof File;
    });

    if (files.length === 0) {
      return NextResponse.json(
        { error: "No files were provided." },
        { status: 400 },
      );
    }

    let totalChunks = 0;

    for (const file of files) {
      const text = await fileToText(file);
      const chunks = chunkText(text, config.chunkSize, config.chunkOverlap);
      if (chunks.length === 0) {
        continue;
      }

      await upsertTexts({
        conversationId,
        pointType: "file_chunk",
        sourceName: file.name,
        texts: chunks,
      });

      totalChunks += chunks.length;
    }

    return NextResponse.json({
      conversationId,
      uploadedFiles: files.length,
      insertedChunks: totalChunks,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
