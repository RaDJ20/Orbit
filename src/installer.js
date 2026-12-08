// Installer, mettre à jour, lancer et désinstaller les applications.
const { execFile, spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const run = (cmd, args, opts = {}) => new Promise(res => execFile(cmd, args, { windowsHide: true, maxBuffer: 8 << 20, ...opts }, (err, out) => res({ err, out: out || '' })));
const expand = p => p.replace(/%([^%]+)%/g, (_, k) => process.env[k] || '');

/* Lit les programmes installés dans le registre (clés « Uninstall ») et cherche celui qui porte ce nom */
async function regFind(name) {
  const roots = ['HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall', 'HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall', 'HKLM\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall'];
  for (const root of roots) {
    const { out } = await run('reg', ['query', root, '/s', '/f', name, '/d']);
    const keys = out.split(/\r?\n/).filter(l => /^HKEY_/.test(l));
    for (const key of keys) {
      const { out: o2 } = await run('reg', ['query', key]);
      const v = {};
      for (const l of o2.split(/\r?\n/)) { const m = l.match(/^\s+(\S+)\s+REG_\w+\s+(.*)$/); if (m) v[m[1]] = m[2].trim(); }
      const dn = (v.DisplayName || '').toLowerCase(), n = name.toLowerCase();
      if (dn === n || dn.startsWith(n + ' ')) return v; // ex. « FrameX 1.0.23 »
    }
  }
  return null;
}

function cleanPath(s) { return (s || '').replace(/^"|"(,\d+)?$|,\d+$/g, '').replace(/"/g, '').trim(); }

/* Où se trouve l'appli sur ce PC ? Renvoie { path, version } ou null */
async function detect(app, appsDir) {
  if (app.type === 'portable') {
    const p = path.join(appsDir, app.id, app.exe);
    return fs.existsSync(p) ? { path: p } : null;
  }
  let v = null; // regName peut être une liste (ancien nom accepté)
  for (const n of [].concat(app.regName || [])) { v = await regFind(n); if (v) break; }
  const cands = [];
  if (v) {
    if (v.InstallLocation) cands.push(path.join(cleanPath(v.InstallLocation), app.exe));
    if (v.DisplayIcon) { const d = cleanPath(v.DisplayIcon); cands.push(d.toLowerCase().endsWith('.exe') && path.basename(d).toLowerCase() === app.exe.toLowerCase() ? d : path.join(path.dirname(d), app.exe)); }
  }
  for (const d of [].concat(app.defaultDir || [])) cands.push(path.join(expand(d), app.exe));
  const p = cands.find(c => c && fs.existsSync(c));
  if (!p) return null;
  return { path: p, version: v && v.DisplayVersion, uninstall: v && (v.QuietUninstallString || v.UninstallString) };
}

async function isRunning(exe) {
  const { out } = await run('tasklist', ['/FI', `IMAGENAME eq ${exe}`, '/NH', '/FO', 'CSV']);
  return out.toLowerCase().includes('"' + exe.toLowerCase() + '"');
}
async function kill(exe) { await run('taskkill', ['/IM', exe, '/F', '/T']); await new Promise(r => setTimeout(r, 800)); }

/* Pose la nouvelle version à partir du fichier téléchargé */
async function install(app, file, appsDir) {
  if (app.type === 'portable') {
    const dir = path.join(appsDir, app.id); fs.mkdirSync(dir, { recursive: true });
    const target = path.join(dir, app.exe), old = target + '.old';
    try { fs.rmSync(old, { force: true }); } catch (e) {}
    if (fs.existsSync(target)) fs.renameSync(target, old); // l'ancienne version est gardée en secours
    try { fs.copyFileSync(file, target); } catch (e) { if (fs.existsSync(old)) fs.renameSync(old, target); throw e; }
    return target;
  }
  const args = app.type === 'inno' ? ['/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/SP-'] : ['/S', '/currentuser'];
  // dossier d'installation choisi (ex. sur D:) ; /D= doit être le dernier argument et sans espace
  if (app.type === 'nsis' && app.installDir) {
    const dir = expand(app.installDir);
    if (!/\s/.test(dir) && fs.existsSync(path.parse(dir).root)) args.push('/D=' + dir);
  }
  const code = await new Promise((res, rej) => {
    const p = spawn(file, args, { windowsHide: true });
    p.on('error', rej); p.on('exit', res);
  });
  if (code !== 0) throw new Error('L’installation a échoué (code ' + code + ')');
  // l'installateur Inno de CreatorDesk relance l'appli tout seul : rien à faire
  const d = await detect(app, appsDir);
  if (!d) throw new Error('Installée, mais introuvable sur le PC');
  return d.path;
}

function launch(exePath) {
  const p = spawn(exePath, [], { detached: true, stdio: 'ignore', cwd: path.dirname(exePath) });
  p.unref();
}

async function uninstall(app, appsDir) {
  if (app.type === 'portable') { fs.rmSync(path.join(appsDir, app.id), { recursive: true, force: true }); return; }
  const d = await detect(app, appsDir);
  if (!d || !d.uninstall) throw new Error('Désinstalleur introuvable : passe par Paramètres Windows > Applications');
  const m = d.uninstall.match(/^"([^"]+)"\s*(.*)$/) || d.uninstall.match(/^(\S+)\s*(.*)$/);
  const exe = m[1]; let args = (m[2] || '').split(/\s+/).filter(Boolean);
  if (app.type === 'inno') args = ['/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART'];
  else if (!args.includes('/S')) args.push('/S');
  const code = await new Promise((res, rej) => { const p = spawn(exe, args, { windowsHide: true }); p.on('error', rej); p.on('exit', res); });
  if (code !== 0) throw new Error('La désinstallation a échoué (code ' + code + ')');
}

module.exports = { detect, isRunning, kill, install, launch, uninstall };
