export const palettes = {
  redTeal: { remove: [224, 33, 79], add: [0, 128, 121] },
  orangeBlue: { remove: [213, 94, 0], add: [0, 46, 107] },
} as const;
export type Palette = keyof typeof palettes;

export function inkColor(palette: Palette, kind: "remove" | "add", alpha = 1) {
  return `rgba(${palettes[palette][kind].join(", ")}, ${alpha})`;
}

// Only process a copy of the engine overlay, before drawing region boxes.
// Unchanged pixels are grayscale, all other pixels use the two default inks.
export function applyPalette(
  pixels: Uint8ClampedArray,
  palette: Palette,
  mask: boolean,
) {
  const colors = palettes[palette];
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i] === pixels[i + 1]) {
      if (mask) pixels[i] = pixels[i + 1] = pixels[i + 2] = 255;
      continue;
    }
    const ink =
      pixels[i] === palettes.redTeal.remove[0] ? colors.remove : colors.add;
    pixels[i] = ink[0];
    pixels[i + 1] = ink[1];
    pixels[i + 2] = ink[2];
  }
}
