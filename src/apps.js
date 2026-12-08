// Liste des applications gérées par Orbit.
// type « portable » : un seul .exe, rangé par Orbit dans son dossier d'applis.
// type « nsis » / « inno » : un installateur, lancé en mode silencieux.
// Fond de l'appli : ui/banners/<id>.webp ; bannerPos = cadrage quand l'image est rognée (CSS object-position).
module.exports = [
  {
    id: 'framex', name: 'FrameX', repo: 'FrameX', asset: /^FrameX-Setup\.exe$/i,
    type: 'nsis', exe: 'FrameX.exe', regName: 'FrameX', defaultDir: '%LOCALAPPDATA%\\Programs\\FrameX',
    tagline: 'Éditeur vidéo', bannerPos: '22% center',
    desc: 'Monte tes vidéos comme un pro : effets, textes animés, musique, voix studio, export HD.',
    color: '#22d3ee', color2: '#6366f1',
  },
  {
    id: 'airview', name: 'AirView', repo: 'AirView', asset: /^AirView\.exe$/i,
    type: 'portable', exe: 'AirView.exe',
    tagline: 'Recopie d’écran', bannerPos: '22% center',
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
    // ex-CreatorDesk : même identifiant, même dossier de programme et même .exe
    id: 'creatordesk', name: 'Studiora', repo: 'Youtube-Studio', asset: /^(Studiora|CreatorDesk)-Setup\.exe$/i,
    type: 'inno', exe: 'creatordesk.exe', regName: ['Studiora', 'CreatorDesk'],
    defaultDir: ['%LOCALAPPDATA%\\Programs\\Studiora', '%LOCALAPPDATA%\\Programs\\CreatorDesk'],
    tagline: 'Studio YouTube',
    desc: 'Le studio de ta chaîne YouTube, sur PC et iPhone : statistiques, vidéos, commentaires et revenus.',
    color: '#ff2a2f', color2: '#8a0010',
  },
  {
    id: 'applyflow', name: 'ApplyFlow', repo: 'ApplyFlow', asset: /^ApplyFlow-Setup\.exe$/i,
    type: 'nsis', exe: 'ApplyFlow.exe', regName: 'ApplyFlow', defaultDir: '%LOCALAPPDATA%\\Programs\\ApplyFlow',
    tagline: 'Recherche d’alternance', bannerPos: '100% center',
    desc: 'Cherche des offres d’alternance près de chez toi toutes les 6 heures, prépare tes messages et suit tes candidatures.',
    color: '#4b3cf5', color2: '#00c4a7',
  },
  {
    id: 'kodo', name: 'Kodo', repo: 'Kodo', asset: /^Kodo-Setup\.exe$/i,
    type: 'nsis', exe: 'Kodo.exe', regName: 'Kodo', installDir: 'D:\\Programmes\\Kodo',
    defaultDir: ['D:\\Programmes\\Kodo', '%LOCALAPPDATA%\\Programs\\Kodo'],
    tagline: 'Apprendre à coder', bannerPos: '60% center',
    desc: 'Un éditeur de code avec un mentor qui t’explique chaque mot (int, if, class…), relit ton code et te guide pour tes mods Minecraft, jeux et applis.',
    color: '#2b7bff', color2: '#18e4f4',
  },
];
