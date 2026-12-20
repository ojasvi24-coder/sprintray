// Single source of truth for design tokens. src/app/globals.css mirrors these values as CSS variables.
// Original palette: warm neutrals and one crimson accent; errors use a separate red-orange. Nothing here is taken from a real company.
// Grid: 8px. Type scale: 12, 14, 16, 20, 24, 32, 40. Radius: 8 (controls), 12 (cards), 16 (panels).
export const tokens = {
  space: { unit: 8 },
  radius: { sm: 8, md: 12, lg: 16 },
  touch: { min: 44 },
  type: { xs: 12, sm: 14, md: 16, lg: 20, xl: 24, xxl: 32, display: 40 },
  motion: { fast: 150, base: 220, slow: 320, easing: "cubic-bezier(0.2, 0, 0, 1)" },
  dark: {
    bg: "#0D0A0A", surface: "#151110", raised: "#1C1716", overlay: "#271F1E", border: "#3B2F2D",
    text: "#F6F0EE", textMuted: "#B8AAA6", primary: "#C8102E", primaryText: "#FFFFFF", link: "#FF8A9B",
    progress: "#FF8A9B", done: "#34D399", warn: "#FBBF24", error: "#FF8F5C",
  },
  light: {
    bg: "#FAF7F5", surface: "#FFFFFF", raised: "#FFFFFF", overlay: "#F2ECE9", border: "#E1D6D2",
    text: "#1C1412", textMuted: "#645450", primary: "#B01030", primaryText: "#FFFFFF", link: "#A30F2B",
    progress: "#A30F2B", done: "#047857", warn: "#92400E", error: "#B03A00",
  },
} as const;

export type Theme = "dark" | "light";
