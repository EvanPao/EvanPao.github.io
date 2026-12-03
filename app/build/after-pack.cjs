// Pose l'icône Écho (et le nom) sur Echo.exe : sans ça, Windows affiche le logo Electron dans la barre des tâches.
const path = require('path');
exports.default = async function (context) {
  if (context.electronPlatformName !== 'win32') return;
  const rcedit = require('rcedit');
  const exe = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
  const v = context.packager.appInfo.version;
  await rcedit(exe, {
    icon: path.join(__dirname, 'icon.ico'),
    'file-version': v, 'product-version': v,
    'version-string': { ProductName: 'Écho', FileDescription: 'Écho', CompanyName: 'Écho', OriginalFilename: 'Echo.exe', InternalName: 'Echo' },
  });
  console.log('icône Écho posée sur', exe);
};
