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

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256Fallback(bytes: Uint8Array): string {
  const len = bytes.length;
  const bitLen = len * 8;
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[len] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let i = 0; i < paddedLen; i += 64) {
    for (let j = 0; j < 16; j++) w[j] = view.getUint32(i + j * 4, false);
    for (let j = 16; j < 64; j++) {
      const s0 = rotr(w[j - 15], 7) ^ rotr(w[j - 15], 18) ^ (w[j - 15] >>> 3);
      const s1 = rotr(w[j - 2], 17) ^ rotr(w[j - 2], 19) ^ (w[j - 2] >>> 10);
      w[j] = (w[j - 16] + s0 + w[j - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let j = 0; j < 64; j++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + SHA256_K[j] + w[j]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((x) => x.toString(16).padStart(8, "0"))
    .join("");
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const subtle = (globalThis.crypto as Crypto | undefined)?.subtle;
  if (typeof subtle?.digest === "function") {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const digest = await subtle.digest("SHA-256", copy);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return sha256Fallback(bytes);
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
