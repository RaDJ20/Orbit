/* Interface d'Orbit : accueil, bibliothèque, fiche d'appli, téléchargements et profils */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const O = window.orbit;

let apps = [], settings = {}, profiles = [], current = null, running = [], history = [], prog = {}, version = '';
let view = 'home', detail = null, stack = [], libFilter = 'all', libSort = 'recent', query = '', showAll = false;
let slide = 0, slideT = 0, heroHover = false;
const SLIDE_MS = 7000;

const mo = b => b >= 1048576 ? (b / 1048576).toFixed(b < 10485760 ? 1 : 0).replace('.', ',') + ' Mo' : Math.max(1, Math.round(b / 1024)) + ' Ko';
const day = d => d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
const ago = d => { if (!d) return ''; const s = (Date.now() - new Date(d)) / 1000; if (s < 60) return 'à l’instant'; if (s < 3600) return 'il y a ' + Math.max(1, Math.round(s / 60)) + ' min'; if (s < 86400) return 'il y a ' + Math.round(s / 3600) + ' h'; const j = Math.round(s / 86400); return j < 31 ? 'il y a ' + j + ' j' : day(d); };
const dur = s => { s = s || 0; if (s < 60) return s ? '< 1 min' : '0 min'; if (s < 3600) return Math.round(s / 60) + ' min'; const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h + ' h' + (m && h < 10 ? ' ' + String(m).padStart(2, '0') : ''); };
const byId = id => apps.find(a => a.id === id);

function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; $('#toasts').appendChild(d); setTimeout(() => d.remove(), 4200); }

/* ── Profils ── */
const GRADS = [['#22d3ee', '#6366f1'], ['#f472b6', '#8b5cf6'], ['#fbbf24', '#f97316'], ['#34d399', '#0ea5e9'], ['#fb7185', '#be123c'], ['#a3e635', '#15803d'], ['#60a5fa', '#1e40af'], ['#e879f9', '#6d28d9']];
const me = () => profiles.find(p => p.id === current) || null;
const initials = n => String(n || '?').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
const avatar = (p, cls = '') => { const g = GRADS[(p.color || 0) % 8]; return `<span class="av ${cls}" style="--a1:${g[0]};--a2:${g[1]}">${esc(initials(p.name))}</span>`; };
const stat = id => (me() && me().stats && me().stats[id]) || { launches: 0, seconds: 0, last: 0 };
const isFav = id => !!(me() && me().favorites.includes(id));
const isRun = id => running.includes(id);
const art = a => `style="--c1:${a.color};--c2:${a.color2};--bp:${a.bannerPos || 'center'}"`;
/* Fond illustré de l'appli (ui/banners/<id>.webp), sinon le dégradé de ses couleurs */
const bgi = a => a.banner ? `<img class="bgimg" src="banners/${a.id}.webp" alt="">` : '';
const hb = a => a.banner ? 'has-bg' : '';

