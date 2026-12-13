// Validates manifest.yml with Forge's own full validator (@forge/manifest, the one `forge lint`/`forge deploy` use),
// without a Forge login. Run in a scratch copy so the app's dependencies stay as they are:
//   cp -r manifest.yml package.json src prompts scripts /tmp/x && cd /tmp/x && npm i --legacy-peer-deps @forge/manifest
//   node scripts/check-manifest.cjs
const { FullValidationProcessor } = require('@forge/manifest');
(async () => {
  const r = await new FullValidationProcessor({}, true).process(require('path').resolve('manifest.yml'));
  console.log('success', r.success, 'errors', (r.errors || []).length);
  for (const e of r.errors || []) console.log(e.level, e.message, e.reference || '');
  process.exit(r.success ? 0 : 1);
})();
