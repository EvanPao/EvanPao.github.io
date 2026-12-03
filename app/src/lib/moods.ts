// Ambiances : chaque style de musique a sa paire de couleurs.
export type Mood = 'rock' | 'rap' | 'soul' | 'pop' | 'electro' | 'chill' | 'chanson' | 'latino';

export const MOODS: Record<Mood, { name: string; word: string; a: string; b: string }> = {
  rock:    { name: 'Rock',        word: 'rock',     a: '#e5484d', b: '#f59e0b' },
  rap:     { name: 'Rap',         word: 'rap',      a: '#f59e0b', b: '#8b5cf6' },
  soul:    { name: 'Soul / R&B',  word: 'soul',     a: '#fb7a4b', b: '#e0559a' },
  pop:     { name: 'Pop',         word: 'pop',      a: '#f43f7a', b: '#6b8cff' },
  electro: { name: 'Électro',     word: 'électro',  a: '#14c8e6', b: '#8b5cf6' },
  chill:   { name: 'Chill',       word: 'chill',    a: '#3fbf9b', b: '#f0a36a' },
  chanson: { name: 'Chanson',     word: 'chanson',  a: '#d4576b', b: '#3e7bfa' },
  latino:  { name: 'Latino',      word: 'latino',   a: '#ff8a1f', b: '#14b87a' },
};
export const MOOD_KEYS = Object.keys(MOODS) as Mood[];

