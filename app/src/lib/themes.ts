// Thèmes d'Écho : soit les couleurs suivent la musique (ambiance ou pochette), soit un style fixe avec sa personnalité.
import { MOODS, type Mood } from './moods';
import { getState } from './store';

export type ThemeKey = 'ambiance' | 'pochette' | 'vinyle' | 'neon' | 'aube' | 'ocean' | 'foret' | 'or' | 'studio';
export type Theme = { name: string; line: string; a?: string; b?: string; paper?: string; night?: string };

export const THEMES: Record<ThemeKey, Theme> = {
  ambiance: { name: 'Au rythme', line: 'Couleurs, textures et animations changent avec le style du son' },
  pochette: { name: 'Pochette', line: 'Les couleurs de la pochette, le style du son' },
  vinyle:   { name: 'Vinyle',   line: 'Papier crème, macaron orange',   a: '#e8572a', b: '#f2b33d', paper: '#f4ede2', night: '#14100c' },
  neon:     { name: 'Néon',     line: 'Club, minuit, rose et cyan',     a: '#ff2bd6', b: '#22d3ee', paper: '#f6f1fa', night: '#07060d' },
  aube:     { name: 'Golden hour', line: 'Coucher de soleil, pêche et violet', a: '#ff7a59', b: '#b347d9', paper: '#fbf1ec', night: '#120a10' },
  ocean:    { name: 'Océan',    line: 'Bleu profond et lagon',          a: '#18b4c4', b: '#3b5bdb', paper: '#eef4f7', night: '#060b12' },
  foret:    { name: 'Forêt',    line: 'Vert mousse et ambre',           a: '#3f9d6b', b: '#c9a227', paper: '#f1f2ea', night: '#0a0e0b' },
  or:       { name: 'Disque d’or', line: 'Noir et or, comme un trophée', a: '#d4a017', b: '#a8741a', paper: '#f6f0e1', night: '#0d0b07' },
  studio:   { name: 'Studio',   line: 'Sobre, noir et blanc',           a: '#77727d', b: '#2f2c33', paper: '#f4f4f2', night: '#0b0b0c' },
};
export const THEME_KEYS = Object.keys(THEMES) as ThemeKey[];

export const isFixed = (k: ThemeKey) => !!THEMES[k].a;

// Couleurs d'un élément lié à une ambiance (macaron d'un vinyle, chip…) selon le thème choisi.
export function colorsFor(m: Mood): { a: string; b: string } {
  const t = THEMES[getState().palette as ThemeKey] || THEMES.ambiance;
  return t.a ? { a: t.a, b: t.b! } : { a: MOODS[m].a, b: MOODS[m].b };
}
