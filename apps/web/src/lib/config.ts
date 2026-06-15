export const config = {
  qdrantUrl: process.env.QDRANT_URL ?? "http://qdrant:6333",
  qdrantCollection: process.env.QDRANT_COLLECTION ?? "rag_memory",
  ollamaUrl: process.env.OLLAMA_URL ?? "http://ollama:11434",
  embeddingModel: process.env.OLLAMA_EMBED_MODEL ?? "nomic-embed-text",
  chatModel: process.env.OLLAMA_CHAT_MODEL ?? "llama3.1:8b",
  chunkSize: Number(process.env.CHUNK_SIZE ?? 900),
  chunkOverlap: Number(process.env.CHUNK_OVERLAP ?? 120),
  retrievalLimit: Number(process.env.RETRIEVAL_LIMIT ?? 8),
};