/* ── Emojis des nouveautés : choisis d'après les mots du texte (le premier qui correspond) ── */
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
  [/profil|bibliothèque|accueil/i, '👤'],
  [/release|github|build|publi/i, '📦'],
];
const EMO_RX = /^(\p{Extended_Pictographic}|\p{Regional_Indicator})(️|‍\p{Extended_Pictographic}|\p{Emoji_Modifier})*\s*/u;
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
  const h = String(n.body || '').replace(/\r/g, '').split('\n').map(l => l.trim()).find(l => l && !/^#+\s*(🎉\s*)?(nouveautés|.*· build \d+)\s*$/i.test(l) && !/^(\*\*)?(Full Changelog|Co-Authored-By|Signed-off-by)|https?:\/\//i.test(l) && !/^-{3,}$/.test(l));
  const first = h ? h.replace(/^#+\s*/, '').replace(/^[-*]\s+/, '') : '';
  return first && first.length < 90 ? first : (i === 0 ? 'Dernière version' : 'Version ' + prettyTag(n.tag));
}
/* Court résumé texte d'une version (pour les cartes de l'accueil) */
function excerpt(n, title) {
  const lines = String(n.body || '').replace(/\r/g, '').split('\n').map(l => l.trim())
    .filter(l => l && !/^#+\s*(🎉\s*)?Nouveautés\s*$/i.test(l) && !/^(Co-Authored-By|Signed-off-by|\*\*Full|Full Changelog)/i.test(l));
  const cut = lines.findIndex(l => /^-{3,}$/.test(l)); if (cut >= 0) lines.length = cut;
  const t = lines.map(l => l.replace(/^#+\s*|^[-*]\s+/g, '').replace(/\*\*|`|_/g, '').replace(EMO_RX, '')).filter(l => l !== title).join(' · ');
  return t.length > 150 ? t.slice(0, 148).replace(/\s\S*$/, '') + '…' : t;
}

/* Texte des nouveautés (format Markdown simple des Releases), décoré d'emojis */
function md(s, skipTitle) {
  const lines = String(s || '').replace(/\r/g, '').split('\n'); let h = '', ul = false, skipped = false;
  const inl = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\s)_(.+?)_(?=\s|$|[.,])/g, '$1<i>$2</i>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  for (let l of lines) {
    l = l.trimEnd();
    if (/^-{3,}$/.test(l.trim())) break; // la suite des notes = mode d'emploi d'installation : inutile ici
    if (/^#+\s*(🎉\s*)?Nouveautés\s*$/i.test(l) || /^#+\s*🎉.*· build \d+\s*$/i.test(l)) continue;
    if (skipTitle && !skipped && l.trim()) { skipped = true; if (l.replace(/^#+\s*/, '').replace(/^[-*]\s+/, '').trim() === skipTitle) continue; }
    l = l.replace(/^(#+\s+)+/, m => '#'.repeat(Math.min(6, (m.match(/#/g) || []).length)) + ' ').replace(/^#{2,}/, '###');
    if (/^\s*[-*] /.test(l)) { if (!ul) { h += '<ul>'; ul = true; } h += '<li>' + withEmo(l.replace(/^\s*[-*] /, ''), '✨', inl) + '</li>'; continue; }
    if (ul && l.trim() && !/^#/.test(l)) { h = h.replace(/<\/span><\/li>$/, ' ' + inl(l.trim()) + '</span></li>'); continue; }
    if (ul) { h += '</ul>'; ul = false; }
    if (/^#{1,6} /.test(l)) h += '<h4>' + withEmo(l.replace(/^#+ /, ''), '✨', inl) + '</h4>';
    else if (/^Co-Authored-By|^Signed-off-by|^\*\*Full Changelog|^Full Changelog/i.test(l)) continue;
    else if (/^[💻📱].*·/u.test(l.trim())) h += '<p class="foot">' + inl(l) + '</p>';
    else if (l.trim()) h += '<p>' + inl(l) + '</p>';
  }
  if (ul) h += '</ul>';
  return h || '<p>✨ Améliorations et corrections.</p>';
}

/* ── État d'une appli et bouton d'action ── */
function status(a) {
  if (prog[a.id]) { const p = prog[a.id]; return p.phase === 'download' ? 'Téléchargement… ' + Math.round(p.pct * 100) + ' %' : p.phase === 'uninstall' ? 'Désinstallation…' : 'Installation…'; }
  if (isRun(a.id)) return 'En cours d’utilisation';
  if (!a.installed) return a.latest ? 'Pas installée' : (a.error ? 'Indisponible' : 'Pas installée');
  if (a.update) return a.unknownVersion ? 'Mise à jour possible' : 'Mise à jour : ' + prettyTag(a.latest.tag);
  return 'À jour · ' + prettyTag(a.tag || '');
}
const pct = p => p.phase === 'download' ? (p.pct * 100).toFixed(1) : 100;
function cta(a, size = '') {
  const p = prog[a.id];
  if (p) return `<button class="cta run ${size}"><i class="fill" data-pfill="${a.id}" style="width:${pct(p)}%"></i><span data-ptxt="${a.id}">${esc(status(a))}</span></button>`;
  if (isRun(a.id)) return `<button class="cta live ${size}"><span><i class="pulse"></i>En cours</span></button>`;
  if (!a.installed) return `<button class="cta ${size}" data-act="install" data-id="${a.id}" ${a.latest ? '' : 'disabled'}><span>Installer</span></button>`;
  if (a.update) return `<button class="cta up ${size}" data-act="update" data-id="${a.id}"><span>Mettre à jour</span></button>`;
  return `<button class="cta ${size}" data-act="launch" data-id="${a.id}"><span><svg viewBox="0 0 24 24" class="play"><path d="M7 4.5v15l12-7.5z"/></svg>Lancer</span></button>`;
}
const star = a => `<button class="star ${isFav(a.id) ? 'on' : ''}" data-act="fav" data-id="${a.id}" title="${isFav(a.id) ? 'Retirer des favoris' : 'Ajouter aux favoris'}"><svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.8z"/></svg></button>`;
const sectionHead = (t, more) => `<div class="secT"><h2>${t}</h2>${more || ''}</div>`;

/* Carte verticale de la bibliothèque (façon jaquette) */
function card(a) {
  const tag = prog[a.id] ? '<span class="pill acc">En cours…</span>' : isRun(a.id) ? '<span class="pill live">Ouverte</span>' : a.update ? '<span class="pill up">Mise à jour</span>' : !a.installed ? '<span class="pill">À installer</span>' : '';
  const s = stat(a.id);
  return `<article class="card" data-go="app" data-id="${a.id}">
    <div class="cart ${hb(a)}" ${art(a)}>${bgi(a)}<img class="blur" src="icons/${a.id}.png" alt=""><img class="ic" src="icons/${a.id}.png" alt="">${tag}${star(a)}
      <div class="hov">${cta(a, 'sm')}</div>${prog[a.id] ? `<span class="cbar"><i data-pfill="${a.id}" style="width:${pct(prog[a.id])}%"></i></span>` : ''}</div>
    <b>${esc(a.name)}</b><small data-ptxt="${a.id}">${esc(prog[a.id] ? status(a) : a.installed && s.seconds >= 60 ? dur(s.seconds) + ' d’utilisation' : a.tagline)}</small></article>`;
}

/* ── Pages ── */
function pageHome() {
  const P = me();
  if (!apps.length) return `<div class="loading"><span class="spinner"></span>Chargement de tes applications…</div>`;
  const feat = apps;
  if (slide >= feat.length) slide = 0;
  const hero = `<section class="hero" id="hero">
    <div class="slides">${feat.map((a, i) => `<div class="slide ${i === slide ? 'on' : ''} ${hb(a)}" ${art(a)}>
      <div class="sart">${bgi(a)}<img class="blur" src="icons/${a.id}.png" alt=""><img class="big" src="icons/${a.id}.png" alt=""></div>
      <div class="scopy">${a.banner ? `<img class="slogo" src="icons/${a.id}.png" alt="">` : ''}<span class="kick">${esc(a.tagline)}</span><h1>${esc(a.name)}</h1><p>${esc(a.desc)}</p>
        <div class="srow">${cta(a)}<button class="ghost" data-go="app" data-id="${a.id}">Voir la fiche</button>${star(a)}</div></div></div>`).join('')}</div>
    <div class="rail">${feat.map((a, i) => `<button class="ri ${i === slide ? 'on' : ''}" data-slide="${i}"><i class="tm"></i><img src="icons/${a.id}.png" alt=""><span><b>${esc(a.name)}</b><small>${esc(status(a))}</small></span></button>`).join('')}</div>
  </section>`;

  const recent = apps.filter(a => a.installed && stat(a.id).last).sort((x, y) => stat(y.id).last - stat(x.id).last).slice(0, 4);
  const resume = recent.length ? sectionHead('Reprendre', `<button class="link" data-go="library">Toute la bibliothèque ›</button>`) + `<div class="wrow">${recent.map(a => { const s = stat(a.id); return `<article class="wcard" data-go="app" data-id="${a.id}">
      <div class="wart ${hb(a)}" ${art(a)}>${bgi(a)}<img src="icons/${a.id}.png" alt=""></div>
      <div class="winfo"><b>${esc(a.name)}</b><small>${isRun(a.id) ? '<span class="dotLive"></span>Ouverte en ce moment' : 'Lancée ' + esc(ago(s.last))} · ${dur(s.seconds)}</small></div>${cta(a, 'sm')}</article>`; }).join('')}</div>` : '';

  const ups = apps.filter(a => a.update && !prog[a.id]);
  const upd = ups.length ? sectionHead('Mises à jour disponibles', ups.filter(a => !a.unknownVersion).length > 1 ? `<button class="link" data-act="updAll">Tout mettre à jour ›</button>` : '') + `<div class="ulist">${ups.map(a => `<div class="urow" data-go="app" data-id="${a.id}"><img src="icons/${a.id}.png" alt=""><div><b>${esc(a.name)}</b><small>${a.unknownVersion ? 'Version installée inconnue' : esc(prettyTag(a.tag)) + ' → ' + esc(prettyTag(a.latest.tag))} · ${a.latest.size ? mo(a.latest.size) : ''}</small></div>${cta(a, 'sm')}</div>`).join('')}</div>` : '';

  const feed = apps.filter(a => a.notes[0]).map(a => ({ a, n: a.notes[0] })).sort((x, y) => new Date(y.n.date) - new Date(x.n.date));
  const news = feed.length ? sectionHead('Dernières nouveautés') + `<div class="news">${feed.map(({ a, n }, i) => { const t = noteTitle(a, n, 0); return `<article class="ncard ${i === 0 ? 'wide' : ''}" data-go="app" data-id="${a.id}">
      <div class="nart ${hb(a)}" ${art(a)}>${bgi(a)}<img class="blur" src="icons/${a.id}.png" alt=""><img class="ic" src="icons/${a.id}.png" alt=""><span class="pill">${esc(prettyTag(n.tag))}</span></div>
      <div class="nbody"><small>${esc(a.name)} · ${esc(ago(n.date))}</small><b>${esc(t)}</b><p>${esc(excerpt(n, t))}</p></div></article>`; }).join('')}</div>` : '';

  const disc = apps.filter(a => !a.installed);
  const discover = disc.length ? sectionHead('À découvrir') + `<div class="grid">${disc.map(card).join('')}</div>` : '';

  const hello = P ? `<div class="hello">${greet()}, <b>${esc(P.name.split(' ')[0])}</b></div>` : '';
  return hello + hero + resume + upd + news + discover;
}
const greet = () => { const h = new Date().getHours(); return h < 5 ? 'Bonne nuit' : h < 18 ? 'Bonjour' : 'Bonsoir'; };

function pageLibrary() {
  const q = query.trim().toLowerCase();
  let list = apps.filter(a => !q || (a.name + ' ' + a.tagline + ' ' + a.desc).toLowerCase().includes(q));
  const counts = { all: list.length, installed: list.filter(a => a.installed).length, fav: list.filter(a => isFav(a.id)).length, updates: list.filter(a => a.update).length };
  if (libFilter === 'installed') list = list.filter(a => a.installed);
  if (libFilter === 'fav') list = list.filter(a => isFav(a.id));
  if (libFilter === 'updates') list = list.filter(a => a.update);
  const sorters = { recent: (x, y) => (stat(y.id).last - stat(x.id).last) || x.name.localeCompare(y.name), az: (x, y) => x.name.localeCompare(y.name), time: (x, y) => (stat(y.id).seconds - stat(x.id).seconds) || x.name.localeCompare(y.name) };
  list.sort(sorters[libSort]);
  const F = [['all', 'Toutes'], ['installed', 'Installées'], ['fav', 'Favoris'], ['updates', 'Mises à jour']];
  const S = [['recent', 'Récemment utilisées'], ['az', 'De A à Z'], ['time', 'Temps d’utilisation']];
  return `<div class="phead"><h1>Bibliothèque</h1><span class="count">${apps.length} applications</span></div>
    <div class="tools"><div class="chips">${F.map(([k, t]) => `<button class="fchip ${libFilter === k ? 'on' : ''}" data-filter="${k}">${t}<i>${counts[k]}</i></button>`).join('')}</div>
      <div class="sort">Trier : ${S.map(([k, t]) => `<button class="${libSort === k ? 'on' : ''}" data-sort="${k}">${t}</button>`).join('')}</div></div>
    ${q ? `<div class="qline">Résultats pour « ${esc(query.trim())} » <button class="link" data-act="clearq">Effacer</button></div>` : ''}
    ${list.length ? `<div class="grid">${list.map(card).join('')}</div>` : `<div class="empty"><b>Rien ici</b><span>${libFilter === 'fav' ? 'Clique sur l’étoile d’une appli pour l’ajouter à tes favoris.' : 'Aucune appli ne correspond.'}</span></div>`}`;
}

function pageApp() {
  const a = byId(detail); if (!a) return pageHome();
  const p = prog[a.id], s = stat(a.id);
  const notes = showAll ? a.notes : a.notes.slice(0, 3);
  const sub = a.update && !p ? (a.unknownVersion ? 'Orbit ne connaît pas la version installée : mets-la à jour pour être sûr d’avoir la dernière.' : `${esc(prettyTag(a.tag))} → ${esc(prettyTag(a.latest.tag))}`) : (!a.installed && a.latest ? `Téléchargement de ${mo(a.latest.size)}, puis installation automatique.` : '');
  const kv = [
    ['Version installée', a.installed ? (a.tag ? prettyTag(a.tag) : 'Inconnue') : '—'],
    ['Dernière version', a.latest ? prettyTag(a.latest.tag) + ' · ' + ago(a.latest.date) : '—'],
    ['Taille', a.latest && a.latest.size ? mo(a.latest.size) : '—'],
    ['Type', a.type === 'portable' ? 'Sans installation' : 'Installée dans Windows'],
  ];
  return `<section class="banner ${hb(a)}" ${art(a)}>${bgi(a)}<img class="blur" src="icons/${a.id}.png" alt=""><img class="big" src="icons/${a.id}.png" alt="">
      <div class="bcopy">${a.banner ? `<img class="slogo" src="icons/${a.id}.png" alt="">` : ''}<span class="kick">${esc(a.tagline)}</span><h1>${esc(a.name)}</h1><p>${esc(a.desc)}</p></div></section>
    <div class="detail">
      <div class="dmain">
        <div class="tiles">
          <div class="tile"><small>Ton temps d’utilisation</small><b>${dur(s.seconds)}</b></div>
          <div class="tile"><small>Lancements</small><b>${s.launches || 0}</b></div>
          <div class="tile"><small>Dernière session</small><b>${isRun(a.id) ? 'En ce moment' : s.last ? esc(ago(s.last)) : 'Jamais'}</b></div>
        </div>
        ${a.error ? `<div class="err">⚠ ${esc(a.error)}</div>` : ''}
        ${sectionHead('✨ Nouveautés', `<button class="link" data-act="github" data-id="${a.id}">Voir sur GitHub ↗</button>`)}
        <div class="notes">${notes.length ? notes.map((n, i) => { const t = noteTitle(a, n, i); return `<article class="note ${i === 0 ? 'first' : ''}"><div class="nh"><span class="tag ${i === 0 ? 'new' : ''}">${i === 0 ? '🆕 ' : ''}${esc(prettyTag(n.tag))}</span><b>${esc(t)}</b><small>${esc(day(n.date))}</small></div><div class="md">${md(n.body, t)}</div></article>`; }).join('')
          : `<div class="note"><p class="md">${a.error ? 'Impossible de lire les nouveautés pour le moment.' : 'Chargement des nouveautés…'}</p></div>`}
          ${a.notes.length > 3 ? `<button class="more" data-act="toggle">${showAll ? 'Voir moins' : 'Voir les versions précédentes'}</button>` : ''}</div>
      </div>
      <aside class="dside"><div class="panel" ${art(a)}>
        ${cta(a, 'full')}
        ${a.installed && a.update && !p && !isRun(a.id) ? `<button class="ghost full" data-act="launch" data-id="${a.id}">Lancer sans mettre à jour</button>` : ''}
        ${sub ? `<div class="sub">${sub}</div>` : ''}
        <dl>${kv.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        <div class="pacts">
          <button data-act="fav" data-id="${a.id}" class="${isFav(a.id) ? 'on' : ''}"><svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.8z"/></svg>${isFav(a.id) ? 'Dans tes favoris' : 'Ajouter aux favoris'}</button>
          ${a.installed && !p ? `<button data-act="folder" data-id="${a.id}"><svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>Ouvrir le dossier</button>
          <button data-act="uninstall" data-id="${a.id}" class="danger"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>Désinstaller</button>` : ''}
        </div>
      </div></aside>
    </div>`;
}

function pageDownloads() {
  const active = apps.filter(a => prog[a.id]);
  const ups = apps.filter(a => a.update && !prog[a.id]);
  const KIND = { install: 'Installée', update: 'Mise à jour', uninstall: 'Désinstallée' };
  const hist = history.filter(h => byId(h.id));
  return `<div class="phead"><h1>Téléchargements</h1></div>
    ${sectionHead('En cours')}
    ${active.length ? `<div class="ulist">${active.map(a => `<div class="urow big"><img src="icons/${a.id}.png" alt=""><div class="grow"><b>${esc(a.name)}</b><small data-ptxt="${a.id}">${esc(status(a))}</small><span class="bar2"><i data-pfill="${a.id}" style="width:${pct(prog[a.id])}%"></i></span></div></div>`).join('')}</div>` : `<div class="empty sm"><span>Aucun téléchargement en cours.</span></div>`}
    ${sectionHead('File d’attente', ups.filter(a => !a.unknownVersion).length > 1 ? `<button class="link" data-act="updAll">Tout mettre à jour ›</button>` : '')}
    ${ups.length ? `<div class="ulist">${ups.map(a => `<div class="urow" data-go="app" data-id="${a.id}"><img src="icons/${a.id}.png" alt=""><div><b>${esc(a.name)}</b><small>${a.unknownVersion ? 'Version installée inconnue' : esc(prettyTag(a.tag)) + ' → ' + esc(prettyTag(a.latest.tag))}${a.latest.size ? ' · ' + mo(a.latest.size) : ''}</small></div>${cta(a, 'sm')}</div>`).join('')}</div>` : `<div class="empty sm"><span>✓ Toutes tes applis sont à jour.</span></div>`}
    ${sectionHead('Terminés')}
    ${hist.length ? `<div class="ulist">${hist.map(h => { const a = byId(h.id); return `<div class="urow" data-go="app" data-id="${a.id}"><img src="icons/${a.id}.png" alt=""><div><b>${esc(a.name)}</b><small>${KIND[h.kind] || ''}${h.tag ? ' · ' + esc(prettyTag(h.tag)) : ''}</small></div><span class="when">${esc(ago(h.at))}</span></div>`; }).join('')}</div>` : `<div class="empty sm"><span>L’historique apparaîtra ici après ta première installation.</span></div>`}`;
}

function pageProfile() {
  const P = me(); if (!P) return '';
  const st = apps.map(a => ({ a, s: stat(a.id) }));
  const total = st.reduce((t, x) => t + x.s.seconds, 0), launches = st.reduce((t, x) => t + x.s.launches, 0);
  const top = st.filter(x => x.s.seconds > 0).sort((x, y) => y.s.seconds - x.s.seconds);
  const max = top.length ? top[0].s.seconds : 1;
  return `<section class="phero" style="--a1:${GRADS[P.color % 8][0]};--a2:${GRADS[P.color % 8][1]}">${avatar(P, 'xl')}<div><span class="kick">Profil</span><h1>${esc(P.name)}</h1><p>Sur Orbit depuis le ${esc(day(P.created))}</p></div><button class="ghost" data-act="editProfile" data-id="${P.id}">Modifier</button></section>
    <div class="tiles four">
      <div class="tile"><small>Temps total</small><b>${dur(total)}</b></div>
      <div class="tile"><small>Lancements</small><b>${launches}</b></div>
      <div class="tile"><small>Appli préférée</small><b>${top.length ? esc(top[0].a.name) : '—'}</b></div>
      <div class="tile"><small>Favoris</small><b>${P.favorites.length}</b></div>
    </div>
    ${sectionHead('Temps d’utilisation')}
    ${top.length ? `<div class="usage">${top.map(({ a, s }) => `<div class="urow" data-go="app" data-id="${a.id}"><img src="icons/${a.id}.png" alt=""><div class="grow"><b>${esc(a.name)}</b><span class="bar2" ${art(a)}><i style="width:${Math.max(3, s.seconds / max * 100).toFixed(1)}%"></i></span></div><span class="when">${dur(s.seconds)}<small>${s.launches} lancement${s.launches > 1 ? 's' : ''}</small></span></div>`).join('')}</div>`
      : `<div class="empty sm"><span>Lance une appli depuis Orbit : ton temps d’utilisation s’affichera ici.</span></div>`}
    ${sectionHead('Profils sur ce PC')}
    <div class="profs">${profiles.map(p => `<div class="prof ${p.id === current ? 'on' : ''}">${avatar(p, 'lg')}<b>${esc(p.name)}</b><small>${p.id === current ? 'Profil actuel' : dur(Object.values(p.stats || {}).reduce((t, s) => t + s.seconds, 0)) + ' d’utilisation'}</small>
      <div class="pbtns">${p.id !== current ? `<button data-act="useProfile" data-id="${p.id}">Utiliser</button>` : ''}<button data-act="editProfile" data-id="${p.id}">Modifier</button>${profiles.length > 1 ? `<button class="danger" data-act="delProfile" data-id="${p.id}">Supprimer</button>` : ''}</div></div>`).join('')}
      <button class="prof add" data-act="newProfile"><span class="av lg plus">+</span><b>Ajouter un profil</b><small>Pour un autre membre de la famille</small></button></div>`;
}

/* ── Dessin ── */
function drawChrome() {
  document.querySelectorAll('.nav [data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === view || (view === 'app' && b.dataset.go === 'library' && false)));
  const n = apps.filter(a => a.update || prog[a.id]).length;
  $('#dlBadge').hidden = !n; $('#dlBadge').textContent = n;
  const P = me();
  $('#meBtn').innerHTML = P ? avatar(P) + `<span class="mname">${esc(P.name)}</span>` : '';
  const favs = P ? P.favorites.map(byId).filter(Boolean) : [];
  $('#favs').innerHTML = favs.length ? favs.map(a => `<button class="fav ${view === 'app' && detail === a.id ? 'on' : ''}" data-go="app" data-id="${a.id}"><img src="icons/${a.id}.png" alt=""><span><b>${esc(a.name)}</b><small data-ptxt="${a.id}">${esc(status(a))}</small></span>${isRun(a.id) ? '<i class="dotLive"></i>' : a.update ? '<i class="dotUp"></i>' : ''}</button>`).join('')
    : `<div class="favEmpty">Clique sur ★ pour épingler tes applis ici.</div>`;
  $('#backBtn').hidden = !stack.length;
  $('#ver').textContent = version ? 'Orbit ' + version : '';
}
function accent() {
  const a = view === 'home' ? apps[slide] : view === 'app' ? byId(detail) : null;
  const r = document.documentElement.style;
  r.setProperty('--acc', a ? a.color : '#6366f1'); r.setProperty('--acc2', a ? a.color2 : '#22d3ee');
}
function render(anim) {
  const m = $('#main'), y = m.scrollTop;
  const html = view === 'library' ? pageLibrary() : view === 'app' ? pageApp() : view === 'downloads' ? pageDownloads() : view === 'profile' ? pageProfile() : pageHome();
  m.innerHTML = `<div class="page ${anim ? 'enter' : ''} p-${view}">${html}</div>`;
  if (anim) m.scrollTop = 0; else m.scrollTop = y;
  drawChrome(); accent();
  const h = $('#hero'); if (h) { h.onmouseenter = () => heroHover = true; h.onmouseleave = () => heroHover = false; heroHover = h.matches(':hover'); }
  tickHero(0);
}
function go(v, id) {
  if (v === 'back') { const s = stack.pop(); if (!s) return; view = s.view; detail = s.detail; showAll = false; return render(true); }
  if (v === view && (id || null) === detail) return;
  stack.push({ view, detail }); if (stack.length > 30) stack.shift();
  view = v; detail = id || null; showAll = false; closeMenu();
  render(true);
}

/* Carrousel de l'accueil : change toutes les 7 s, s'arrête quand la souris est dessus */
function setSlide(i) {
  slide = (i + apps.length) % apps.length; slideT = 0;
  document.querySelectorAll('.slide').forEach((s, k) => s.classList.toggle('on', k === slide));
  document.querySelectorAll('.ri').forEach((s, k) => s.classList.toggle('on', k === slide));
  accent(); tickHero(0);
}
function tickHero(step) {
  if (view !== 'home' || !apps.length) return;
  if (step && !heroHover && $('#modal').hidden && $('#gate').hidden && document.hasFocus()) slideT += step;
  if (slideT >= SLIDE_MS) return setSlide(slide + 1);
  const t = document.querySelector('.ri.on .tm'); if (t) t.style.width = (slideT / SLIDE_MS * 100) + '%';
  document.querySelectorAll('.ri:not(.on) .tm').forEach(x => x.style.width = '0');
}
setInterval(() => tickHero(100), 100);

/* ── Menu du profil (en haut à droite) ── */
function closeMenu() { $('#menu').hidden = true; }
function openMenu() {
  const P = me(); if (!P) return;
  const others = profiles.filter(p => p.id !== current);
  $('#menu').innerHTML = `<div class="mhead">${avatar(P, 'lg')}<div><b>${esc(P.name)}</b><small>${dur(apps.reduce((t, a) => t + stat(a.id).seconds, 0))} d’utilisation</small></div></div>
    ${others.length ? `<div class="mlab">Changer de profil</div>${others.map(p => `<button data-act="useProfile" data-id="${p.id}">${avatar(p, 'sm')}${esc(p.name)}</button>`).join('')}<hr>` : ''}
    <button data-go="profile"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>Mon profil</button>
    <button data-act="newProfile"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Ajouter un profil</button>
    <button data-act="settings"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>Réglages</button>`;
  $('#menu').hidden = false;
}

/* ── Fenêtres (confirmation, réglages, profils) ── */
function modal(html, onClick) {
  const m = $('#modal'); m.hidden = false; m.innerHTML = `<div class="box">${html}</div>`;
  const close = () => { m.hidden = true; m.innerHTML = ''; m.onclick = null; };
  m.onclick = e => { if (e.target === m) return close(); onClick && onClick(e, close); };
  return close;
}
function ask(title, text, ok) {
  return new Promise(res => {
    modal(`<h3>${esc(title)}</h3><p class="mut">${esc(text)}</p><div class="boxB"><button class="no">Annuler</button><button class="ok">${esc(ok)}</button></div>`, (e, close) => {
      if (e.target.closest('.no')) { close(); res(false); } else if (e.target.closest('.ok')) { close(); res(true); }
    });
    const m = $('#modal'); const prev = m.onclick; m.onclick = e => { if (e.target === m) { res(false); } prev(e); };
  });
}
function profileForm(p, { first = false } = {}) {
  return new Promise(res => {
    let color = p ? p.color : Math.floor(Math.random() * 8);
    const body = () => `<div class="pform">${first ? '<img class="flogo" src="icons/orbit.png" alt=""><h2>Bienvenue sur Orbit</h2><p class="mut">Crée ton profil : Orbit retiendra tes favoris et le temps passé dans chaque appli.</p>' : `<h3>${p ? 'Modifier le profil' : 'Nouveau profil'}</h3>`}
      <div class="preview">${avatar({ name: ($('#pname') && $('#pname').value) || (p && p.name) || '?', color }, 'xl')}</div>
      <input id="pname" maxlength="24" placeholder="Ton prénom" value="${esc(p ? p.name : '')}" spellcheck="false">
      <div class="colors">${GRADS.map((g, i) => `<button class="col ${i === color ? 'on' : ''}" data-col="${i}" style="--a1:${g[0]};--a2:${g[1]}"></button>`).join('')}</div>
      <div class="boxB">${first ? '' : '<button class="no">Annuler</button>'}<button class="ok">${p ? 'Enregistrer' : first ? 'C’est parti' : 'Créer le profil'}</button></div></div>`;
    const host = first ? $('#gate') : null;
    const submit = async close => {
      const name = $('#pname').value.trim(); if (!name) { $('#pname').focus(); $('#pname').classList.add('shake'); setTimeout(() => $('#pname') && $('#pname').classList.remove('shake'), 400); return; }
      const r = await O.saveProfile({ id: p && p.id, name, color }); applyProfiles(r); close(); res(true);
    };
    const handle = (e, close) => {
      const c = e.target.closest('[data-col]');
      if (c) { color = +c.dataset.col; document.querySelectorAll('.col').forEach(x => x.classList.toggle('on', +x.dataset.col === color)); $('.preview').innerHTML = avatar({ name: $('#pname').value || '?', color }, 'xl'); return; }
      if (e.target.closest('.no')) { close(); res(false); }
      else if (e.target.closest('.ok')) submit(close);
    };
    let close;
    if (host) { host.hidden = false; host.innerHTML = `<div class="gbox">${body()}</div>`; close = () => { host.hidden = true; host.innerHTML = ''; }; host.onclick = e => handle(e, close); }
    else close = modal(body(), handle);
    const inp = $('#pname'); inp.focus();
    inp.oninput = () => { $('.preview').innerHTML = avatar({ name: inp.value || '?', color }, 'xl'); };
    inp.onkeydown = e => { if (e.key === 'Enter') submit(close); };
  });
}
function pickProfile() {
  return new Promise(res => {
    const g = $('#gate'); g.hidden = false;
    g.innerHTML = `<div class="picker"><img class="flogo" src="icons/orbit.png" alt=""><h2>Qui utilise Orbit ?</h2><div class="pgrid">${profiles.map(p => `<button data-pid="${p.id}">${avatar(p, 'xxl')}<b>${esc(p.name)}</b></button>`).join('')}
      <button data-new>${'<span class="av xxl plus">+</span>'}<b>Ajouter</b></button></div></div>`;
    g.onclick = async e => {
      const b = e.target.closest('[data-pid]');
      if (b) { applyProfiles(await O.useProfile(b.dataset.pid)); g.hidden = true; g.innerHTML = ''; return res(); }
      if (e.target.closest('[data-new]')) { g.hidden = true; await profileForm(null); res(); }
    };
  });
}
function openSettings() {
  closeMenu();
  const rows = [['autoUpdate', 'Mettre à jour automatiquement', 'Quand une nouvelle version sort, Orbit l’installe tout seul (sauf si l’appli est ouverte).'],
    ['minimizeOnLaunch', 'Réduire Orbit au lancement', 'Orbit se range dans la barre des tâches quand tu lances une appli.'],
    ['startWithWindows', 'Démarrer avec Windows', 'Orbit s’ouvre au démarrage du PC et vérifie les mises à jour.'],
    ['askProfile', 'Choisir le profil au démarrage', 'Quand il y a plusieurs profils, Orbit demande qui l’utilise à l’ouverture.']];
  const body = () => `<h3>Réglages</h3>${rows.map(([k, t, s]) => `<div class="row"><div><b>${t}</b><small>${s}</small></div><button class="sw ${settings[k] ? 'on' : ''}" data-k="${k}"></button></div>`).join('')}<div class="boxB"><button class="ok">Terminé</button></div>`;
  modal(body(), async (e, close) => {
    const s = e.target.closest('[data-k]');
    if (s) { settings = await O.settings({ [s.dataset.k]: !settings[s.dataset.k] }); $('#modal .box').innerHTML = body(); if (s.dataset.k === 'autoUpdate' && settings.autoUpdate) O.autoUpdate(); return; }
    if (e.target.closest('.ok')) close();
  });
}

/* ── Actions ── */
function applyProfiles(r) { if (!r) return; profiles = r.profiles || profiles; current = r.current; running = r.running || running; history = r.history || history; }
async function act(id, what) {
  const a = byId(id);
  if (what === 'launch') { const r = await O.launch(id); if (r.error) toast(r.error); else toast(a.name + ' se lance…'); applyProfiles(await O.profiles()); return render(); }
  if (what === 'folder') return O.folder(id);
  if (what === 'github') return O.github(id);
  if (what === 'fav') { applyProfiles(await O.fav(id)); return render(); }
  if (what === 'toggle') { showAll = !showAll; return render(); }
  if (what === 'clearq') { query = ''; $('#q').value = ''; return render(); }
  if (what === 'settings') return openSettings();
  if (what === 'newProfile') { closeMenu(); if (await profileForm(null)) { toast('Profil créé'); render(); } return; }
  if (what === 'editProfile') { closeMenu(); if (await profileForm(profiles.find(p => p.id === id))) render(); return; }
  if (what === 'useProfile') { closeMenu(); applyProfiles(await O.useProfile(id)); toast('Bienvenue, ' + me().name); return render(true); }
  if (what === 'delProfile') { const p = profiles.find(x => x.id === id); if (!await ask('Supprimer ' + p.name + ' ?', 'Ses favoris et son temps d’utilisation seront effacés. Les applis restent installées.', 'Supprimer')) return; applyProfiles(await O.deleteProfile(id)); return render(); }
  if (what === 'updAll') { for (const x of apps.filter(x => x.update && !x.unknownVersion)) await act(x.id, 'update'); return; }
  if (what === 'uninstall') { if (!await ask('Désinstaller ' + a.name + ' ?', 'L’application sera retirée de ce PC. Tu pourras la réinstaller depuis Orbit.', 'Désinstaller')) return; const r = await O.uninstall(id); if (r.error) toast(r.error); else if (r.ok) toast(a.name + ' a été désinstallée'); return load(false); }
  if (what === 'install' || what === 'update') {
    prog[id] = { phase: 'download', pct: 0 }; render();
    let r = await O.update(id, false, what);
    if (r.needClose) {
      delete prog[id]; render();
      if (!await ask(`${a.name} est ouverte`, `Pour la mettre à jour, Orbit doit la fermer. Pense à enregistrer ton travail avant.`, 'Fermer et mettre à jour')) return;
      prog[id] = { phase: 'download', pct: 0 }; render(); r = await O.update(id, true, what);
    }
    delete prog[id];
    if (r.error) toast(a.name + ' : ' + r.error); else if (r.ok) toast(`${a.name} ${what === 'install' ? 'est installée' : 'est à jour'} (${prettyTag(r.tag)})`);
    await load(false);
  }
}

async function load(refresh) {
  if (refresh) $('#refresh').classList.add('spin');
  try { const r = await O.list(refresh); apps = r.apps; settings = r.settings; version = r.version; applyProfiles(r); if (!r.token) toast('Clé d’accès GitHub manquante : les mises à jour sont indisponibles.'); }
  catch (e) { toast('Erreur : ' + e.message); }
  $('#refresh').classList.remove('spin');
  render(false);
}

/* ── Événements ── */
document.addEventListener('click', e => {
  if (!e.target.closest('#menu') && !e.target.closest('#meBtn')) closeMenu();
  if (e.target.closest('#modal') || e.target.closest('#gate')) return;
  const b = e.target.closest('[data-act]');
  if (b) { if (!b.disabled) act(b.dataset.id, b.dataset.act); return; }
  const s = e.target.closest('[data-slide]'); if (s) return setSlide(+s.dataset.slide);
  const f = e.target.closest('[data-filter]'); if (f) { libFilter = f.dataset.filter; return render(); }
  const o = e.target.closest('[data-sort]'); if (o) { libSort = o.dataset.sort; return render(); }
  const g = e.target.closest('[data-go]'); if (g) return go(g.dataset.go, g.dataset.id);
});
$('#meBtn').onclick = () => $('#menu').hidden ? openMenu() : closeMenu();
$('#backBtn').onclick = () => go('back');
$('#refresh').onclick = () => load(true);
$('#setBtn').onclick = openSettings;
$('#q').oninput = e => { query = e.target.value; if (view !== 'library') { stack.push({ view, detail }); view = 'library'; detail = null; render(true); } else render(); $('#q').focus(); };
$('#q').onkeydown = e => {
  if (e.key === 'Escape') { query = ''; e.target.value = ''; render(); }
  if (e.key === 'Enter') { const q = query.trim().toLowerCase(); const hits = apps.filter(a => (a.name + ' ' + a.tagline).toLowerCase().includes(q)); if (hits.length === 1) { e.target.blur(); go('app', hits[0].id); } }
};
document.addEventListener('keydown', e => { if (e.ctrlKey && e.key.toLowerCase() === 'f') { e.preventDefault(); $('#q').focus(); $('#q').select(); } if (e.key === 'Escape') closeMenu(); });
document.addEventListener('mouseup', e => { if (e.button === 3) go('back'); }); // bouton « précédent » de la souris
document.querySelectorAll('[data-w]').forEach(b => b.onclick = () => O.win(b.dataset.w));

/* Progression : on ne touche qu'aux barres et aux textes, sans redessiner la page (sinon tout clignote) */
function patchProgress(p) {
  const a = byId(p.id); if (!a) return false;
  const fills = document.querySelectorAll(`[data-pfill="${p.id}"]`), txts = document.querySelectorAll(`[data-ptxt="${p.id}"]`);
  if (!fills.length && !txts.length) return false;
  fills.forEach(f => f.style.width = pct(p) + '%'); txts.forEach(t => t.textContent = status(a));
  return true;
}
O.on('progress', p => {
  const before = prog[p.id];
  if (p.phase === 'done') { delete prog[p.id]; return render(); }
  prog[p.id] = p;
  if (before && before.phase === p.phase && patchProgress(p)) return;
  render();
});
O.on('toast', toast);
O.on('refresh', () => load(false));
O.on('stats', s => { const was = running.join(); applyProfiles(s); if (was !== running.join() || view === 'profile' || view === 'app') render(); else drawChrome(); });
O.on('self', s => { const b = $('#selfBox'); b.hidden = false;
  b.innerHTML = s.state === 'ready' ? `<b>Orbit ${esc(s.version)} est prêt</b><div class="mut">Redémarre pour l’utiliser.</div><button id="selfGo">Redémarrer Orbit</button>` : `Mise à jour d’Orbit… ${s.pct ? Math.round(s.pct * 100) + ' %' : ''}`;
  const g = $('#selfGo'); if (g) g.onclick = () => O.selfInstall(); });

/* Démarrage : profil d'abord (création ou choix), puis l'accueil */
(async () => {
  const r = await O.profiles(); applyProfiles(r); settings = r.settings || {};
  render(true); // affiche tout de suite la page, les versions GitHub arrivent ensuite
  const listing = load(true);
  if (!profiles.length) await profileForm(null, { first: true });
  else if (profiles.length > 1 && settings.askProfile !== false) await pickProfile();
  await listing; render(true);
  O.autoUpdate();
})();
