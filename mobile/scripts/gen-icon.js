const { execFileSync } = require('node:child_process');
const path = require('node:path');
const mobile = path.resolve(__dirname, '..');
const scripts = path.join(mobile, '../scripts');
execFileSync(process.execPath, [path.join(scripts, 'generate-launcher-assets.js')], { stdio: 'inherit' });
execFileSync(process.execPath, [path.join(scripts, 'sync-android-launcher-icons.js'), mobile], { stdio: 'inherit' });
