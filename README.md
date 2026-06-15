# RAG Notebook POC

NotebookLM-like proof of concept built with Next.js + Qdrant + Ollama.

## What It Does

- Upload files to a conversation
- Chunk and embed file content using Ollama embedding model
- Store vectors in Qdrant
- Save user messages and assistant answers in Qdrant too
- Retrieve relevant vectors and inject them into chat prompt context
- View conversation history by conversation ID

## Stack

- Next.js (App Router, API routes, client UI)
- Qdrant (vector database)
- Ollama (embedding + chat models)
- Docker Compose (all services)

## API Endpoints

- `POST /api/upload`
  - `multipart/form-data`
  - fields:
    - `conversationId` (optional)
    - `files` (one or more files)

- `POST /api/chat`
  - JSON body:
    - `conversationId` (optional)
    - `message` (required)

- `GET /api/history?conversationId=...`

## Run With Docker

```bash
docker compose up --build
```

Open `http://localhost:3000`.

The first run may take time while `ollama-init` pulls models:
- `nomic-embed-text`
- `llama3.1:8b`

## Local Run (Without Docker)

1. Start Qdrant and Ollama locally.
2. Pull required models in Ollama.
3. Run the app:

```bash
cd apps/web
npm install
npm run dev
```

## Environment Variables

Use `.env.example` as a reference:

- `QDRANT_URL`
- `QDRANT_COLLECTION`
- `OLLAMA_URL`
- `OLLAMA_EMBED_MODEL`
- `OLLAMA_CHAT_MODEL`
- `CHUNK_SIZE`
- `CHUNK_OVERLAP`
- `RETRIEVAL_LIMIT`
