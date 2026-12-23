import { palettes } from "./palette";

export type Pair = { a: number | null; b: number | null };
export function pairPages(
  a: number,
  b: number,
  pageShift = 0,
  start = 1,
): Pair[] {
  const pairs: Pair[] = [];
  let i = 1,
    j = 1;
  while (i < start && i <= a && j <= b) pairs.push({ a: i++, b: j++ });
  for (let k = 0; k < pageShift && j <= b; k++) pairs.push({ a: null, b: j++ });
  for (let k = 0; k > pageShift && i <= a; k--) pairs.push({ a: i++, b: null });
  while (i <= a || j <= b)
    pairs.push({ a: i <= a ? i++ : null, b: j <= b ? j++ : null });
  return pairs;
}

export type DiffRegion = {
  x: number;
  y: number;
  width: number;
  height: number;
  kind: "add" | "remove" | "edit";
};
export type Options = { tolerance: number; autoAlign: boolean };
type Pixels = Uint8ClampedArray;
const zero = { dx: 0, dy: 0 };

// Darkness against white. PDF.js normally paints opaque pages.
function density(data: Pixels, tolerance: number) {
  const map = new Uint8Array(data.length / 4);
  for (let i = 0; i < map.length; i++) {
    const p = i * 4;
    // Treat near-white paper as background only if every channel is in tolerance.
    if (
      ((255 - Math.min(data[p], data[p + 1], data[p + 2])) * data[p + 3]) /
        255 <=
      tolerance
    )
      continue;
    map[i] = Math.max(
      1,
      Math.round(
        ((255 - (data[p] * 0.299 + data[p + 1] * 0.587 + data[p + 2] * 0.114)) *
          data[p + 3]) /
          255,
      ),
    );
  }
  return map;
}
function coarse(map: Uint8Array, w: number, h: number) {
  const stride = Math.ceil(w / 3);
  const small = new Uint16Array(stride * Math.ceil(h / 3));
  for (let y = 0; y < h; y++) {
    const row = Math.floor(y / 3) * stride;
    for (let x = 0; x < w; x++)
      small[row + Math.floor(x / 3)] += map[y * w + x];
  }
  return small;
}

// dx/dy are the translation applied to B. Search sparse ink, then refine
// the best coarse candidates at integer resolution. Prefer no movement.
function align(a: Pixels, b: Pixels, w: number, h: number, tolerance: number) {
  if (a.byteOffset % 4 === 0 && b.byteOffset % 4 === 0) {
    const aw = new Uint32Array(a.buffer, a.byteOffset, a.length / 4),
      bw = new Uint32Array(b.buffer, b.byteOffset, b.length / 4);
    let i = 0;
    while (i < aw.length && aw[i] === bw[i]) i++;
    if (i === aw.length) return zero;
  }
  const A = density(a, tolerance),
    B = density(b, tolerance);
  const ca = coarse(A, w, h),
    cb = coarse(B, w, h);
  function scorer(
    left: Uint8Array | Uint16Array,
    right: typeof left,
    width: number,
  ) {
    let count = 0;
    for (const value of left) if (value) count++;
    const step = Math.max(1, Math.ceil(count / 32000));
    const samples: number[] = [];
    let weight = 0,
      seen = 0;
    for (let i = 0; i < left.length; i++)
      if (left[i] && seen++ % step === 0) {
        samples.push(i);
        weight += left[i];
      }
    return (dx: number, dy: number) => {
      let score = 0;
      for (let k = 0; k < samples.length; k++) {
        const i = samples[k],
          x = (i % width) - dx;
        if (x >= 0 && x < width)
          score += Math.min(left[i], right[i - dy * width - dx] || 0);
      }
      return weight ? score / weight : 0;
    };
  }
  const low = scorer(ca, cb, Math.ceil(w / 3)),
    high = scorer(A, B, w);
  const base = high(0, 0);
  if (base === 1) return zero;
  const guesses = [];
  for (let y = -4; y <= 4; y++)
    for (let x = -4; x <= 4; x++) guesses.push({ x, y, s: low(x, y) });
  let best = base,
    offset = zero;
  const seen = new Set<number>();
  for (const g of guesses.sort((l, r) => r.s - l.s).slice(0, 4)) {
    for (let dy = g.y * 3 - 2; dy <= g.y * 3 + 2; dy++)
      for (let dx = g.x * 3 - 2; dx <= g.x * 3 + 2; dx++) {
        const key = dy * 30 + dx;
        if (Math.abs(dx) > 12 || Math.abs(dy) > 12 || seen.has(key)) continue;
        seen.add(key);
        const score = high(dx, dy);
        if (score > best) {
          best = score;
          offset = { dx, dy };
        }
      }
  }
  if (best < 0.55 || best - base < 0.025) return zero;
  // Do not silently align ink off the page.
  for (let i = 0; i < B.length; i++)
    if (
      B[i] &&
      ((i % w) + offset.dx < 0 ||
        (i % w) + offset.dx >= w ||
        i + offset.dy * w < 0 ||
        i + offset.dy * w >= B.length)
    )
      return zero;
  return offset;
}

