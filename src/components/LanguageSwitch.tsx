import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { LANGUAGES, setLanguage, type Lang } from "../i18n";
import { colors } from "../theme";

export function LanguageSwitch() {
  const { t, i18n } = useTranslation();
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={t("language.label")}>
      {LANGUAGES.map((lang: Lang) => {
        const active = i18n.language === lang;
        return (
          <Pressable
            key={lang}
            onPress={() => setLanguage(lang)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            style={[styles.pill, active && styles.pillActive]}
          >
            <Text style={[styles.text, active && styles.textActive]}>{t(`language.${lang}`)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 6 },
  pill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.accentSoft },
  pillActive: { backgroundColor: colors.accent },
  text: { color: colors.accent, fontWeight: "600" },
  textActive: { color: "#fff" },
});
