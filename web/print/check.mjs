// Proves that the finished files read: turns each PDF into a picture with one library (pdf.js) and reads
// the QR in it with two others (jsQR, and ZXing, which many Android scanners are made from). None of them
// had a part in making it.
//   node check.mjs [folder]      with a folder, the pictures are also saved there
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createCanvas } from '@napi-rs/canvas';
import * as zxing from '@zxing/library';
import jsQR from 'jsqr';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';

import { ADDRESS, PIECES } from './make.mjs';

const folder = process.argv[2];
if (folder) mkdirSync(folder, { recursive: true });
const PICTURES = [OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject];

async function picture(page, dpi, blur = 0) {
  const viewport = page.getViewport({ scale: dpi / 72 });
  const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height));
  await page.render({ canvasContext: canvas.getContext('2d'), viewport, background: '#fff' }).promise;
  if (!blur) return canvas;
  const soft = createCanvas(canvas.width, canvas.height);
  const context = soft.getContext('2d');
  context.filter = `blur(${blur}px)`;
  context.drawImage(canvas, 0, 0);
  return soft;
}

/** What each reader finds. The whole page goes in, not a cut-out of the QR. */
function read(canvas) {
  const { width, height } = canvas;
  const { data } = canvas.getContext('2d').getImageData(0, 0, width, height);
  const found = jsQR(data, width, height, { inversionAttempts: 'dontInvert' });
  const grey = new Uint8ClampedArray(width * height);
  for (let i = 0; i < grey.length; i++) grey[i] = (data[4 * i] + 2 * data[4 * i + 1] + data[4 * i + 2]) / 4;
  const bitmap = new zxing.BinaryBitmap(new zxing.HybridBinarizer(new zxing.RGBLuminanceSource(grey, width, height)));
  let other;
  try {
    other = new zxing.QRCodeReader().decode(bitmap).getText();
  } catch {
    other = undefined;
  }
  return { jsQR: found?.data, ZXing: other, corners: found?.location };
}

let failed = false;
for (const { file, width, height, qr, qrAtLeast } of PIECES) {
  const data = new Uint8Array(readFileSync(fileURLToPath(new URL(file, import.meta.url))));
  const page = await (await getDocument({ data, verbosity: 0 }).promise).getPage(1);
  const say = (ok, text) => {
    failed ||= !ok;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${file}: ${text}`);
  };

  const { fnArray } = await page.getOperatorList();
  say(!fnArray.some((op) => op === OPS.setFont || PICTURES.includes(op)), 'no font and no picture in the file');

  for (const [name, dpi, blur] of [
    ['full size, 300 dots an inch', 300, 0],
    ['half', 150, 0],
    ['half, out of focus', 150, 0.25],
    ['a third', 100, 0],
    ['small, as from across a table', 60, 0],
  ]) {
    // `blur` is in squares of the QR.
    const canvas = await picture(page, dpi, (blur * qr * dpi) / 25.4 / 33);
    const { corners, ...found } = read(canvas);
    const pixels = corners
      ? Math.hypot(corners.topRightCorner.x - corners.topLeftCorner.x, corners.topRightCorner.y - corners.topLeftCorner.y)
      : 0;
    for (const [reader, text] of Object.entries(found)) {
      say(text === ADDRESS, `${name} (QR ${Math.round(pixels)} pixels), ${reader}: ${text ?? 'nothing found'}`);
    }
    if (dpi === 300 && !blur) {
      const mm = (pixels / dpi) * 25.4;
      say(mm >= qrAtLeast, `the QR is ${mm.toFixed(1)} mm wide, at least ${qrAtLeast}`);
      if (folder) {
        const [left, bottom, right, top] = page.view;
        const [x, y] = [(right - left) / 72 * dpi, (top - bottom) / 72 * dpi].map((all, i) => (all - ([width, height][i] / 25.4) * dpi) / 2);
        const cut = createCanvas(Math.round((width / 25.4) * dpi), Math.round((height / 25.4) * dpi));
        cut.getContext('2d').drawImage(canvas, -x, -y);
        writeFileSync(join(folder, `${basename(file, '.pdf')}-with-cut-marks.png`), canvas.toBuffer('image/png'));
        writeFileSync(join(folder, `${basename(file, '.pdf')}.png`), cut.toBuffer('image/png'));
      }
    }
  }
}
if (failed) process.exit(1);
