const sharp = require('sharp');

const names = ['a', 'b', 'c'];
const pointSchema = {
  type: 'object', additionalProperties: false,
  properties: { x: { type: 'integer' }, y: { type: 'integer' } }, required: ['x', 'y'],
};
const TRACE_SCHEMA = {
  type: 'object', additionalProperties: false,
  properties: Object.fromEntries(names.map((name) => [name, pointSchema])), required: names,
};

function tracePoints(trace) {
  const points = names.map((name) => trace?.[name]);
  if (!points.every((point) => point && [point.x, point.y].every((v) => Number.isInteger(v) && v >= 0 && v <= 1000))) return null;
  return points.map(({ x, y }) => ({ x: x / 1000, y: y / 1000 }));
}

async function verifyPalmTraces(image, observations) {
  const candidates = Object.entries(observations)
    .filter(([, line]) => line?.visibility === 'clear')
    .map(([id, line]) => [id, tracePoints(line.trace)])
    .filter(([, points]) => points);
  if (!candidates.length) return {};
  const { data, info: { width, height } } = await sharp(image)
    .resize(640, 640, { fit: 'inside', withoutEnlargement: true })
    .greyscale().raw().toBuffer({ resolveWithObject: true });
  try {
    const pixel = (x, y) => {
      const col = Math.round(x);
      const row = Math.round(y);
      return col >= 0 && col < width && row >= 0 && row < height ? data[row * width + col] : undefined;
    };
    // Require a narrow darker ridge between lighter neighbours. This rejects
    // flat skin, photo borders and shadow edges as standalone trace evidence.
    const supports = (p, q) => {
      const dx = (q.x - p.x) * (width - 1);
      const dy = (q.y - p.y) * (height - 1);
      const length = Math.hypot(dx, dy);
      if (length < Math.min(width, height) * 0.05) return false;
      const nx = -dy / length;
      const ny = dx / length;
      let supported = 0;
      for (let step = 1; step <= 11; step++) {
        const x = p.x * (width - 1) + dx * step / 12;
        const y = p.y * (height - 1) + dy * step / 12;
        for (const nudge of [0, -2, 2, -4, 4]) {
          const centerX = x + nx * nudge;
          const centerY = y + ny * nudge;
          const center = pixel(centerX, centerY);
          const left = pixel(centerX - nx * 4, centerY - ny * 4);
          const right = pixel(centerX + nx * 4, centerY + ny * 4);
          if (Math.min(left, right) - center >= 7) {
            supported++;
            break;
          }
        }
      }
      return supported >= 8;
    };
    return Object.fromEntries(candidates.filter(([, points]) => supports(points[0], points[1]) && supports(points[1], points[2])));
  } finally {
    data.fill(0);
  }
}

module.exports = { TRACE_SCHEMA, verifyPalmTraces };
