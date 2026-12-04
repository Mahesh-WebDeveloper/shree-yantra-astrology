const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const multer = require('multer');

const root = path.resolve(__dirname, '../../uploads/support');
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 3, fieldSize: 16 * 1024, parts: 5 },
}).single('attachment');

function supportUpload(req, res, next) {
  upload(req, res, error => {
    if (!error) return next();
    const oversized = error.code === 'LIMIT_FILE_SIZE';
    return res.status(oversized ? 413 : 400).json({
      error: oversized ? 'Attachments must be 5 MB or smaller.' : 'Could not read the attachment.',
    });
  });
}

function attachmentFormat(bytes) {
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return ['jpg', 'image/jpeg'];
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return ['png', 'image/png'];
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return ['webp', 'image/webp'];
  if (bytes.toString('ascii', 0, 5) === '%PDF-') return ['pdf', 'application/pdf'];
  throw Object.assign(new Error('Choose a JPG, PNG, WebP or PDF file.'), { status: 415 });
}

async function storeAttachment(file, messageId, originalName) {
  const [ext, mimeType] = attachmentFormat(file.buffer);
  const hash = createHash('sha256').update(file.buffer).digest('hex').slice(0, 16);
  const name = `${messageId}-${hash}.${ext}`;
  const suppliedName = typeof originalName === 'string' && originalName.trim() ? originalName : file.originalname;
  const fileName = suppliedName.normalize('NFC').replace(/[\u0000-\u001f\u007f/\\]/g, '_').trim().slice(0, 120);
  await fs.mkdir(root, { recursive: true, mode: 0o750 });
  const temporaryPath = path.join(root, `.${randomUUID()}.tmp`);
  try {
    await fs.writeFile(temporaryPath, file.buffer, { flag: 'wx', mode: 0o640 });
    // Publish the complete file atomically so a concurrent retry never reads partial data.
    await fs.link(temporaryPath, path.join(root, name)).catch(error => {
      if (error.code !== 'EEXIST') throw error;
    });
  } finally {
    await fs.unlink(temporaryPath).catch(() => {});
  }
  return { url: `/uploads/support/${name}`, type: ext === 'pdf' ? 'document' : 'image', mimeType, fileName, size: file.size };
}

function attachmentFile(message) {
  // Includes historical image URLs. Only one filename under the private directory is allowed.
  return /^\/uploads\/support\/([\w.-]+\.(?:jpe?g|png|gif|webp|pdf))$/i.exec(message?.attachment?.url || '')?.[1];
}

module.exports = { root, supportUpload, storeAttachment, attachmentFile };
