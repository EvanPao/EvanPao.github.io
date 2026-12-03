// Outils texte : titres YouTube nettoyés pour l'affichage, découpage artiste / titre (paroles, ambiance).
export function channelName(author: string) {
  return (author || '').replace(/VEVO$/, '').replace(/ - Topic$/, '').trim();
}

export function splitTitle(title: string, author: string): { artist: string; song: string } {
  const t = (title || '')
    .replace(/\s*[\(\[][^\)\]]*(official|officiel|clip|audio|lyrics?|paroles|visuali[sz]er|video|vidéo|mv|hd|4k|remaster|live|from|ft\.?|feat\.?)[^\)\]]*[\)\]]/gi, '')
    .replace(/\s*\|.*$/, '').replace(/[“”"']/g, (m) => (m === "'" ? "'" : '')).trim();
  const parts = t.split(/\s[-–—]\s/);
  if (parts.length > 1) return { artist: parts[0].trim(), song: parts.slice(1).join(' - ').replace(/\s+(ft|feat)\.?\s.*$/i, '').trim() };
  return { artist: channelName(author), song: t.replace(/\s+(ft|feat)\.?\s.*$/i, '').trim() };
}

// Titre affiché : sans « (Clip officiel) », « Lyrics »… ni le nom de l'artiste devant ; artiste tiré du titre si possible.
const prettyCache = new Map<string, { song: string; artist: string }>();
export function pretty(t: { title: string; author: string } | undefined): { song: string; artist: string } {
  if (!t) return { song: '', artist: '' };
  const key = t.title + '\u0000' + t.author;
  const hit = prettyCache.get(key); if (hit) return hit;
  const raw = t.title || '';
  const feat = raw.match(/[(\[]?\s*\b(?:feat\.?|ft\.?|featuring)\s+([^()[\]|]+?)\s*(?:[()[\]]|\||$|\s[-–—]\s)/i)?.[1]?.trim();
  let { artist, song } = splitTitle(raw, t.author);
  song = song.replace(/\s*[-–—|:]\s*(clip|official|officiel|lyrics?|paroles|audio|video|vidéo)\b.*$/i, '').replace(/\s{2,}/g, ' ').trim();
  if (!song) song = raw;
  song = song.replace(/^['‘’](.+)['‘’]$/, '$1');
  // « NewJeans (뉴진스) 'How Sweet' Official MV » : artiste puis titre entre guillemets
  const q = !/\s[-–—]\s/.test(raw) && raw.match(/^([^'‘’"“”]+?)\s*['‘"“](.+?)['’"”]/);
  if (q) { artist = q[1].replace(/\s*\(.*?\)\s*/g, ' ').trim() || artist; song = q[2].trim(); }
  // titres en MAJUSCULES : « OCÉAN DE PROBLÈMES » -> « Océan de problèmes » (seulement à partir de 2 mots)
  if (song === song.toUpperCase() && /\p{Lu}/u.test(song) && song.split(/\s+/).length >= 2) song = song.charAt(0) + song.slice(1).toLowerCase();
  if (feat && !new RegExp('feat|ft\\.', 'i').test(song) && !artist.toLowerCase().includes(feat.toLowerCase())) song += ` (feat. ${feat})`;
  const out = { song, artist: artist || channelName(t.author) };
  prettyCache.set(key, out);
  return out;
}

export const thumb = (id: string, q: 'mqdefault' | 'hqdefault' | 'maxresdefault' | 'sddefault' = 'mqdefault') => `https://i.ytimg.com/vi/${id}/${q}.jpg`;

export function fmtTime(s: number) {
  if (!isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export function fold(s: string) {
  return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export function playlistIdFromLink(link: string): string | null {
  const m = link.match(/[?&]list=([A-Za-z0-9_-]+)/);
  if (m) return m[1];
  if (/^[A-Za-z0-9_-]{10,}$/.test(link.trim())) return link.trim();
  return null;
}
