// For now a session is shown as text with its pauses (no audio yet).
// Audio playback comes later, once the voice is chosen (workstream D).
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { getSession, isPublished } from "../../content";
import { LanguageSwitch } from "../../components/LanguageSwitch";
import type { Lang } from "../../i18n";
import { colors } from "../../theme";

export default function SessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const session = getSession(String(id));

  if (!session || (!__DEV__ && !isPublished(session, lang))) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>{t("session.notFound")}</Text>
      </View>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: "", headerRight: () => <LanguageSwitch /> }} />
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.title}>{session.title[lang]}</Text>
        <Text style={styles.muted}>{t("home.minutes", { count: session.targetMin })}</Text>
        {!isPublished(session, lang) && <Text style={styles.badge}>{t("status.preview")}</Text>}
        <View style={styles.steps}>
          {session.body[lang].map((step, i) =>
            step.type === "line" ? (
              <Text key={i} style={styles.line}>
                {step.text}
              </Text>
            ) : (
              <Text key={i} style={styles.pause}>
                {t("session.pause", { seconds: step.seconds })}
              </Text>
            )
          )}
        </View>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  body: { padding: 20, paddingBottom: 48, maxWidth: 640, width: "100%", alignSelf: "center" },
  title: { fontSize: 26, fontWeight: "700", color: colors.text, marginBottom: 4 },
  muted: { fontSize: 14, color: colors.muted },
  badge: {
    alignSelf: "flex-start",
    marginTop: 8,
    fontSize: 12,
    color: colors.warn,
    backgroundColor: colors.warnSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: "hidden",
  },
  steps: { marginTop: 20, gap: 10 },
  line: { fontSize: 18, lineHeight: 28, color: colors.text },
  pause: { fontSize: 13, color: colors.accent, fontStyle: "italic", paddingVertical: 2 },
});
