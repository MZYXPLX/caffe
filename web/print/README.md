# The printed QR for tables and the counter

One design for every café: no café's name is on it. Both open `https://thecommotion.app/get`, which leads to the right store.

| File | Size when cut | QR |
|---|---|---|
| `table-card-a6.pdf` | A6 upright, 105 x 148 mm | 56 mm |
| `counter-sign-a5.pdf` | A5 upright, 148 x 210 mm | 79 mm |

The one-time cards that staff switch on are something else: the admin prints those.

## For the print shop

Give them the PDF, never a picture of it, and say: print at 100%, not "fit to page"; 3 mm bleed on every side, cut at the marks; matt paper or matt film, because a shiny card under a lamp is hard to scan. The burgundy is `#962D4F`. Everything is a shape, so no font is needed.

Before a large order, print one of each and scan it with an iPhone and an Android phone. **Do not print before the site is live and `/get` opens.**

## Make them again

    cd web/print
    npm ci
    node make.mjs
    node check.mjs

The words, the sizes and the address are at the top of `make.mjs`. The logo is a copy of `design/logo/logo-on-light.svg`, the fonts are the site's.

`check.mjs` turns each finished PDF into pictures, from full size to small and once out of focus, and reads the whole page with two readers. All have to give exactly the address. It also fails when there is a font or a picture in a file. `node check.mjs <folder>` saves pictures of both there. CI does not run it.

**Keep the logo's icon well smaller or larger than a corner square of the QR.** It is dark, light, dark, light, dark, as they are. With the logo 60 or 70 mm wide on the A6 card, ZXing took the icon for a corner and read nothing. At 48 mm and less, and at 78 mm and more, it always read.

## Libraries

Used by these two scripts only, never by the app or the site.

| | For | Licence |
|---|---|---|
| `qrcode` | Making the QR | MIT |
| `opentype.js` | Letters as shapes | MIT |
| `pdf-lib` | Writing the PDF | MIT |
| `pdfjs-dist`, `@napi-rs/canvas` | The check: the PDF as a picture | Apache 2.0, MIT |
| `jsqr`, `@zxing/library` | The check: two readers | Apache 2.0, MIT |
