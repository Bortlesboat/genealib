// Render the same self-contained SVG used for download. SVG dimensions are
// CSS pixels (96 per inch). PNG records physical resolution in pixels/metre.
async function svgToPng(svg) {
  const dpi = 350;
  const doc = new DOMParser().parseFromString(await svg.text(), 'image/svg+xml');
  const view = doc.documentElement.viewBox.baseVal;
  const width = Math.ceil(view.width * dpi / 96);
  const height = Math.ceil(view.height * dpi / 96);
  const image = new Image();
  const url = URL.createObjectURL(svg);
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('Could not render SVG'));
      image.src = url;
    });
    const header = new Uint8Array(13);
    const size = new DataView(header.buffer);
    size.setUint32(0, width);
    size.setUint32(4, height);
    header[8] = 8;
    header[9] = 6; // RGBA
    const density = new Uint8Array(9);
    const metres = new DataView(density.buffer);
    metres.setUint32(0, Math.round(dpi / 0.0254));
    metres.setUint32(4, Math.round(dpi / 0.0254));
    density[8] = 1;
    const parts = [new Uint8Array([137,80,78,71,13,10,26,10]),
      pngChunk('IHDR', header), pngChunk('pHYs', density)];
    for (const [tag, key] of [['title', 'Title'], ['metadata', 'Description']]) {
      const value = doc.documentElement.querySelector(':scope > ' + tag)?.textContent;
      if (value) parts.push(pngChunk('iTXt', new TextEncoder().encode(key + '\0\0\0\0\0' + value)));
    }
    // All IDAT chunks form one zlib stream, even across canvas boundaries.
    const stream = pngRows(image, width, height).pipeThrough(new CompressionStream('deflate'));
    const reader = stream.getReader();
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      parts.push(pngChunk('IDAT', value));
    }
    parts.push(pngChunk('IEND', new Uint8Array()));
    return new Blob(parts, {type:'image/png'});
  } finally {
    URL.revokeObjectURL(url);
  }
}

function pngRows(image, width, height) {
  // Keep the canvas and the scanline buffer bounded even for a whole dynasty.
  const canvas = document.createElement('canvas');
  const stride = 1 + width * 4;
  canvas.width = Math.min(width, 8192);
  canvas.height = Math.min(height, 2048, Math.max(1, Math.floor(8 * 1024 * 1024 / stride)));
  const context = canvas.getContext('2d', {willReadFrequently:true});
  let top = 0, lastYield = performance.now();
  return new ReadableStream({
    async pull(controller) {
      const rows = Math.min(canvas.height, height - top);
      // The leading zero on each scanline selects PNG filter type None.
      const band = new Uint8Array(stride * rows);
      for (let x = 0; x < width; x += canvas.width) {
        const columns = Math.min(canvas.width, width - x);
        context.clearRect(0, 0, columns, rows);
        context.drawImage(image, -x, -top, width, height);
        const pixels = context.getImageData(0, 0, columns, rows).data;
        const bytes = columns * 4;
        for (let row = 0; row < rows; row++) {
          band.set(pixels.subarray(row * bytes, (row + 1) * bytes), row * stride + 1 + x * 4);
        }
      }
      controller.enqueue(band);
      top += rows;
      if (top === height) {
        controller.close();
        canvas.width = 0;
      } else if (performance.now() - lastYield > 50) {
        // Let the browser paint and respond to input during large exports.
        await new Promise(resolve => setTimeout(resolve, 0));
        lastYield = performance.now();
      }
    }
  });
}

const pngCrcTable = Uint32Array.from({length:256}, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
  return n;
});

function pngChunk(type, data) {
  const chunk = new Uint8Array(data.length + 12);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  chunk.set(new TextEncoder().encode(type), 4);
  chunk.set(data, 8);
  // PNG checksums cover the type and payload, excluding the length.
  let crc = 0xffffffff;
  for (let i = 4; i < chunk.length - 4; i++) crc = pngCrcTable[(crc ^ chunk[i]) & 255] ^ (crc >>> 8);
  view.setUint32(chunk.length - 4, crc ^ 0xffffffff);
  return chunk;
}