// Flood fill occupied tiles once. Avoid quadratic rectangle comparisons on scans.
const tile = 6;
function regions(grid: Uint8Array, w: number, h: number) {
  const cols = Math.ceil(w / tile),
    out: DiffRegion[] = [];
  const queue = new Int32Array(grid.length);
  for (let start = 0; start < grid.length; start++) {
    if (!grid[start]) continue;
    let l = w,
      t = h,
      r = 0,
      b = 0,
      bits = grid[start],
      end = 1;
    queue[0] = start;
    grid[start] = 0;
    for (let k = 0; k < end; k++) {
      const i = queue[k],
        x = i % cols,
        y = Math.floor(i / cols);
      l = Math.min(l, x * tile);
      t = Math.min(t, y * tile);
      r = Math.max(r, (x + 1) * tile);
      b = Math.max(b, (y + 1) * tile);
      for (let j = -1; j <= 1; j++)
        for (let d = -2; d <= 2; d++) {
          if (j !== 0 && Math.abs(d) > 1) continue;
          const next = i + j * cols + d;
          if (x + d >= 0 && x + d < cols && grid[next]) {
            bits |= grid[next];
            queue[end++] = next;
            grid[next] = 0;
          }
        }
    }
    out.push({
      x: l,
      y: t,
      width: Math.min(w, r) - l,
      height: Math.min(h, b) - t,
      kind: bits === 1 ? "remove" : bits === 2 ? "add" : "edit",
    });
  }
  return out;
}

export function diffPixels(
  a: Pixels,
  b: Pixels,
  w: number,
  h: number,
  options: Options,
) {
  if (a.length !== w * h * 4 || a.length !== b.length || w < 1 || h < 1)
    throw Error("Invalid RGBA dimensions");
  const tolerance = Math.max(0, Math.min(60, options.tolerance));
  const { dx, dy } = options.autoAlign ? align(a, b, w, h, tolerance) : zero;
  const overlay = new Uint8ClampedArray(a.length),
    cols = Math.ceil(w / tile);
  const grid = new Uint8Array(cols * Math.ceil(h / tile));
  let changed = 0;

  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4,
        q =
          x - dx < 0 || x - dx >= w || y - dy < 0 || y - dy >= h
            ? -4
            : ((y - dy) * w + x - dx) * 4;
      const alpha = a[p + 3] / 255,
        beta = q < 0 ? 0 : b[q + 3] / 255;
      const ar = (255 - a[p]) * alpha,
        ag = (255 - a[p + 1]) * alpha,
        ab = (255 - a[p + 2]) * alpha;
      const br = q < 0 ? 0 : (255 - b[q]) * beta,
        bg = q < 0 ? 0 : (255 - b[q + 1]) * beta,
        bb = q < 0 ? 0 : (255 - b[q + 2]) * beta;
      const ink = ar * 0.299 + ag * 0.587 + ab * 0.114;
      if (
        Math.max(Math.abs(ar - br), Math.abs(ag - bg), Math.abs(ab - bb)) >
        tolerance
      ) {
        const remove = ink > br * 0.299 + bg * 0.587 + bb * 0.114;
        grid[Math.floor(y / tile) * cols + Math.floor(x / tile)] |= remove
          ? 1
          : 2;
        changed++;
        const color = remove ? palettes.redTeal.remove : palettes.redTeal.add;
        overlay[p] = color[0];
        overlay[p + 1] = color[1];
        overlay[p + 2] = color[2];
      } else overlay[p] = overlay[p + 1] = overlay[p + 2] = 255 - ink * 0.79;
      overlay[p + 3] = 255;
    }
  return {
    dx,
    dy,
    overlay,
    changed,
    percent: (100 * changed) / (w * h),
    regions: regions(grid, w, h),
  };
}

