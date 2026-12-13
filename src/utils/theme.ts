export type ThemeSelection = "system" | "light" | "dark";

const STORAGE_KEY = "stampdays-theme";

export function loadTheme(): ThemeSelection {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark" || saved === "system") return saved;
  } catch {
    // storage non disponibile
  }
  return "system";
}

export function saveTheme(theme: ThemeSelection) {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // storage non disponibile: la scelta resta per la sessione
  }
}

/** Applica il tema risolto come data-theme su <html> (il CSS fa il resto). */
export function applyTheme(theme: ThemeSelection) {
  const dark =
    theme === "dark" ||
    (theme === "system" &&
      window.matchMedia?.("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}
