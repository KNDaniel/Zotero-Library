export type PluginLanguage = "es" | "en";

let language: PluginLanguage = "es";

export function setPluginLanguage(obsidianLanguage: string): void {
  language = /^es(?:[-_]|$)/i.test(obsidianLanguage) ? "es" : "en";
}

export function uiLocale(): PluginLanguage {
  return language;
}

export function isEnglish(): boolean {
  return language === "en";
}

export function t(spanish: string, english: string): string {
  return isEnglish() ? english : spanish;
}
