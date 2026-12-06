// Accès aux Releases GitHub des dépôts privés, avec la clé en lecture seule.
const https = require('node:https');
const fs = require('node:fs');
const OWNER = 'RaDJ20';

let TOKEN = '';
function setToken(t) { TOKEN = t || ''; }
function hasToken() { return !!TOKEN; }

/* Requête HTTPS qui suit les redirections. La clé n'est envoyée qu'à api.github.com. */
function request(url, { accept = 'application/vnd.github+json', onData, dest, onProgress } = {}, hops = 0) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const headers = { 'User-Agent': 'Orbit-Launcher', Accept: accept, 'X-GitHub-Api-Version': '2022-11-28' };
    if (TOKEN && u.hostname === 'api.github.com') headers.Authorization = 'Bearer ' + TOKEN;
    const req = https.get(u, { headers, timeout: 30000 }, res => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        if (hops > 5) return reject(new Error('Trop de redirections'));
        return resolve(request(new URL(res.headers.location, url).toString(), { accept, onData, dest, onProgress }, hops + 1));
      }
      if (res.statusCode === 401 || res.statusCode === 403) {
        res.resume();
        const lim = res.headers['x-ratelimit-remaining'] === '0';
        return reject(new Error(lim ? 'Limite GitHub atteinte, réessaie dans une heure' : 'Clé d’accès GitHub refusée ou expirée'));
      }
      if (res.statusCode === 404) { res.resume(); return reject(new Error('Introuvable sur GitHub')); }
      if (res.statusCode >= 400) { res.resume(); return reject(new Error('Erreur GitHub ' + res.statusCode)); }
      if (dest) {
        const total = +res.headers['content-length'] || 0; let got = 0;
        const out = fs.createWriteStream(dest);
        res.on('data', c => { got += c.length; if (onProgress) onProgress(got, total); });
        res.pipe(out);
        out.on('finish', () => out.close(() => resolve({ size: got })));
        out.on('error', reject); res.on('error', reject);
        return;
      }
      const chunks = []; res.on('data', c => chunks.push(c));
      res.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch (e) { reject(e); } });
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('Pas de réponse de GitHub (connexion ?)')));
    req.on('error', e => reject(/ENOTFOUND|EAI_AGAIN|ECONNRESET|ETIMEDOUT/.test(e.code || e.message) ? new Error('Pas de connexion Internet') : e));
  });
}

/* Les dernières versions publiées d'un dépôt (la plus récente d'abord) */
async function releases(repo, n = 6) {
  const list = await request(`https://api.github.com/repos/${OWNER}/${repo}/releases?per_page=${n}`);
  return list.filter(r => !r.draft).map(r => ({
    tag: r.tag_name, name: r.name || r.tag_name, body: r.body || '', date: r.published_at, pre: r.prerelease,
    assets: r.assets.map(a => ({ name: a.name, size: a.size, url: a.url })),
  }));
}

/* Télécharge un fichier de release (dépôt privé : on passe par l'API) */
function download(assetUrl, dest, onProgress) {
  return request(assetUrl, { accept: 'application/octet-stream', dest, onProgress });
}

module.exports = { setToken, hasToken, releases, download, OWNER };
