import { config } from "@/lib/config";

type OllamaEmbeddingResponse = {
  embedding?: number[];
  embeddings?: number[][];
};

type OllamaChatResponse = {
  message?: {
    content?: string;
  };
};

export async function embedText(text: string): Promise<number[]> {
  const response = await fetch(`${config.ollamaUrl}/api/embeddings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: config.embeddingModel,
      prompt: text,
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`Embedding failed: ${response.status} ${details}`);
  }

  const data = (await response.json()) as OllamaEmbeddingResponse;
  if (Array.isArray(data.embedding)) {
    return data.embedding;
  }

  if (Array.isArray(data.embeddings) && Array.isArray(data.embeddings[0])) {
    return data.embeddings[0];
  }

  throw new Error("Ollama embedding response did not contain a vector.");
}

export async function chatWithContext(
  userMessage: string,
  contextBlocks: string[],
): Promise<string> {
  const contextText =
    contextBlocks.length === 0
      ? "No relevant context found in memory."
      : contextBlocks
          .map((block, index) => `Context ${index + 1}:\n${block}`)
          .join("\n\n---\n\n");

  const systemPrompt = [
    "You are a RAG assistant.",
    "Use the provided context first, but if context is weak, be explicit about uncertainty.",
    "Cite relevant snippets by referencing context numbers like [Context 2].",
    "Keep answers concise and practical.",
  ].join(" ");

  const response = await fetch(`${config.ollamaUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: config.chatModel,
      stream: false,
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: `Retrieved context:\n\n${contextText}\n\nUser question:\n${userMessage}`,
        },
      ],
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`Chat completion failed: ${response.status} ${details}`);
  }

  const data = (await response.json()) as OllamaChatResponse;
  const content = data.message?.content?.trim();
  if (!content) {
    throw new Error("Ollama chat response did not contain message content.");
  }

  return content;
}