// Artistes de tes playlists (et quelques classiques) -> ambiance. Recherche par morceau de nom, en minuscules.
const ARTISTS: [Mood, string[]][] = [
  ['rock', ['u2', 'ac/dc', 'acdc', 'aerosmith', 'kiss', 'david bowie', 'the verve', 'rolling stones', 'white stripes', 'the cure', 'måneskin', 'maneskin',
    'panic! at the disco', 'imagine dragons', 'x ambassadors', 'bonnie tyler', 'roy orbison', 'indochine', 'les rita mitsouko', 'gossip', 'the neighbourhood',
    'asaf avidan', 'coldplay', 'keane', 'elton john', 'genesis', 'misirlou', 'dick dale', 'fueled by ramen', 'legends never die', 'against the current', 'toto']],
  ['rap', ['tiakola', 'mauvais djo', 'ninho', 'sdm', 'niska', 'timal', 'le crime', 'l2b', 'rnboi', 'jok\'air', 'damso', 'niro', 'vacra', 'gims', 'werenoi', 'jul', 'gazo', 'plk', 'sch', 'booba', 'pnl', 'nekfeu', 'orelsan', 'leto', 'zola', 'kaaris', 'koba lad', 'naps', 'soolking', 'heuss', 'hamza', 'favé', 'fave', 'kerchak', 'franglish', 'tayc', 'dadju', 'aya nakamura', 'genezio', 'rsko', 'theodora', 'la rvfleuze', 'zeu', 'zkr', 'tk 13', 'bouss', 'kendrick', 'drake', 'travis scott', 'metro boomin', 'young thug', '21 savage', '2pac', 'notorious b.i.g', 'snoop dogg', 'rick ross', 'lil baby', 'lil tecca',
    'playboi carti', 'rae sremmurd', 'rich the kid', 'trippie redd', 'juice wrld', 'xxxtentacion', 'post malone', 'tyler, the creator', 'freddie gibbs', 'mac miller',
    'coolio', 'outkast', 'grits', 'childish gambino', 'denzel', 'ferg', 'a$ap', 'offset', 'santan dave', 'jim legxacy', 'genesis owusu', 'kevin abstract', 'tobi lou', 'the alchemist',
    'pnl', 'ademo', 'damso', 'dinos', 'gazo', 'hamza', 'freeze corleone', 'josman', 'jok\'air', 'kekra', 'niro', 'népal', 'nepal', 'ridan', 'simba la rue', 'tiakola', 'zkr',
    'green montana', '13 block', 'la rvfleuze', 'favé', 'fave', 'fave', 'nuit incolore', 'alonzo', 'gims', 'menace santana', 'mous-k', 'skar-p', '666 armada', 'zamdane', 'gemitaiz',
    'hotel ugly', 'wil$on', 'yuzmv', 'theodort', 'pins & dimeh', 'rizzyserino', 'nafeesisboujee', 'dj paleface', 'flashback', 'weez', 'penomeco', '페노메코']],
  ['soul', ['ronisia', 'lecya', 'jorja smith', 'jill scott', 'spring summer feeling', 'sza', 'anderson .paak', 'masego', 'alex isley', 'bill withers', 'grover washington', 'curtis mayfield', 'lauryn hill',
    'estelle', 'chris brown', 'bruno mars', 'jamiroquai', 'thundercat', 'kali uchis', 'aquarian dream', 'bobby mcferrin', 'george michael', 'careless whisper',
    'black party', 'soulchef', 'gloria gaynor', 'akon', 'd4vd', 'doja cat', 'pharrell', 'kyle davis', 'lsd', 'save me']],
  ['electro', ['daft punk', 'breakbot', 'ofenbach', 'calvin harris', 'klingande', 'surf mesa', 'tinlicker', 'helsloot', 'møme', 'mome', 'fkj', 'dabeull', 'depeche mode',
    'hippie sabotage', 'atomic otro way', 'michael sembello', 'musicprecedence', 'klyrics', 'ubert299', 'azgkft', 'mylancore', 'moulses', 'pep\'s']],
  ['chill', ['lovely summer chan', 'anri', 'masayoshi takanaka', 'vaundy', 'glass animals', 'surfaces', 'vance joy', 'edward sharpe', 'lamp in the window', 'pinkpantheress',
    'timmies', 'aurora', 'lorde', 'billie eilish', 'tom odell', 'the irrepressibles', 'jim croce', 'serani poji', '真夜中', 'キタニタツヤ', 'richard carter', 'mari froes', 'naïka', 'naika']],
  ['chanson', ['mylène farmer', 'mylene farmer', 'calogero', 'hoshi', 'charles aznavour', 'daniel balavoine', 'renaud', 'renan luce', 'axelle red', 'zazie', 'louane',
    'indila', 'barbara pravi', 'sylvie vartan', 'hugues aufray', 'gilbert montagné', 'goldman', 'zaho de sagazan', 'cats on trees', 'il est libre max', 'et si tu n\'existais pas',
    'elle a les yeux revolver', 'videoclub', 'adèle castillon', 'gp explorer', 'sophie hunger', 'pina t', 'toto cutugno', 'umberto tozzi', 'al bano', 'saturday']],
  ['latino', ['manu chao', 'arlindo cruz', 'anitta', 'aventura', 'ozuna', 'pitbull', 'las ketchup', 'sergio mendes', 'de qualquer maneira', 'marcapasos', 'toco', 'tal', 'hasan aydin']],
  ['pop', ['adele', 'alice merton', 'amy macdonald', 'james blunt', 'gotye', 'lukas graham', 'maroon 5', 'miley cyrus', 'milow', 'omi', 'flo rida', 'lp', 'madonna', 'a-ha',
    'david kushner', 'elley duhé', 'newjeans', 'hybe', 'john travolta', 'you know what', 'gala']],
];

function norm(s: string) { return s.toLowerCase().replace(/vevo$/, '').replace(/ - topic$/, ''); }

