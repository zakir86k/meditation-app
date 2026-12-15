import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link } from "expo-router";
import { useTranslation } from "react-i18next";
import { listSessions, isReviewed } from "../content";
import { LanguageSwitch } from "../components/LanguageSwitch";
import { useRestoreLanguage, type Lang } from "../i18n";
import { colors } from "../theme";

export default function Home() {
  const { t, i18n } = useTranslation();
  useRestoreLanguage();
  const lang = i18n.language as Lang;
  const sessions = listSessions(lang);

  return (
    <SafeAreaView style={styles.screen}>
      <FlatList
        data={sessions}
        keyExtractor={(s) => s.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.headerRow}>
              <Text style={styles.title}>{t("home.title")}</Text>
              <LanguageSwitch />
            </View>
            <Text style={styles.subtitle}>{t("home.subtitle")}</Text>
          </View>
        }
        renderItem={({ item }) => (
          <Link href={{ pathname: "/session/[id]", params: { id: item.id } }} asChild>
            <Pressable style={styles.card}>
              <Text style={styles.cardTitle}>{item.title[lang]}</Text>
              <Text style={styles.cardMeta}>{t("home.minutes", { count: item.targetMin })}</Text>
              {!isReviewed(item, lang) && <Text style={styles.badge}>{t("status.preview")}</Text>}
            </Pressable>
          </Link>
        )}
        ListFooterComponent={<Text style={styles.disclaimer}>{t("disclaimer")}</Text>}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  list: { padding: 20, gap: 12, maxWidth: 640, width: "100%", alignSelf: "center" },
  header: { marginBottom: 8 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 },
  title: { fontSize: 28, fontWeight: "700", color: colors.text },
  subtitle: { fontSize: 16, color: colors.muted, marginTop: 4 },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 16, gap: 4 },
  cardTitle: { fontSize: 18, fontWeight: "600", color: colors.text },
  cardMeta: { fontSize: 14, color: colors.muted },
  badge: {
    alignSelf: "flex-start",
    marginTop: 6,
    fontSize: 12,
    color: colors.warn,
    backgroundColor: colors.warnSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: "hidden",
  },
  disclaimer: { fontSize: 13, color: colors.muted, marginTop: 16, lineHeight: 18 },
});
