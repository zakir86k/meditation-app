// Kazakh + Russian UI text. Session scripts are separate (see src/content).
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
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

i18n.use(initReactI18next).init({
  resources: { kk: { translation: kk }, ru: { translation: ru } },
  lng: deviceLanguage(),
  fallbackLng: "ru",
  interpolation: { escapeValue: false },
});

// Later launches: use the language the student picked last time.
AsyncStorage.getItem(STORAGE_KEY)
  .then((saved) => {
    if (saved === "kk" || saved === "ru") i18n.changeLanguage(saved);
  })
  .catch(() => {});

export function setLanguage(lang: Lang) {
  i18n.changeLanguage(lang);
  AsyncStorage.setItem(STORAGE_KEY, lang).catch(() => {});
}

export default i18n;
