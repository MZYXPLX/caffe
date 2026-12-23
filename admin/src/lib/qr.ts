// A QR code as one SVG path, a unit square for each dark module.

import qrcode from 'qrcode-generator';

export type Qr = { size: number; path: string };

/** Medium error correction: a card on a café table gets scratched and stained. */
export function qrCode(value: string): Qr {
  const code = qrcode(0, 'M');
  code.addData(value);
  code.make();
  const size = code.getModuleCount();
  let path = '';
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (!code.isDark(y, x)) continue;
      const from = x;
      while (x + 1 < size && code.isDark(y, x + 1)) x += 1;
      const width = x - from + 1;
      path += `M${from} ${y}h${width}v1h-${width}z`;
    }
  }
  return { size, path };
}
