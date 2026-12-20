// Written after packing: tells the built app where its updates are published.
const fs = require('fs');
const path = require('path');
const out = path.join(__dirname, '..', 'dist', 'ba8ba8an-win32-x64', 'resources', 'app-update.yml');
fs.writeFileSync(out, 'provider: github\nowner: Atrozy\nrepo: ba8ba8an\nupdaterCacheDirName: ba8ba8an-updater\n');
console.log('wrote', out);
