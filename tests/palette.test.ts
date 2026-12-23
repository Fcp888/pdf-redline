import { expect, it } from "vitest";
import { diffPixels } from "../src/lib/diffEngine";
import { applyPalette, inkColor, palettes } from "../src/lib/palette";

const white = [255, 255, 255, 255];
const black = [0, 0, 0, 255];
const preview = diffPixels(
  new Uint8ClampedArray([...black, ...white, ...black, ...white]),
  new Uint8ClampedArray([...white, ...black, ...black, ...white]),
  4,
  1,
  { autoAlign: false, tolerance: 0 },
);

it.each([
  ["redTeal", false],
  ["orangeBlue", false],
  ["redTeal", true],
  ["orangeBlue", true],
] as const)(
  "maps engine inks and preserves the background correctly for %s, mask %s",
  (palette, mask) => {
    const pixels = preview.overlay.slice();
    applyPalette(pixels, palette, mask);
    expect([...pixels]).toEqual([
      ...palettes[palette].remove,
      255,
      ...palettes[palette].add,
      255,
      ...(mask ? white : [54, 54, 54, 255]),
      ...white,
    ]);
    expect(preview.changed).toBe(2);
    expect(inkColor(palette, "add")).toBe(
      `rgba(${pixels.slice(4, 7).join(", ")}, 1)`,
    );
    expect(inkColor(palette, "remove")).toBe(
      `rgba(${pixels.slice(0, 3).join(", ")}, 1)`,
    );
  },
);

it("gives orange and blue at least 3:1 contrast against white and each other", () => {
  function luminance(rgb: readonly number[]) {
    const [r, g, b] = rgb
      .map((v) => v / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  const orange = luminance(palettes.orangeBlue.remove);
  const blue = luminance(palettes.orangeBlue.add);
  expect(1.05 / (orange + 0.05)).toBeGreaterThanOrEqual(3);
  expect((orange + 0.05) / (blue + 0.05)).toBeGreaterThanOrEqual(3);
});
