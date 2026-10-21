import {
  User, FolderKanban, Handshake, Building2, Package, Cpu, Users, Hash, Tag, Gavel, FileText, Circle,
} from 'lucide-react';

// Palette di nodi leggibile sia su sfondo chiaro che scuro.
export const TYPE_META = {
  Persona: { color: '#6d7cff', icon: User },
  Progetto: { color: '#f59e0b', icon: FolderKanban },
  Cliente: { color: '#ec4899', icon: Handshake },
  Organizzazione: { color: '#a855f7', icon: Building2 },
  Prodotto: { color: '#10b981', icon: Package },
  Tecnologia: { color: '#06b6d4', icon: Cpu },
  Team: { color: '#84cc16', icon: Users },
  Canale: { color: '#64748b', icon: Hash },
  Argomento: { color: '#f97316', icon: Tag },
  Decisione: { color: '#ef4444', icon: Gavel },
  Documento: { color: '#0ea5e9', icon: FileText },
};

export const colorOf = (type) => TYPE_META[type]?.color || '#94a3b8';
export const iconOf = (type) => TYPE_META[type]?.icon || Circle;

// Colori del canvas del grafo per tema.
export const GRAPH_THEME = {
  dark: {
    background: '#060814',
    label: 'rgba(226,232,240,0.92)',
    label3d: '#b9c0d8',
    labelBg: 'rgba(10,14,30,0.78)',
    link: 'rgba(148,163,184,0.16)',
    linkActive: 'rgba(196,181,253,0.75)',
    linkDim: 'rgba(148,163,184,0.04)',
    particle: '#c4b5fd',
    ring: '#ffffff',
    glow: true,
  },
  light: {
    background: '#f5f6fb',
    label: 'rgba(15,23,42,0.88)',
    label3d: '#1e253d',
    labelBg: 'rgba(255,255,255,0.88)',
    link: 'rgba(71,85,105,0.18)',
    linkActive: 'rgba(109,74,255,0.7)',
    linkDim: 'rgba(71,85,105,0.05)',
    particle: '#6d4aff',
    ring: '#0f172a',
    glow: false,
  },
};

export function hexToRgba(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}
