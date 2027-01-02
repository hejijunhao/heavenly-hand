// The player's settings, kept in local storage. Storage can be missing or
// refused (private browsing, a locked-down web view); then the defaults hold
// for the session.

export interface Settings {
  theme: string;
  /** A key of "speeds" in config/feel.json. */
  speed: string;
}

const KEY = "heavenly-hand.settings.v1";

export function loadSettings(defaults: Settings): Settings {
  const settings: Settings = { theme: defaults.theme, speed: defaults.speed };
  try {
    const text = window.localStorage.getItem(KEY);
    if (text !== null) {
      const saved = JSON.parse(text);
      if (typeof saved.theme === "string") settings.theme = saved.theme;
      if (typeof saved.speed === "string") settings.speed = saved.speed;
    }
  } catch (error) {
    // Defaults.
  }
  return settings;
}

export function saveSettings(settings: Settings): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(settings));
  } catch (error) {
    // Not saved; the session carries on.
  }
}
