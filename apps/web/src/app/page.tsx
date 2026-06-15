"use client";

import { FormEvent, useMemo, useState } from "react";
import styles from "./page.module.css";

type UiMessage = {
  role: "user" | "assistant";
  text: string;
  createdAt?: string;
};

type RetrievedItem = {
  id: string;
  pointType: string;
  sourceName?: string;
  text: string;
  score: number;
};

export default function Home() {
  const [conversationId, setConversationId] = useState("");
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [lastRetrieved, setLastRetrieved] = useState<RetrievedItem[]>([]);
  const [uploadNotice, setUploadNotice] = useState("");
  const [error, setError] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const conversationLabel = useMemo(() => {
    if (!conversationId) {
      return "new conversation";
    }

    return conversationId;
  }, [conversationId]);

  async function onLoadHistory() {
    if (!conversationId.trim()) {
      setError("Set a conversation ID first to load history.");
      return;
    }

    setError("");
    const response = await fetch(
      `/api/history?conversationId=${encodeURIComponent(conversationId.trim())}`,
    );
    const data = (await response.json()) as {
      error?: string;
      items?: UiMessage[];
    };

    if (!response.ok) {
      setError(data.error ?? "Failed to load history.");
      return;
    }

    setMessages(data.items ?? []);
  }

  async function onUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setUploadNotice("");

    const form = event.currentTarget;
    const fileInput = form.elements.namedItem("files") as HTMLInputElement;
    const files = fileInput.files;

    if (!files || files.length === 0) {
      setError("Choose at least one file to upload.");
      return;
    }

    const payload = new FormData();
    if (conversationId.trim()) {
      payload.set("conversationId", conversationId.trim());
    }

    for (const file of Array.from(files)) {
      payload.append("files", file);
    }

    setIsUploading(true);
    try {
      const response = await fetch("/api/upload", {
        method: "POST",
        body: payload,
      });

      const data = (await response.json()) as {
        error?: string;
        conversationId?: string;
        uploadedFiles?: number;
        insertedChunks?: number;
      };

      if (!response.ok) {
        setError(data.error ?? "Upload failed.");
        return;
      }

      if (data.conversationId) {
        setConversationId(data.conversationId);
      }

      setUploadNotice(
        `Uploaded ${data.uploadedFiles ?? 0} files and inserted ${data.insertedChunks ?? 0} chunks.`,
      );
      form.reset();
    } finally {
      setIsUploading(false);
    }
  }

  async function onSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = message.trim();
    if (!text || isSending) {
      return;
    }

    setError("");
    setIsSending(true);
    setMessages((previous) => [...previous, { role: "user", text }]);
    setMessage("");

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: conversationId.trim() || undefined,
          message: text,
        }),
      });

      const data = (await response.json()) as {
        error?: string;
        conversationId?: string;
        answer?: string;
        retrieved?: RetrievedItem[];
      };

      if (!response.ok || !data.answer) {
        setMessages((previous) => previous.slice(0, -1));
        setError(data.error ?? "Chat completion failed.");
        return;
      }

      if (data.conversationId) {
        setConversationId(data.conversationId);
      }

      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text: data.answer ?? "",
        },
      ]);
      setLastRetrieved(data.retrieved ?? []);
    } finally {
      setIsSending(false);
    }
  }

  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <section className={styles.hero}>
          <p className={styles.kicker}>RAG NOTEBOOK POC</p>
          <h1>Chat with your uploaded files using Qdrant + Ollama.</h1>
          <p>
            This proof of concept stores uploaded file chunks, user messages, and assistant answers in
            one vector memory.
          </p>
        </section>

        <section className={styles.controlPanel}>
          <div className={styles.controlRow}>
            <label htmlFor="conversationId">Conversation ID</label>
            <input
              id="conversationId"
              value={conversationId}
              onChange={(event) => setConversationId(event.target.value)}
              placeholder="leave empty to auto-generate"
            />
            <button type="button" onClick={onLoadHistory}>
              Load history
            </button>
          </div>
          <p className={styles.badge}>Active: {conversationLabel}</p>

          <form className={styles.uploadForm} onSubmit={onUpload}>
            <input name="files" type="file" multiple />
            <button type="submit" disabled={isUploading}>
              {isUploading ? "Uploading..." : "Upload files"}
            </button>
          </form>
          {uploadNotice ? <p className={styles.notice}>{uploadNotice}</p> : null}
          {error ? <p className={styles.error}>{error}</p> : null}
        </section>

        <section className={styles.chatPanel}>
          <div className={styles.messages}>
            {messages.length === 0 ? (
              <p className={styles.placeholder}>
                No messages yet. Upload files and ask a question to start retrieval.
              </p>
            ) : (
              messages.map((entry, index) => (
                <article
                  key={`${entry.role}-${index}-${entry.createdAt ?? "now"}`}
                  className={entry.role === "user" ? styles.userBubble : styles.assistantBubble}
                >
                  <p className={styles.bubbleRole}>{entry.role}</p>
                  <p>{entry.text}</p>
                </article>
              ))
            )}
          </div>

          <form className={styles.chatComposer} onSubmit={onSend}>
            <textarea
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Ask a question about your uploaded notes..."
              rows={4}
            />
            <button type="submit" disabled={isSending}>
              {isSending ? "Thinking..." : "Send"}
            </button>
          </form>
        </section>

        <section className={styles.retrievalPanel}>
          <h2>Retrieved context</h2>
          {lastRetrieved.length === 0 ? (
            <p className={styles.placeholder}>No retrieval data yet.</p>
          ) : (
            <ul>
              {lastRetrieved.map((item) => (
                <li key={item.id}>
                  <div className={styles.retrievalMeta}>
                    <span>{item.pointType}</span>
                    <span>{item.sourceName ?? "conversation"}</span>
                    <span>score {item.score.toFixed(3)}</span>
                  </div>
                  <p>{item.text}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
