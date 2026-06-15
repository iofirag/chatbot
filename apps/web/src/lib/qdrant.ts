import { QdrantClient } from "@qdrant/js-client-rest";
import { config } from "@/lib/config";
import { embedText } from "@/lib/ollama";

export type RagRecordType = "file_chunk" | "user_message" | "assistant_message";

export type RagPayload = {
  conversationId: string;
  pointType: RagRecordType;
  text: string;
  sourceName?: string;
  chunkIndex?: number;
  createdAt: string;
};

type SearchHit = {
  id: string;
  score: number;
  payload: RagPayload;
};

type HistoryItem = {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: string;
};

const qdrant = new QdrantClient({
  url: config.qdrantUrl,
});

let collectionReady = false;

function toPointId() {
  return crypto.randomUUID();
}

async function ensureCollection(): Promise<void> {
  if (collectionReady) {
    return;
  }

  const collections = await qdrant.getCollections();
  const exists = collections.collections.some(
    (entry) => entry.name === config.qdrantCollection,
  );

  if (!exists) {
    const vector = await embedText("vector-size-probe");
    await qdrant.createCollection(config.qdrantCollection, {
      vectors: {
        size: vector.length,
        distance: "Cosine",
      },
    });
  }

  collectionReady = true;
}

export async function upsertTexts(input: {
  conversationId: string;
  pointType: RagRecordType;
  sourceName?: string;
  texts: string[];
}): Promise<void> {
  if (input.texts.length === 0) {
    return;
  }

  await ensureCollection();

  const embeddings = await Promise.all(input.texts.map((text) => embedText(text)));
  const now = new Date().toISOString();

  const points = input.texts.map((text, index) => ({
    id: toPointId(),
    vector: embeddings[index],
    payload: {
      conversationId: input.conversationId,
      pointType: input.pointType,
      text,
      sourceName: input.sourceName,
      chunkIndex: input.pointType === "file_chunk" ? index : undefined,
      createdAt: now,
    } satisfies RagPayload,
  }));

  await qdrant.upsert(config.qdrantCollection, {
    wait: true,
    points,
  });
}

export async function searchRelevant(input: {
  conversationId: string;
  query: string;
  limit?: number;
}): Promise<SearchHit[]> {
  await ensureCollection();

  const vector = await embedText(input.query);
  const search = await qdrant.search(config.qdrantCollection, {
    vector,
    limit: input.limit ?? config.retrievalLimit,
    with_payload: true,
    filter: {
      must: [
        {
          key: "conversationId",
          match: {
            value: input.conversationId,
          },
        },
      ],
    },
  });

  const hits: SearchHit[] = [];

  for (const item of search) {
    const payload = item.payload as Partial<RagPayload> | null;
    if (!payload?.text || !payload?.createdAt || !payload?.pointType) {
      continue;
    }

    hits.push({
      id: String(item.id),
      score: item.score,
      payload: {
        conversationId: String(payload.conversationId ?? input.conversationId),
        pointType: payload.pointType,
        text: payload.text,
        sourceName: payload.sourceName,
        chunkIndex: payload.chunkIndex,
        createdAt: payload.createdAt,
      },
    });
  }

  return hits;
}

export async function getConversationHistory(
  conversationId: string,
): Promise<HistoryItem[]> {
  await ensureCollection();

  let nextOffset: string | number | undefined;
  const items: HistoryItem[] = [];

  do {
    const response = await qdrant.scroll(config.qdrantCollection, {
      limit: 128,
      with_payload: true,
      with_vector: false,
      offset: nextOffset,
      filter: {
        must: [
          {
            key: "conversationId",
            match: {
              value: conversationId,
            },
          },
          {
            key: "pointType",
            match: {
              any: ["user_message", "assistant_message"],
            },
          },
        ],
      },
    });

    for (const point of response.points) {
      const payload = point.payload as Partial<RagPayload> | null;
      if (!payload?.text || !payload?.pointType || !payload?.createdAt) {
        continue;
      }

      items.push({
        id: String(point.id),
        role: payload.pointType === "user_message" ? "user" : "assistant",
        text: payload.text,
        createdAt: payload.createdAt,
      });
    }

    nextOffset = response.next_page_offset as string | number | undefined;
  } while (nextOffset !== undefined);

  items.sort((a, b) => {
    const aTime = Date.parse(a.createdAt);
    const bTime = Date.parse(b.createdAt);
    return aTime - bTime;
  });

  return items;
}
