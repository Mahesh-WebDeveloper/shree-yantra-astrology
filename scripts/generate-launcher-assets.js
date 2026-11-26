// Export the user-approved artwork without painting a tile behind it.
const path = require('node:path');
const sharp = require('../backend/node_modules/sharp');
const assets = path.resolve(__dirname, '../mobile/assets');

async function generate() {
  const { data, info } = await sharp(path.join(assets, 'launcher-mark-source.png'))
    .toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const mono = Buffer.from(data);
  for (let i = 0; i < data.length; i += 4) {
    // Remove the nearly transparent matte noise outside the petals.
    const alpha = data[i + 3] <= 16 ? 0 : Math.round((data[i + 3] - 16) * 255 / 239);
    data[i + 3] = alpha;
    // Translate warm lines and cream negative space to a single-colour stencil.
    mono[i + 3] = Math.round(alpha * (1 - data[i + 2] / 255));
    mono[i] = mono[i + 1] = mono[i + 2] = 255;
  }
  async function render(file, size, innerSize, pixels = data) {
    const mark = await sharp(pixels, { raw: info }).resize(innerSize, innerSize, { fit: 'contain', background: '#0000' }).png().toBuffer();
    const image = sharp({ create: { width: size, height: size, channels: 4, background: '#0000' } }).composite([{ input: mark, gravity: 'center' }]);
    if (file === 'play-store-icon.png') image.withIccProfile('srgb');
    await image.png().toFile(path.join(assets, file));
  }
  await Promise.all([
    render('icon.png', 1024, 1024),
    render('notification-icon.png', 96, 96, mono),
    render('play-store-icon.png', 512, 494),
    render('images/shree-yantra-logo.png', 384, 384),
    render('splash.png', 512, 512),
    render('favicon.png', 128, 128),
  ]);
}
module.exports = generate;
if (require.main === module) generate().catch(error => { console.error(error); process.exitCode = 1; });
