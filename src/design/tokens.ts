// Single source of truth for design tokens. src/app/globals.css mirrors these values as CSS variables.
// Original palette: cool slate neutrals and one indigo accent. Nothing here is taken from a real company.
// Grid: 8px. Type scale: 12, 14, 16, 20, 24, 32, 40. Radius: 8 (controls), 12 (cards), 16 (panels).
export const tokens = {
  space: { unit: 8 },
  radius: { sm: 8, md: 12, lg: 16 },
  touch: { min: 44 },
  type: { xs: 12, sm: 14, md: 16, lg: 20, xl: 24, xxl: 32, display: 40 },
  motion: { fast: 150, base: 220, slow: 320, easing: "cubic-bezier(0.2, 0, 0, 1)" },
  dark: {
    bg: "#0A0C11", surface: "#11141B", raised: "#171B24", overlay: "#202533", border: "#2A3040",
    text: "#EAEDF3", textMuted: "#9BA4B6", primary: "#5A62E8", primaryText: "#FFFFFF", link: "#A5ABFF",
    progress: "#6CB1FF", done: "#34D399", warn: "#FBBF24", error: "#F87171",
  },
  light: {
    bg: "#F6F7FA", surface: "#FFFFFF", raised: "#FFFFFF", overlay: "#EDEFF4", border: "#D9DEE7",
    text: "#10131A", textMuted: "#4F5A6B", primary: "#4F46E5", primaryText: "#FFFFFF", link: "#4338CA",
    progress: "#1D4ED8", done: "#047857", warn: "#92400E", error: "#B91C1C",
  },
} as const;

export type Theme = "dark" | "light";
