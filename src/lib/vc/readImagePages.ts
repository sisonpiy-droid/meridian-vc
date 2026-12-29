// Reads picture-only PDF pages inside the browser. The page images never leave the computer:
// the reader and its English data are served from this site (see scripts/copy-ocr.mjs).

import type { PdfText } from './pdfAccounts';

const SCALE = 2.5;
const MIN_CONFIDENCE = 55;

/**
 * The reader does not know the rupee sign and turns it into a digit or letter. When the first mark of a number is
 * much less certain than the rest, treat it as the sign. A person confirms every figure read this way.
 */
function fixRupee(w: { text: string; symbols: Array<{ text: string; confidence: number }> }): string {
  if (!/^[^\s\d.,]?\d[\d,.]*$|^[^\s]\d[\d,.]*$/.test(w.text) || w.symbols.length < 2) return w.text;
  const [first, ...rest] = w.symbols;
  const others = rest.reduce((t, k) => t + k.confidence, 0) / rest.length;
  if (/[$€£₹(~+-]/.test(first.text)) return w.text;
  return !/\d/.test(first.text) || first.confidence < others - 8 ? `₹${w.text.slice(first.text.length)}` : w.text;
}

export function imagePageReader(onPage: (done: number, total: number) => void, onPicture: (key: string, dataUrl: string) => void) {
  return async (pdf: Uint8Array, pages: number[], fileName: string): Promise<Map<number, PdfText[]>> => {
    const [{ getDocumentProxy }, { createWorker }] = await Promise.all([import('unpdf'), import('tesseract.js')]);
    const doc = await getDocumentProxy(new Uint8Array(pdf));
    const worker = await createWorker('eng', 1, { workerPath: '/ocr/worker.min.js', corePath: '/ocr', langPath: '/ocr' });
    const out = new Map<number, PdfText[]>();
    try {
      for (const [i, n] of pages.entries()) {
        onPage(i + 1, pages.length);
        const page = await doc.getPage(n);
        const viewport = page.getViewport({ scale: SCALE });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }).promise;
        const { data } = await worker.recognize(canvas, {}, { blocks: true });
        const words: PdfText[] = [];
        for (const b of data.blocks ?? []) for (const p of b.paragraphs) for (const l of p.lines) for (const w of l.words) {
          // Back to page units, measured from the bottom like the PDF's own text.
          if (w.confidence >= MIN_CONFIDENCE) {
            words.push({ s: fixRupee(w), x: w.bbox.x0 / SCALE, y: (canvas.height - w.bbox.y1) / SCALE, w: (w.bbox.x1 - w.bbox.x0) / SCALE, h: (w.bbox.y1 - w.bbox.y0) / SCALE });
          }
        }
        out.set(n, words);
        onPicture(`${fileName}|${n}`, canvas.toDataURL('image/jpeg', 0.7));
        canvas.width = 0; // frees the page image straight away
      }
    } finally {
      await worker.terminate();
    }
    return out;
  };
}
