// Ordinateur : sélection de plusieurs morceaux (Ctrl+clic, Maj+clic) et glisser-déposer vers une playlist, les favoris ou la file.
import { useSyncExternalStore } from 'react';

export const PC = !!(window as unknown as { echo?: { pc?: boolean } }).echo?.pc || matchMedia('(hover: hover) and (pointer: fine)').matches;
let sel: string[] = []; let anchor = '';
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const sub = (f: () => void) => { subs.add(f); return () => subs.delete(f); };
export const useSelected = (id: string) => useSyncExternalStore(sub, () => sel.includes(id));
export const useSelection = () => useSyncExternalStore(sub, () => sel);
export const selection = () => sel;
export function clearSel() { if (sel.length) { sel = []; anchor = ''; emit(); } }
export function toggleSel(id: string) { sel = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]; anchor = id; emit(); }
// Maj+clic : tout ce qui se trouve entre le dernier morceau choisi et celui-ci, dans la même liste
export function rangeSel(id: string, row: HTMLElement) {
  const rows = [...(row.closest('.list, .view')?.querySelectorAll<HTMLElement>('[data-tid]') || [])].map((r) => r.dataset.tid!);
  const a = rows.indexOf(anchor), b = rows.indexOf(id);
  if (a < 0 || b < 0) { toggleSel(id); return; }
  const part = rows.slice(Math.min(a, b), Math.max(a, b) + 1);
  sel = [...new Set([...sel, ...part])]; emit();
}

// ---------- Glisser-déposer ----------
const MIME = 'application/x-echo-tracks';
let dragging: string[] = [];
export function dragStart(e: React.DragEvent, id: string, label: string) {
  dragging = sel.includes(id) ? [...sel] : [id];
  e.dataTransfer.setData(MIME, JSON.stringify(dragging)); e.dataTransfer.setData('text/plain', label); e.dataTransfer.effectAllowed = 'copy';
  const chip = document.createElement('div'); chip.className = 'drag-chip'; chip.textContent = dragging.length > 1 ? `${dragging.length} morceaux` : label;
  document.body.appendChild(chip); e.dataTransfer.setDragImage(chip, 14, 18); setTimeout(() => chip.remove(), 0);
  document.documentElement.classList.add('dragging-tracks');
}
export function dragEnd() { dragging = []; document.documentElement.classList.remove('dragging-tracks'); document.querySelectorAll('.drop-over').forEach((x) => x.classList.remove('drop-over')); }
// zone où l'on peut lâcher des morceaux
export function dropZone(onDrop: (ids: string[]) => void) {
  return {
    onDragOver: (e: React.DragEvent) => { if (!dragging.length) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; (e.currentTarget as HTMLElement).classList.add('drop-over'); },
    onDragLeave: (e: React.DragEvent) => { (e.currentTarget as HTMLElement).classList.remove('drop-over'); },
    onDrop: (e: React.DragEvent) => { if (!dragging.length) return; e.preventDefault(); const ids = dragging; dragEnd(); onDrop(ids); },
  };
}
