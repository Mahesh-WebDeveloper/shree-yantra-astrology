const { execFile } = require('node:child_process');
const path = require('node:path');
const sharp = require('sharp');

const script = path.resolve(__dirname, '../../scripts/palm_orientation.py');

async function inspectPalmPhoto(image, signal) {
  const { PALM_LANDMARK_PYTHON: python, PALM_LANDMARK_MODEL: model } = process.env;
  if (!python || !model || signal?.aborted) return null;
  const thumbnail = await sharp(image).resize(640, 640, { fit: 'inside', withoutEnlargement: true }).jpeg().toBuffer();
  try {
    return await new Promise((resolve) => {
      const child = execFile(python, [script, model], { signal, timeout: 4500, maxBuffer: 64 * 1024, windowsHide: true }, (error, output) => {
        if (error) {
          if (!signal?.aborted) console.warn('[palm] Local orientation unavailable');
          resolve(null);
          return;
        }
        try {
          const result = JSON.parse(output);
          if (result?.multiple === true) return resolve({ multiple: true });
          if (result?.found === false) return resolve({ found: false });
          const angle = result?.rotation;
          resolve(Number.isInteger(angle) && Math.abs(angle) <= 180 ? result : null);
        } catch {
          resolve(null);
        }
      });
      child.stdin.on('error', () => {});
      child.stdin.end(thumbnail);
    });
  } finally {
    thumbnail.fill(0);
  }
}

module.exports = { inspectPalmPhoto };