const moodCache = new Map<string, Mood>();
export function guessMood(title: string, author: string): Mood {
  const key = title + '\u0001' + author;
  const hit = moodCache.get(key); if (hit) return hit;
  const m = guessMoodRaw(title, author); moodCache.set(key, m); return m;
}
function guessMoodRaw(title: string, author: string): Mood {
  const t = norm(title || ''), a = norm(author || '');
  for (const [mood, keys] of ARTISTS) for (const k of keys) {
    if (k.length <= 3 ? new RegExp(`(^|[^a-z])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`).test(a + ' | ' + t) : (a.includes(k) || t.includes(k))) return mood;
  }
  if (/\b(lo-?fi|chill|ambient|jazz)\b/.test(t)) return 'chill';
  if (/\b(remix|house|techno|edm|mix)\b/.test(t)) return 'electro';
  if (/\b(rap|drill|trap|freestyle)\b/.test(t)) return 'rap';
  return 'pop';
}

// Ambiance d'une liste de morceaux = la plus fréquente
export function dominantMood(moods: Mood[]): Mood {
  const c = new Map<Mood, number>(); moods.forEach(m => c.set(m, (c.get(m) || 0) + 1));
  return [...c.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] || 'pop';
}

// Ta signature musicale : l'ambiance que tu écoutes le plus (temps d'écoute des 7 derniers jours, sinon tout le journal).
export type Taste = { mood: Mood; share: number; recent: boolean } | null;
export function tasteFrom(log: { i: string; t: number; s: number }[], moodOf: (id: string) => Mood): Taste {
  const week = Date.now() - 7 * 864e5;
  let rows = log.filter((l) => l.t >= week && l.s >= 20); let recent = true;
  if (rows.length < 5) { rows = log.filter((l) => l.s >= 20).slice(-300); recent = false; }
  if (!rows.length) return null;
  const c = new Map<Mood, number>(); let total = 0;
  for (const l of rows) { const m = moodOf(l.i); c.set(m, (c.get(m) || 0) + l.s); total += l.s; }
  const [mood, s] = [...c.entries()].sort((x, y) => y[1] - x[1])[0];
  return { mood, share: Math.round((s / total) * 100), recent };
}

// Chaque ambiance a sa personnalité : un petit nom et ses phrases d'accueil (*mot* = mis en couleur).
export const MOOD_SOUL: Record<Mood, { title: string; lines: string[] }> = {
  rap:     { title: 'Rap nocturne', lines: ['Le flow est *posé*.', 'Ça kicke *sévère* aujourd’hui.', 'Basses lourdes, tête qui *bouge*.', 'Un seize mesures et *ça repart*.'] },
  rock:    { title: 'Rock électrique', lines: ['Les amplis sont *chauds*.', 'Monte le volume, *encore*.', 'Riff en tête, *pied au plancher*.', 'Ça sent la *scène*.'] },
  soul:    { title: 'Soul de velours', lines: ['Tout en *douceur*.', 'Une voix, un groove, *rien d’autre*.', 'Le groove fait le *reste*.', 'Lumière tamisée, son *chaud*.'] },
  pop:     { title: 'Pop lumineuse', lines: ['Refrain en tête, *sourire* aux lèvres.', 'On chante *tous ensemble* ?', 'Une dose de *bonne humeur*.', 'Ça va être *ton tube*.'] },
  electro: { title: 'Électro nuit blanche', lines: ['Le kick est *lancé*.', 'Lumières basses, *BPM en hausse*.', 'Laisse le beat te *porter*.', 'Le drop arrive *bientôt*.'] },
  chill:   { title: 'Chill au ralenti', lines: ['Respire, *tout va bien*.', 'On ralentit le *tempo*.', 'Un son pour *flotter*.', 'Doucement, *sans pression*.'] },
  chanson: { title: 'Chanson d’ici', lines: ['Des mots qui *restent*.', 'Une chanson, *une histoire*.', 'Le refrain qu’on *connaît par cœur*.', 'Des paroles qui *touchent*.'] },
  latino:  { title: 'Latino soleil', lines: ['Ça danse *dans le salon* ?', 'Le soleil dans les *enceintes*.', 'Les hanches *suivent* déjà.', 'Un rythme qui *réchauffe*.'] },
};
