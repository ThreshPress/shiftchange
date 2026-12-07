import QRCode from './vendor/qr/index.js';

export function roomQr(joinUrl) {
  // Level M, automatic version, and a four-module quiet zone.
  const code = new QRCode(-1, 0);
  code.addData(joinUrl);
  code.make();
  const size = code.getModuleCount();
  const squares = [];
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (code.isDark(row, col)) squares.push(`M${col + 4} ${row + 4}h1v1h-1z`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size + 8} ${size + 8}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="${squares.join('')}"/></svg>`;
}
