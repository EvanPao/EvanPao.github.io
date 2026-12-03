// Change le code d'accès : node scripts/set-pin.cjs 1234
const crypto = require('crypto'); const fs = require('fs'); const path = require('path');
const pin = process.argv[2];
if (!/^\d{4}$/.test(pin || '')) { console.error('Donne un code de 4 chiffres, ex. : node scripts/set-pin.cjs 1234'); process.exit(1); }
const salt = crypto.randomBytes(8).toString('hex');
const hash = crypto.createHash('sha256').update(salt + ':' + pin).digest('hex');
fs.writeFileSync(path.join(__dirname, '../src/config.ts'), `// Code d'accès (4 chiffres) : seule son empreinte SHA-256 est stockée ici.\n// Pour le changer : node scripts/set-pin.cjs 1234\nexport const PIN_SALT = '${salt}';\nexport const PIN_HASH = '${hash}';\n`);
console.log('Code mis à jour.');
