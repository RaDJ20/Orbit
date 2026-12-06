// Liste des applications gérées par Orbit.
// type « portable » : un seul .exe, rangé par Orbit dans son dossier d'applis.
// type « nsis » / « inno » : un installateur, lancé en mode silencieux.
module.exports = [
  {
    id: 'framex', name: 'FrameX', repo: 'FrameX', asset: /^FrameX-Setup\.exe$/i,
    type: 'nsis', exe: 'FrameX.exe', regName: 'FrameX', defaultDir: '%LOCALAPPDATA%\\Programs\\FrameX',
    tagline: 'Éditeur vidéo',
    desc: 'Monte tes vidéos comme un pro : effets, textes animés, musique, voix studio, export HD.',
    color: '#22d3ee', color2: '#6366f1',
  },
  {
    id: 'airview', name: 'AirView', repo: 'AirView', asset: /^AirView\.exe$/i,
    type: 'portable', exe: 'AirView.exe',
    tagline: 'Recopie d’écran',
    desc: 'Affiche l’écran de ton iPhone ou de ton Android sur le PC, net jusqu’en 4K.',
    color: '#38bdf8', color2: '#0ea5e9',
  },
  {
    id: 'sovyasync', name: 'SovyaSync', repo: 'Sovya', asset: /^SovyaSync\.exe$/i,
    type: 'portable', exe: 'SovyaSync.exe',
    tagline: 'Compagnon PC de Sovya',
    desc: 'Envoie ta musique du PC vers Sovya, ton lecteur de musique sur iPhone.',
    color: '#a78bfa', color2: '#ec4899',
  },
  {
    id: 'creatordesk', name: 'CreatorDesk', repo: 'Youtube-Studio', asset: /^CreatorDesk-Setup\.exe$/i,
    type: 'inno', exe: 'creatordesk.exe', regName: 'CreatorDesk', defaultDir: '%LOCALAPPDATA%\\Programs\\CreatorDesk',
    tagline: 'Studio YouTube',
    desc: 'Le studio de ta chaîne YouTube : statistiques, vidéos, commentaires et abonnés.',
    color: '#f43f5e', color2: '#f97316',
  },
];
