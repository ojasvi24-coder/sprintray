// Single source of truth for design tokens. Components use CSS variables derived from this file.
// Inspired by observed sprintray.com patterns (see DESIGN.md). Status colors are my own decision.
export const tokens = {
  space: { unit: 4 },
  radius: { sm: 4, md: 5 },
  touch: { min: 44 },
  shadow: { card: "0 1px 2px rgb(0 0 0 / 0.12)" },
  type: { xs: 12, sm: 14, md: 16, lg: 20, xl: 24, xxl: 32 },
  motion: { fast: 150, base: 200, slow: 250, easing: "cubic-bezier(0.2, 0, 0, 1)" },
  dark: {
    bg: "#000000",
    surface: "#0B0B0B",
    raised: "#141414",
    overlay: "#1E1F20",
    border: "#303132",
    text: "#FFFFFF",
    textMuted: "#A8ABAD",
    primary: "#CC0033",
    primaryText: "#FFFFFF",
    link: "#FD0301",
    progress: "#4DA3FF",
    done: "#2FBF71",
    warn: "#F2A93B",
    error: "#FF3B5C",
  },
  light: {
    bg: "#FFFFFF",
    surface: "#F6F6F7",
    raised: "#FFFFFF",
    overlay: "#EDEEEF",
    border: "#D5D7D9",
    text: "#101112",
    textMuted: "#55595C",
    primary: "#CC0033",
    primaryText: "#FFFFFF",
    link: "#B00028",
    progress: "#0B63C4",
    done: "#12804A",
    warn: "#8A5A00",
    error: "#B00028",
  },
} as const;

export type Theme = "dark" | "light";
