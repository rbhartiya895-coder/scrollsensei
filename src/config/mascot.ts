/** The fox sensei's evolution line, one form per rank. Artwork comes from scripts/build-mascot.mjs, so keep the colours in step. */
export const foxForms = {
  E: { name: "Page Kit", mark: "#f97316", fur: "#fdf0dc", cloth: "#facc15", dark: false },
  D: { name: "Fern Scout", mark: "#0daa76", fur: "#f0fdf6", cloth: "#fabe24", band: "#0b7d59", gem: "#34d399", dark: false },
  C: { name: "Tide Hunter", mark: "#02a0dc", fur: "#e6f7ff", cloth: "#2f6bf0", band: "#1d4ed8", gem: "#22d3ee", dark: false },
  B: { name: "Flame Weaver", mark: "#ff6418", fur: "#544662", cloth: "#e12d2d", band: "#b91c1c", gem: "#ff6b1a", dark: true },
  A: { name: "Sun Sage", mark: "#f7aa0c", fur: "#fffae6", cloth: "#7c3aed", crown: "#fbbf24", gem: "#7c3aed", dark: false },
  S: { name: "Astral Sensei", mark: "#c48cff", fur: "#5242a0", cloth: "#22cdeb", crown: "#c4b5fd", gem: "#22d3ee", dark: true },
} satisfies Record<string, FoxForm>;

export type FoxForm = { name: string; mark: string; fur: string; cloth: string; band?: string; crown?: string; gem?: string; dark: boolean };

export function foxForm(rank: string): FoxForm {
  return rank in foxForms ? foxForms[rank as keyof typeof foxForms] : foxForms.E;
}
