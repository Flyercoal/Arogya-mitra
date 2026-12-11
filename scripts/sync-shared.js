// Copies the shared UI strings (shared/i18n.js) to every client:
//   web/src/i18n.js and mobile/src/i18n.js   — verbatim, with a header
//   flutter_app/lib/i18n_strings.dart         — converted to a Dart map
// Run from the project root: `npm run sync`.
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const src = path.join(root, 'shared', 'i18n.js');
const text = fs.readFileSync(src, 'utf8');
const header = '// AUTO-COPIED from /shared/i18n.js — edit that file and run `npm run sync`.\n';

for (const rel of ['web/src/i18n.js', 'mobile/src/i18n.js']) {
  const dest = path.join(root, rel);
  if (!fs.existsSync(path.dirname(dest))) continue;
  fs.writeFileSync(dest, header + text);
  console.log('synced', rel);
}

(async () => {
  const flutterLib = path.join(root, 'flutter_app', 'lib');
  if (!fs.existsSync(flutterLib)) return;
  const mod = await import('data:text/javascript;base64,' + Buffer.from(text).toString('base64'));
  // JSON is a valid Dart literal once `$` (Dart interpolation) is escaped.
  const dart = (v) => JSON.stringify(v, null, 2).replace(/\$/g, '\\$');
  const out = `// GENERATED from /shared/i18n.js by \`npm run sync\` — do not edit by hand.
// ignore_for_file: lines_longer_than_80_chars

const Map<String, Map<String, String>> kStrings = ${dart(mod.STRINGS)};

const List<Map<String, String>> kUiLangs = ${dart(mod.UI_LANGS)};

const Map<String, String> kSpokenLangNames = ${dart(mod.SPOKEN_LANG_NAMES)};

/// Looks a key up in [lang], falling back to English, then to the key itself.
String tr(String lang, String key) => kStrings[lang]?[key] ?? kStrings['en']?[key] ?? key;
`;
  fs.writeFileSync(path.join(flutterLib, 'i18n_strings.dart'), out);
  console.log('synced flutter_app/lib/i18n_strings.dart');
})();
