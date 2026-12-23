import type { Pair } from "./diffEngine";
import { statuses, type ReviewStatus } from "./report";

export type SessionConfig = {
  autoAlign: boolean;
  tolerance: number;
  pageShift: number;
  start: number;
  smartAlign?: boolean;
};

export type SessionReviewEntry = {
  key: string;
  status: ReviewStatus;
  note?: string;
};

export type ReviewSession = {
  schemaVersion: 1;
  savedAt: string;
  privacyNotice: string;
  documents: {
    a: { name: string; sha256: string; pages: number };
    b: { name: string; sha256: string; pages: number };
  };
  config: SessionConfig;
  pairs: Pair[];
  reviews: SessionReviewEntry[];
};

export const pairKey = (pair: Pair) => `${pair.a ?? "-"}:${pair.b ?? "-"}`;

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copy);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function buildSession(input: {
  a: { name: string; sha256: string; pages: number };
  b: { name: string; sha256: string; pages: number };
  config: SessionConfig;
  pairs: Pair[];
  rows: { pair: Pair; status: ReviewStatus; note?: string }[];
}): ReviewSession {
  const reviews: SessionReviewEntry[] = input.rows
    .filter((r) => r.status !== "Unreviewed" || (r.note && r.note.trim()))
    .map((r) => {
      const entry: SessionReviewEntry = {
        key: pairKey(r.pair),
        status: r.status,
      };
      const cleanNote = r.note?.trim();
      if (cleanNote) entry.note = cleanNote.slice(0, 1000);
      return entry;
    });
  return {
    schemaVersion: 1,
    savedAt: new Date().toISOString(),
    privacyNotice:
      "Contains filenames, SHA-256 digests, review statuses, and reviewer notes only — zero PDF bytes or extracted document text.",
    documents: {
      a: { ...input.a },
      b: { ...input.b },
    },
    config: { ...input.config },
    pairs: input.pairs.map((p) => ({ a: p.a, b: p.b })),
    reviews,
  };
}

export function parseSession(
  rawJson: string,
  expected?: { pagesA: number; pagesB: number; hashA?: string; hashB?: string },
): { session: ReviewSession; hashMismatch: boolean } {
  const data = JSON.parse(rawJson);
  if (!data || typeof data !== "object" || data.schemaVersion !== 1) {
    throw new Error("Unsupported session format or schemaVersion.");
  }
  const { documents, config, pairs, reviews } = data as Partial<ReviewSession>;
  if (
    !documents?.a?.sha256 ||
    !documents?.b?.sha256 ||
    typeof documents.a.pages !== "number" ||
    typeof documents.b.pages !== "number"
  ) {
    throw new Error("Session is missing document metadata.");
  }
  if (!config || typeof config.tolerance !== "number" || typeof config.autoAlign !== "boolean") {
    throw new Error("Session is missing valid comparison config.");
  }
  if (!Array.isArray(pairs) || pairs.length === 0) {
    throw new Error("Session contains no page pairs.");
  }
  const cleanPairs: Pair[] = pairs.map((p) => {
    if (!p || typeof p !== "object") throw new Error("Invalid pair entry.");
    const a = p.a === null ? null : Number(p.a);
    const b = p.b === null ? null : Number(p.b);
    if ((a !== null && (!Number.isInteger(a) || a < 1)) || (b !== null && (!Number.isInteger(b) || b < 1))) {
      throw new Error("Invalid page number in session pair.");
    }
    if (a === null && b === null) throw new Error("Empty pair entry in session.");
    if (expected) {
      if (a !== null && a > expected.pagesA) throw new Error("Session pair references page beyond PDF A.");
      if (b !== null && b > expected.pagesB) throw new Error("Session pair references page beyond PDF B.");
    }
    return { a, b };
  });
  const allowedStatuses = new Set<string>(statuses);
  const cleanReviews: SessionReviewEntry[] = [];
  if (Array.isArray(reviews)) {
    for (const r of reviews) {
      if (!r || typeof r.key !== "string" || !allowedStatuses.has(r.status)) {
        throw new Error("Invalid review entry in session.");
      }
      const entry: SessionReviewEntry = { key: r.key, status: r.status as ReviewStatus };
      if (typeof r.note === "string" && r.note.trim()) {
        entry.note = r.note.trim().slice(0, 1000);
      }
      cleanReviews.push(entry);
    }
  }
  const hashMismatch = Boolean(
    expected?.hashA &&
      expected?.hashB &&
      (documents.a.sha256 !== expected.hashA || documents.b.sha256 !== expected.hashB),
  );
  return {
    session: {
      schemaVersion: 1,
      savedAt: typeof data.savedAt === "string" ? data.savedAt : "",
      privacyNotice: typeof data.privacyNotice === "string" ? data.privacyNotice : "",
      documents: {
        a: { name: String(documents.a.name ?? ""), sha256: String(documents.a.sha256), pages: documents.a.pages },
        b: { name: String(documents.b.name ?? ""), sha256: String(documents.b.sha256), pages: documents.b.pages },
      },
      config: {
        autoAlign: config.autoAlign,
        tolerance: Math.max(0, Math.min(60, Math.round(config.tolerance))),
        pageShift: Number.isInteger(config.pageShift) ? config.pageShift : 0,
        start: Number.isInteger(config.start) && config.start >= 1 ? config.start : 1,
        smartAlign: Boolean(config.smartAlign),
      },
      pairs: cleanPairs,
      reviews: cleanReviews,
    },
    hashMismatch,
  };
}
