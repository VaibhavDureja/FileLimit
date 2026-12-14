import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { normalizeRotation } from './document.js';

GlobalWorkerOptions.workerSrc = workerUrl;
const assetBase = new URL('./pdf-assets/', document.baseURI).href;

export function loadPdf(data) {
  return getDocument({
    data: data.slice(), isEvalSupported: false, cMapPacked: true,
    cMapUrl: assetBase + 'cmaps/', standardFontDataUrl: assetBase + 'standard_fonts/',
    wasmUrl: assetBase + 'wasm/', iccUrl: assetBase + 'iccs/', maxImageSize: 32_000_000,
  });
}

export function pageViewport(pdfPage, page, scale = 1) {
  const rotation = normalizeRotation(pdfPage.rotate + page.rotation);
  return pdfPage.getViewport({ scale, rotation });
}

export function sizeCanvas(canvas, viewport, ratio = 1) {
  canvas.width = Math.ceil(viewport.width * ratio);
  canvas.height = Math.ceil(viewport.height * ratio);
}

export function drawMarks(canvas, viewport, marks, partial) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.scale(canvas.width / viewport.width, canvas.height / viewport.height);
  for (const mark of marks) {
    ctx.fillStyle = mark.color;
    if (mark.type === 'highlight') {
      const [a, b] = mark.corners.map(point => viewport.convertToViewportPoint(...point));
      ctx.globalAlpha = 0.32;
      ctx.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
      ctx.globalAlpha = 1;
    } else {
      const [x, y] = viewport.convertToViewportPoint(...mark.point);
      const radians = mark.angle * Math.PI / 180;
      const [a, b] = viewport.convertToViewportPoint(mark.point[0] + Math.cos(radians), mark.point[1] + Math.sin(radians));
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(b - y, a - x));
      ctx.font = `${mark.size * viewport.scale}px Arial, sans-serif`;
      ctx.fillText(mark.text, 0, 0);
      ctx.restore();
    }
  }
  if (partial) {
    const [a, b] = partial;
    ctx.fillStyle = '#ffce31';
    ctx.globalAlpha = 0.36;
    ctx.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
  }
  ctx.restore();
}
