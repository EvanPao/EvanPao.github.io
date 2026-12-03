// Partager un son, une playlist ou une image (partage iPhone, sinon copie du lien / téléchargement).
import { toast, trackById, type Playlist } from './store';
import { pretty } from './clean';

type Bridge = { shareText?: (t: string) => void; shareImage?: (name: string, dataUrl: string) => void; saveFile?: unknown };
const bridge = () => (window as unknown as { echo?: Bridge }).echo;

export async function shareText(text: string, done = 'Lien copié : colle-le dans un message.') {
  const b = bridge();
  if (b?.shareText) { b.shareText(text); return; }
  const nav = navigator as Navigator & { share?: (d: { text: string }) => Promise<void> };
  if (nav.share && !(window as unknown as { echo?: { desktop?: boolean } }).echo?.desktop) { try { await nav.share({ text }); return; } catch { /* annulé */ return; } }
  try { await navigator.clipboard.writeText(text); toast(done); }
  catch { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast(done); }
}

export function shareTrack(id: string) {
  const t = trackById(id); const p = t ? pretty(t) : { song: 'Un son', artist: '' };
  shareText(`${p.song}${p.artist ? ' — ' + p.artist : ''}\nhttps://youtu.be/${id}`);
}

export function sharePlaylist(p: Playlist, fromYouTube: boolean) {
  const url = fromYouTube ? `https://www.youtube.com/playlist?list=${p.id}`
    : `https://www.youtube.com/watch_videos?video_ids=${p.tracks.slice(0, 50).map((t) => t.id).join(',')}`;
  shareText(`${p.title} (${p.tracks.length} sons)\n${url}`);
}

export function shareImage(name: string, canvas: HTMLCanvasElement) {
  const url = canvas.toDataURL('image/png');
  const b = bridge();
  if (b?.shareImage) { b.shareImage(name, url); return; }
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  toast('Image enregistrée dans tes téléchargements.');
}
