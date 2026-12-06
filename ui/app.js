/* Interface d'Orbit */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const O = window.orbit;
let lastHero = '', apps = [], settings = {}, cur = localStorage.getItem('orbit-cur') || 'framex', prog = {}, running = {}, showAll = false;

const mo = b => b >= 1048576 ? (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + ' Mo' : Math.max(1, Math.round(b / 1024)) + ' Ko';
const day = d => d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
const ago = d => { if (!d) return ''; const s = (Date.now() - new Date(d)) / 1000; if (s < 3600) return 'il y a ' + Math.max(1, Math.round(s / 60)) + ' min'; if (s < 86400) return 'il y a ' + Math.round(s / 3600) + ' h'; const j = Math.round(s / 86400); return j < 31 ? 'il y a ' + j + ' j' : day(d); };

function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; $('#toasts').appendChild(d); setTimeout(() => d.remove(), 4200); }

/* Emojis des nouveautés : choisis d'après les mots du texte (le premier qui correspond) */
const EMO = [
  [/corrig|répar|bug|plant|régl|ne .* plus|fix/i, '🐛'],
  [/nouveau nom|renomm|s.appelle|logo|icône/i, '🏷️'],
  [/design|refonte|nouveau look|interface|thème|couleur|style|animation|joli/i, '🎨'],
  [/rapide|vitesse|fluide|performance|optimis|léger/i, '⚡'],
  [/mise à jour|mises à jour|update|installat/i, '🔄'],
  [/connexion|connecte|qr|sécur|secret|mot de passe|compte|clé/i, '🔐'],
  [/statisti|graphique|chiffre|abonn/i, '📊'],
  [/commentaire|communaut/i, '💬'],
  [/musique|audio|son|voix|playlist|paroles/i, '🎵'],
  [/vidéo|short|miniature|montage|export|effet|import/i, '🎬'],
  [/écran|recopie|4k|affich/i, '🖥️'],
  [/direct|live/i, '🔴'],
  [/widget/i, '🧩'],
  [/revenu|monétis/i, '💰'],
  [/iphone|téléphone|mobile|ios|android/i, '📱'],
  [/\bpc\b|windows|bureau/i, '💻'],
  [/notification|alerte/i, '🔔'],
  [/release|github|build|publi/i, '📦'],
];
const EMO_RX = /^(\p{Extended_Pictographic}|\p{Regional_Indicator})(\uFE0F|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*\s*/u;
function emo(t, fallback) {
  const m = t.match(EMO_RX);
  if (m) return [m[0].trim(), t.slice(m[0].length)];
  for (const [rx, e] of EMO) if (rx.test(t)) return [e, t];
  return [fallback, t];
}
const withEmo = (t, fb, inl) => { const [e, rest] = emo(t, fb); return `<span class="em">${e}</span><span>${inl(rest)}</span>`; };

/* Nom lisible d'une version : « build-14 » → « Build 14 », « v1.2.3 » → « v1.2.3 » */
const prettyTag = t => String(t || '').replace(/^build-(\d+)$/i, 'Build $1');
/* Titre d'une version : le nom de la release, sauf s'il ne fait que répéter l'appli + le numéro */
function noteTitle(a, n, i) {
  const name = String(n.name || '').trim();
  const generic = !name || name === n.tag || /^[\w\s-]*\(?\s*(build|v(ersion)?)\s*[-\d.]+\s*\)?$/i.test(name) || /\(build \d+\)$/i.test(name);
  if (!generic) return name;
  const h = String(n.body || '').replace(/\r/g, '').split('\n').map(l => l.trim()).find(l => l && !/^#+\s*(🎉\s*)?(nouveautés|.*· build \d+)\s*$/i.test(l));
  const first = h ? h.replace(/^#+\s*/, '').replace(/^[-*]\s+/, '') : '';
  return first && first.length < 90 ? first : (i === 0 ? 'Dernière version' : 'Version ' + prettyTag(n.tag));
}

/* Texte des nouveautés (format Markdown simple des Releases), décoré d'emojis */
function md(s, skipTitle) {
  const lines = String(s || '').replace(/\r/g, '').split('\n'); let h = '', ul = false, skipped = false;
  const inl = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\s)_(.+?)_(?=\s|$|[.,])/g, '$1<i>$2</i>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  for (let l of lines) {
    l = l.trimEnd();
    if (/^-{3,}$/.test(l.trim())) break; // la suite des notes = mode d'emploi d'installation : inutile ici
    if (/^#+\s*(🎉\s*)?Nouveautés\s*$/i.test(l) || /^#+\s*🎉.*· build \d+\s*$/i.test(l)) continue;
    // le titre de la carte reprend déjà la première ligne : on ne la répète pas
    if (skipTitle && !skipped && l.trim()) { skipped = true; if (l.replace(/^#+\s*/, '').replace(/^[-*]\s+/, '').trim() === skipTitle) continue; }
    l = l.replace(/^(#+\s+)+/, m => '#'.repeat(Math.min(6, (m.match(/#/g) || []).length)) + ' ').replace(/^#{2,}/, '###');
    if (/^\s*[-*] /.test(l)) { if (!ul) { h += '<ul>'; ul = true; } h += '<li>' + withEmo(l.replace(/^\s*[-*] /, ''), '✨', inl) + '</li>'; continue; }
    if (ul && l.trim() && !/^#/.test(l)) { h = h.replace(/<\/span><\/li>$/, ' ' + inl(l.trim()) + '</span></li>'); continue; } // suite d'une ligne de liste
    if (ul) { h += '</ul>'; ul = false; }
    if (/^#{1,6} /.test(l)) h += '<h4>' + withEmo(l.replace(/^#+ /, ''), '✨', inl) + '</h4>';
    else if (/^Co-Authored-By|^Signed-off-by|^\*\*Full Changelog|^Full Changelog/i.test(l)) continue;
    else if (/^[💻📱].*·/u.test(l.trim())) h += '<p class="foot">' + inl(l) + '</p>';
    else if (l.trim()) h += '<p>' + inl(l) + '</p>';
  }
  if (ul) h += '</ul>';
  return h || '<p>✨ Améliorations et corrections.</p>';
}

function status(a) {
  if (prog[a.id]) { const p = prog[a.id]; return p.phase === 'download' ? 'Téléchargement… ' + Math.round(p.pct * 100) + ' %' : p.phase === 'uninstall' ? 'Désinstallation…' : 'Installation…'; }
  if (!a.installed) return a.latest ? 'Pas installée' : (a.error ? 'Indisponible' : 'Pas installée');
  if (a.update) return a.unknownVersion ? 'Mise à jour possible' : 'Mise à jour : ' + prettyTag(a.latest.tag);
  return 'À jour · ' + prettyTag(a.tag || '');
}

function drawList() {
  $('#list').innerHTML = apps.map(a => {
    const p = prog[a.id];
    return `<button class="it ${a.id === cur ? 'on' : ''}" data-id="${a.id}"><img src="icons/${a.id}.png" alt=""><div style="min-width:0"><b>${esc(a.name)}</b><small class="${a.update && !p ? 'up' : 'ok'}">${esc(status(a))}</small></div>
      ${a.update && !p ? '<span class="dot"></span>' : ''}${p && p.phase === 'download' ? `<span class="mini"><i style="width:${(p.pct * 100).toFixed(1)}%"></i></span>` : ''}</button>`;
  }).join('');
  const n = apps.filter(a => a.update && !a.unknownVersion && !prog[a.id]).length;
  $('#updAll').hidden = !n; $('#updAll').textContent = `Tout mettre à jour (${n})`;
}

function drawMain() {
  const a = apps.find(x => x.id === cur) || apps[0]; if (!a) return;
  document.documentElement.style.setProperty('--acc', a.color); document.documentElement.style.setProperty('--acc2', a.color2);
  const p = prog[a.id];
  let btn;
  if (p) btn = `<button class="big run"><span class="fill" style="width:${p.phase === 'download' ? (p.pct * 100).toFixed(1) : 100}%;opacity:.35"></span><span>${esc(status(a))}</span></button>`;
  else if (!a.installed) btn = `<button class="big" data-a="install" ${a.latest ? '' : 'disabled'}><span>Installer</span></button>`;
  else if (a.update) btn = `<button class="big up" data-a="update"><span>Mettre à jour</span></button>`;
  else btn = `<button class="big" data-a="launch"><span>▶  Lancer</span></button>`;
  const chips = [];
  if (a.installed) chips.push(a.tag ? `<span class="chip ok">✓ Installée · ${esc(prettyTag(a.tag))}</span>` : `<span class="chip">Installée · version inconnue</span>`);
  if (a.latest) chips.push(`<span class="chip ${a.update ? 'up' : ''}">${a.update ? '🆕' : '📦'} Dernière version ${esc(prettyTag(a.latest.tag))} · ${esc(ago(a.latest.date))}</span>`);
  if (a.latest && a.latest.size) chips.push(`<span class="chip">${mo(a.latest.size)}</span>`);
  chips.push(`<span class="chip">${a.type === 'portable' ? 'Sans installation' : 'Installée dans Windows'}</span>`);
  const sub = a.update && !p ? (a.unknownVersion ? 'Orbit ne connaît pas la version installée : mets-la à jour pour être sûr d’avoir la dernière.' : `Ta version : ${esc(prettyTag(a.tag))} → nouvelle version : ${esc(prettyTag(a.latest.tag))}`) : (!a.installed && a.latest ? `Téléchargement de ${mo(a.latest.size)}, puis installation automatique.` : '');
  const notes = showAll ? a.notes : a.notes.slice(0, 3);
  const still = lastHero === a.id; lastHero = a.id;
  $('#main').innerHTML = `<section class="hero ${still ? 'still' : ''}"><img src="icons/${a.id}.png" alt=""><div><div class="kick">${esc(a.tagline)}</div><h1>${esc(a.name)}</h1><p>${esc(a.desc)}</p><div class="chips">${chips.join('')}</div></div></section>
    <div class="acts">${btn}
      ${a.installed && a.update && !p ? `<button class="ghost" data-a="launch">Lancer sans mettre à jour</button>` : ''}
      ${a.installed && !p ? `<button class="ghost" data-a="folder" title="Ouvrir le dossier"><svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>Dossier</button>
        <button class="ghost danger" data-a="uninstall" title="Désinstaller"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>Désinstaller</button>` : ''}
    </div><div class="sub">${sub}</div>
    ${a.error ? `<div class="err">⚠ ${esc(a.error)}</div>` : ''}
    <div class="secT"><h2>✨ Nouveautés</h2><button data-a="github">Voir sur GitHub ↗</button></div>
    <div class="notes">${notes.length ? notes.map((n, i) => { const t = noteTitle(a, n, i); return `<article class="note ${i === 0 ? 'first' : ''}"><div class="nh"><span class="tag ${i === 0 ? 'new' : ''}">${i === 0 ? '🆕 ' : ''}${esc(prettyTag(n.tag))}</span><b>${esc(t)}</b><small>${esc(day(n.date))}</small></div><div class="md">${md(n.body, t)}</div></article>`; }).join('')
      : `<div class="note"><p class="md">${a.error ? 'Impossible de lire les nouveautés pour le moment.' : 'Chargement des nouveautés…'}</p></div>`}
      ${a.notes.length > 3 ? `<button class="more" data-a="toggle">${showAll ? 'Voir moins' : 'Voir les versions précédentes'}</button>` : ''}</div>`;
}
const draw = () => { drawList(); drawMain(); };

async function load(refresh) {
  if (refresh) $('#refresh').classList.add('spin');
  try { const r = await O.list(refresh); apps = r.apps; settings = r.settings; $('#ver').textContent = 'Orbit ' + r.version; if (!r.token) toast('Clé d’accès GitHub manquante : les mises à jour sont indisponibles.'); }
  catch (e) { toast('Erreur : ' + e.message); }
  $('#refresh').classList.remove('spin'); draw();
}

async function act(id, what) {
  const a = apps.find(x => x.id === id);
  if (what === 'launch') { const r = await O.launch(id); if (r.error) toast(r.error); else toast(a.name + ' se lance…'); return; }
  if (what === 'folder') return O.folder(id);
  if (what === 'github') return O.github(id);
  if (what === 'toggle') { showAll = !showAll; return drawMain(); }
  if (what === 'uninstall') { if (!await ask('Désinstaller ' + a.name + ' ?', 'L’application sera retirée de ce PC. Tu pourras la réinstaller depuis Orbit.', 'Désinstaller')) return; const r = await O.uninstall(id); if (r.error) toast(r.error); else if (r.ok) toast(a.name + ' a été désinstallée'); return load(false); }
  if (what === 'install' || what === 'update') {
    prog[id] = { phase: 'download', pct: 0 }; draw();
    let r = await O.update(id, false);
    if (r.needClose) {
      delete prog[id]; draw();
      if (!await ask(`${a.name} est ouverte`, `Pour la mettre à jour, Orbit doit la fermer. Pense à enregistrer ton travail avant.`, 'Fermer et mettre à jour')) return;
      prog[id] = { phase: 'download', pct: 0 }; draw(); r = await O.update(id, true);
    }
    delete prog[id];
    if (r.error) toast(a.name + ' : ' + r.error); else if (r.ok) toast(`${a.name} ${what === 'install' ? 'est installée' : 'est à jour'} (${r.tag})`);
    await load(false);
  }
}

function ask(title, text, ok) {
  return new Promise(res => {
    const m = $('#modal'); m.hidden = false;
    m.innerHTML = `<div class="box"><h3>${esc(title)}</h3><p style="color:#b9b9c3">${esc(text)}</p><div class="boxB" style="gap:8px"><button class="no" style="background:#ffffff12;color:#fff">Annuler</button><button class="ok">${esc(ok)}</button></div></div>`;
    const done = v => { m.hidden = true; m.innerHTML = ''; res(v); };
    m.querySelector('.no').onclick = () => done(false); m.querySelector('.ok').onclick = () => done(true); m.onclick = e => { if (e.target === m) done(false); };
  });
}

function openSettings() {
  const m = $('#modal'); m.hidden = false;
  const rows = [['autoUpdate', 'Mettre à jour automatiquement', 'Quand une nouvelle version sort, Orbit l’installe tout seul (sauf si l’appli est ouverte).'],
    ['minimizeOnLaunch', 'Réduire Orbit au lancement', 'Orbit se range dans la barre des tâches quand tu lances une appli.'],
    ['startWithWindows', 'Démarrer avec Windows', 'Orbit s’ouvre au démarrage du PC et vérifie les mises à jour.']];
  const draw2 = () => { m.innerHTML = `<div class="box"><h3>Réglages</h3>${rows.map(([k, t, s]) => `<div class="row"><div><b>${t}</b><small>${s}</small></div><button class="sw ${settings[k] ? 'on' : ''}" data-k="${k}"></button></div>`).join('')}<div class="boxB"><button class="ok">Terminé</button></div></div>`; };
  draw2();
  m.onclick = async e => { const s = e.target.closest('[data-k]'); if (s) { settings = await O.settings({ [s.dataset.k]: !settings[s.dataset.k] }); draw2(); if (s.dataset.k === 'autoUpdate' && settings.autoUpdate) O.autoUpdate(); return; }
    if (e.target === m || e.target.closest('.ok')) { m.hidden = true; m.innerHTML = ''; } };
}

$('#list').onclick = e => { const b = e.target.closest('[data-id]'); if (!b) return; cur = b.dataset.id; showAll = false; localStorage.setItem('orbit-cur', cur); draw(); $('#main').scrollTop = 0; };
$('#main').onclick = e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) act(cur, b.dataset.a); };
$('#refresh').onclick = () => load(true);
$('#setBtn').onclick = openSettings;
$('#updAll').onclick = async () => { for (const a of apps.filter(x => x.update && !x.unknownVersion)) await act(a.id, 'update'); };
document.querySelectorAll('[data-w]').forEach(b => b.onclick = () => O.win(b.dataset.w));
/* Progression : on ne touche qu'à la barre et au texte, sans redessiner la page
   (sinon le bandeau avec l'icône et le nom clignotait à chaque pourcentage). */
function patchProgress(p) {
  const a = apps.find(x => x.id === p.id); if (!a) return false;
  const pct = p.phase === 'download' ? (p.pct * 100).toFixed(1) : 100;
  const it = document.querySelector(`.it[data-id="${p.id}"]`);
  if (!it) return false;
  const small = it.querySelector('small'), mini = it.querySelector('.mini i');
  if (small) small.textContent = status(a);
  if (p.phase === 'download' && !mini) return false;
  if (mini) mini.style.width = pct + '%';
  if (p.id === cur) {
    const fill = document.querySelector('#main .big.run .fill'), label = document.querySelector('#main .big.run span:last-child');
    if (!fill || !label) return false;
    fill.style.width = pct + '%'; label.textContent = status(a);
  }
  return true;
}
O.on('progress', p => {
  const before = prog[p.id];
  if (p.phase === 'done') { delete prog[p.id]; return draw(); }
  prog[p.id] = p;
  if (before && before.phase === p.phase && patchProgress(p)) return;
  draw();
});
O.on('toast', toast);
O.on('refresh', () => load(false));
O.on('self', s => { const b = $('#selfBox'); b.hidden = false;
  b.innerHTML = s.state === 'ready' ? `<b>Orbit ${esc(s.version)} est prêt</b><div style="color:#8b8b96">Redémarre pour l’utiliser.</div><button id="selfGo">Redémarrer Orbit</button>` : `Mise à jour d’Orbit… ${s.pct ? Math.round(s.pct * 100) + ' %' : ''}`;
  const g = $('#selfGo'); if (g) g.onclick = () => O.selfInstall(); });

load(true).then(() => O.autoUpdate());
