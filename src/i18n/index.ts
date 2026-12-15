// Kazakh + Russian UI text. Session scripts are separate (see src/content).
import { useEffect } from "react";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { Platform } from "react-native";
import { getLocales } from "expo-localization";
import AsyncStorage from "@react-native-async-storage/async-storage";
import kk from "./kk.json";
import ru from "./ru.json";

export const LANGUAGES = ["kk", "ru"] as const;
export type Lang = (typeof LANGUAGES)[number];

const STORAGE_KEY = "app.language";

// First launch: use the phone's language if it is Russian, otherwise Kazakh.
function deviceLanguage(): Lang {
  const code = getLocales()[0]?.languageCode;
  return code === "ru" ? "ru" : "kk";
}

// On web, pages are pre-rendered at build time in Kazakh. The browser's own
// language is applied after the page loads (restoreLanguage), so the first
// render matches the pre-rendered HTML.
i18n.use(initReactI18next).init({
  resources: { kk: { translation: kk }, ru: { translation: ru } },
  lng: Platform.OS === "web" ? "kk" : deviceLanguage(),
  fallbackLng: "ru",
  interpolation: { escapeValue: false },
});

// Called from each screen after its first render (useRestoreLanguage):
// use the language the student picked last time, else the device language.
// It runs inside the screens, not the root layout, because on web React
// hydrates the screens after the layout; switching earlier breaks hydration.
let restored = false;
export function useRestoreLanguage() {
  useEffect(() => {
    if (restored) return;
    restored = true;
    restoreLanguage();
  }, []);
}

async function restoreLanguage() {
  let lang: Lang = deviceLanguage();
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY);
    if (saved === "kk" || saved === "ru") lang = saved;
  } catch {}
  if (i18n.language !== lang) i18n.changeLanguage(lang);
}

export function setLanguage(lang: Lang) {
  i18n.changeLanguage(lang);
  AsyncStorage.setItem(STORAGE_KEY, lang).catch(() => {});
}

export default i18n;
