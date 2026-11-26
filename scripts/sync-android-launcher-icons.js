// Keep the stable native Android project in sync with Expo's launcher assets.
const fs = require('fs');
const path = require('path');

async function main() {
  const projectRoot = path.resolve(process.argv[2] || '');
  const config = require(path.join(projectRoot, 'app.json')).expo;
  const { setIconAsync } = require(path.join(projectRoot, 'node_modules/@expo/prebuild-config/build/plugins/icons/withAndroidIcons'));
  // AdaptiveIconDrawable paints an opaque black layer even with a transparent
  // background. Use the standard launcher bitmap to preserve the artwork's alpha.
  const icon = config.android?.icon || config.icon;
  if (!icon) throw new Error('Missing app icon in app.json.');
  await setIconAsync(projectRoot, { icon: path.resolve(projectRoot, icon), isAdaptive: false });

  const notifications = config.plugins.find(plugin => Array.isArray(plugin) && plugin[0] === 'expo-notifications')?.[1];
  if (notifications?.icon) {
    const { setNotificationIconAsync } = require(path.join(projectRoot, 'node_modules/expo-notifications/plugin/build/withNotificationsAndroid'));
    await setNotificationIconAsync(projectRoot, path.resolve(projectRoot, notifications.icon));
  }

  // The APK builder keeps an existing native project: splash images also need
  // explicit regeneration, just like launcher mipmaps.
  const splash = config.plugins.find(plugin => Array.isArray(plugin) && plugin[0] === 'expo-splash-screen')?.[1];
  if (splash?.image && splash?.backgroundColor) {
    const { setSplashImageDrawablesForThemeAsync } = require(path.join(projectRoot, 'node_modules/@expo/prebuild-config/build/plugins/unversioned/expo-splash-screen/withAndroidSplashImages'));
    const image = path.resolve(projectRoot, splash.image);
    const splashConfig = { backgroundColor: splash.backgroundColor, mdpi: image, hdpi: image, xhdpi: image, xxhdpi: image, xxxhdpi: image };
    await setSplashImageDrawablesForThemeAsync(splashConfig, 'light', projectRoot, splash.imageWidth);
    await setSplashImageDrawablesForThemeAsync(splashConfig, 'dark', projectRoot, splash.imageWidth);
    for (const folder of ['values', 'values-night']) {
      const file = path.join(projectRoot, `android/app/src/main/res/${folder}/colors.xml`);
      if (!fs.existsSync(file)) continue;
      const xml = fs.readFileSync(file, 'utf8');
      fs.writeFileSync(file, xml.replace(/<color name="splashscreen_background">[^<]*<\/color>/,
        `<color name="splashscreen_background">${splash.backgroundColor}</color>`));
    }
    console.log('Native splash images and background regenerated.');
  }
  console.log('Android launcher mipmaps and notification icon regenerated.');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
