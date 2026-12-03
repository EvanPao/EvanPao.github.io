// Outils texte. L'affichage montre toujours le titre YouTube tel quel ;
// ce découpage sert seulement à chercher les paroles et à deviner l'ambiance.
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