export type Edit = {
  before: string;
  after: string;
  kind: "number" | "date" | "text";
  context: string;
};
function tokens(s: string) {
  return Array.from(
    s.matchAll(
      /[$€£¥￥]?\d+(?:[.,:/-]\d+)*[%‰]?|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|(?:(?![\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])[\p{Letter}\p{Mark}])+|[^\s]/gu,
    ),
  );
}
export function diffText(left: string, right: string): Edit[] | null {
  if (!left.trim() || !right.trim()) return null;
  const a = tokens(left),
    b = tokens(right),
    edits: Edit[] = [];
  let i = 0,
    j = 0,
    n = a.length,
    m = b.length;
  while (i < n && j < m && a[i][0] === b[j][0]) {
    i++;
    j++;
  }
  while (i < n && j < m && a[n - 1][0] === b[m - 1][0]) {
    n--;
    m--;
  }
  function record(p: number, q: number) {
    const excerpt = (
      s: string,
      t: RegExpMatchArray[],
      from: number,
      to: number,
    ) =>
      from === to
        ? ""
        : s
            .slice(t[from].index, t[to - 1].index! + t[to - 1][0].length)
            .replace(/\s+/g, " ");
    const unit =
      i > p &&
      j > q &&
      a[i]?.[0] === b[j]?.[0] &&
      /^(days?|months?|weeks?|years?|hours?|天|月|年|元)$/iu.test(
        a[i]?.[0] ?? "",
      ) &&
      /\d/.test(a[i - 1][0])
        ? 1
        : 0;
    const before = excerpt(left, a, p, i + unit),
      after = excerpt(right, b, q, j + unit);
    const str = before + " " + after;
    const kind = /\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}/.test(str)
      ? "date"
      : /\d/.test(str)
        ? "number"
        : "text";
    const end = a[p]?.index ?? left.length;
    const context = left
      .slice(Math.max(0, end - 100), end)
      .trimEnd()
      .split("\n")
      .pop()!
      .slice(-42);
    edits.push({ before, after, kind, context });
  }
  // Bound LCS memory for unusually dense or adversarial pages.
  const stride = m - j + 1,
    start = i;
  if ((n - i + 1) * stride > 4_000_000) {
    const q = j;
    i = n;
    j = m;
    record(start, q);
    return edits;
  }
  const table = new Uint32Array((n - i + 1) * stride);
  const index = (x: number, y: number) => (x - start) * stride + y - start;
  for (let x = n - 1; x >= i; x--)
    for (let y = m - 1; y >= j; y--) {
      const k = index(x, y);
      table[k] =
        a[x][0] === b[y][0]
          ? 1 + table[k + stride + 1]
          : Math.max(table[k + 1], table[k + stride]);
    }
  while (i < n || j < m) {
    if (i < n && j < m && a[i][0] === b[j][0]) {
      i++;
      j++;
      continue;
    }
    const p = i,
      q = j;
    while ((i < n || j < m) && !(i < n && j < m && a[i][0] === b[j][0])) {
      const k = index(i, j);
      if (j === m || (i < n && table[k + stride] >= table[k + 1])) i++;
      else j++;
    }
    record(p, q);
  }
  return edits;
}
