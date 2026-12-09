import type { CSSProperties } from "react";

export const ACCENT_THEMES = [
  { id: "lime", name: "Lime", description: "The original Buff Me Up look", colors: { 200: "#d9f99d", 300: "#bef264", 400: "#a3e635" } },
  { id: "ocean", name: "Ocean Blue", description: "Cool and clear", colors: { 200: "#bfdbfe", 300: "#93c5fd", 400: "#60a5fa" } },
  { id: "purple", name: "Purple", description: "A little more personality", colors: { 200: "#ddd6fe", 300: "#c4b5fd", 400: "#a78bfa" } },
  { id: "orange", name: "Orange", description: "Warm and energetic", colors: { 200: "#fed7aa", 300: "#fdba74", 400: "#fb923c" } },
  { id: "rose", name: "Rose", description: "Bright and expressive", colors: { 200: "#fecdd3", 300: "#fda4af", 400: "#fb7185" } },
] as const;
export type AccentTheme = typeof ACCENT_THEMES[number]["id"] | `#${string}`;
export const DEFAULT_ACCENT_THEME: AccentTheme = "lime";
export function isAccentTheme(value: unknown): value is AccentTheme {
  return ACCENT_THEMES.some(theme => theme.id === value) || (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value));
}
export function normalizeAccentTheme(value: unknown): AccentTheme {
  return isAccentTheme(value) ? value : DEFAULT_ACCENT_THEME;
}
export function accentPalette(theme: AccentTheme) {
  return ACCENT_THEMES.find(item => item.id === theme) ?? { name: theme, colors: { 200: theme, 300: theme, 400: theme } };
}
export function accentVariables(theme: AccentTheme): CSSProperties & Record<`--accent-${200 | 300 | 400}`, string> {
  const { colors } = accentPalette(theme);
  const channels = [1, 3, 5].map(index => parseInt(colors[400].slice(index, index + 2), 16) / 255);
  const linear = channels.map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const luminance = linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
  return { "--accent-200": colors[200], "--accent-300": colors[300], "--accent-400": colors[400],
    "--accent-ink": luminance > 0.179 ? "#000000" : "#ffffff" } as CSSProperties & Record<`--accent-${200 | 300 | 400}`, string>;
}
export type AppearanceActionState = { status: "idle" | "success" | "error"; message?: string };
