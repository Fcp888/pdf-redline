import type { Pair } from "./diffEngine";

const TOKEN_RE =
  /[$€£¥￥]?\d+(?:[.,:/-]\d+)*[%‰]?|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]{1,2}|[\p{Letter}\p{Mark}]{2,}/gu;

export type PageSignature = {
  tokens: Set<string>;
  empty: boolean;
};

export function pageSignature(text: string): PageSignature {
  const normalized = text.toLowerCase().replace(/\s+/g, " ").trim();
  if (!normalized) return { tokens: new Set(), empty: true };
  const tokens = new Set<string>();
  const matches = normalized.match(TOKEN_RE) ?? [];
  for (let i = 0; i < matches.length; i++) {
    tokens.add(matches[i]);
    if (i + 1 < matches.length && tokens.size < 2000) {
      tokens.add(matches[i] + "\u0000" + matches[i + 1]);
    }
    if (tokens.size >= 2400) break;
  }
  return { tokens, empty: tokens.size === 0 };
}

export function signatureSimilarity(a: PageSignature, b: PageSignature): number {
  if (a.empty && b.empty) return 0.5;
  if (a.empty || b.empty) return 0;
  const [small, large] =
    a.tokens.size <= b.tokens.size ? [a.tokens, b.tokens] : [b.tokens, a.tokens];
  let overlap = 0;
  for (const tok of small) if (large.has(tok)) overlap++;
  const denom = a.tokens.size + b.tokens.size;
  return denom ? (2 * overlap) / denom : 0; // Dice coefficient in [0, 1]
}

export type AlignmentResult = {
  pairs: Pair[];
  scores: number[];
  inserted: number;
  deleted: number;
};

/**
 * Global Needleman-Wunsch sequence alignment over page text fingerprints.
 * Handles multiple separate insertions and deletions without cascading shifts.
 */
export function alignPagesBySignature(
  sigsA: PageSignature[],
  sigsB: PageSignature[],
): AlignmentResult | null {
  const n = sigsA.length;
  const m = sigsB.length;
  if (n * m > 40_000) return null; // guard memory/time for huge books

  const gapPenalty = -0.3;
  const stride = m + 1;
  const dp = new Float32Array((n + 1) * stride);
  const trace = new Uint8Array((n + 1) * stride); // 1=diag, 2=up(del A), 3=left(ins B)

  for (let i = 1; i <= n; i++) {
    dp[i * stride] = i * gapPenalty;
    trace[i * stride] = 2;
  }
  for (let j = 1; j <= m; j++) {
    dp[j] = j * gapPenalty;
    trace[j] = 3;
  }

  const simMatrix = new Float32Array(n * m);
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const sim = signatureSimilarity(sigsA[i - 1], sigsB[j - 1]);
      simMatrix[(i - 1) * m + (j - 1)] = sim;
      // Below 0.22 Dice similarity, prefer explicit delete+insert (-0.60) over forcing a bogus match (-0.70).
      const matchReward =
        (sim >= 0.22 ? sim - 0.22 : -0.7) + (i - 1 === j - 1 ? 0.001 : 0);
      const diag = dp[(i - 1) * stride + (j - 1)] + matchReward;
      const del = dp[(i - 1) * stride + j] + gapPenalty;
      const ins = dp[i * stride + (j - 1)] + gapPenalty;
      const idx = i * stride + j;
      if (diag >= del && diag >= ins) {
        dp[idx] = diag;
        trace[idx] = 1;
      } else if (del >= ins) {
        dp[idx] = del;
        trace[idx] = 2;
      } else {
        dp[idx] = ins;
        trace[idx] = 3;
      }
    }
  }

  const pairs: Pair[] = [];
  const scores: number[] = [];
  let inserted = 0;
  let deleted = 0;
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const dir = trace[i * stride + j];
    if (dir === 1) {
      pairs.push({ a: i, b: j });
      scores.push(simMatrix[(i - 1) * m + (j - 1)]);
      i--;
      j--;
    } else if (dir === 2) {
      pairs.push({ a: i, b: null });
      scores.push(0);
      deleted++;
      i--;
    } else {
      pairs.push({ a: null, b: j });
      scores.push(0);
      inserted++;
      j--;
    }
  }
  pairs.reverse();
  scores.reverse();
  return { pairs, scores, inserted, deleted };
}
