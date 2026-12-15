// Session player. Until audio exists, it plays the script as text:
// each line stays on screen for about as long as it takes to say it,
// and each [pause Ns] counts down in silence.
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { getSession, isReviewed, isVisible, listAllIds } from "../../content";
import { formatClock, timeline } from "../../content/timing";
import { useTextPlayer } from "../../player/useTextPlayer";
import { LanguageSwitch } from "../../components/LanguageSwitch";
import { useRestoreLanguage, type Lang } from "../../i18n";
import { colors } from "../../theme";

const KEEP_AWAKE_TAG = "session-player";

// Web export: pre-render one page per session so the pilot works on any static host.
export function generateStaticParams(): { id: string }[] {
  return listAllIds().map((id) => ({ id }));
}

export default function SessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  useRestoreLanguage();
  const lang = i18n.language as Lang;
  const session = getSession(String(id));
  const visible = !!session && isVisible(session, lang);

  const durations = useMemo(() => (session && visible ? timeline(session, lang) : []), [session, lang, visible]);
  const player = useTextPlayer(durations);
  const [showText, setShowText] = useState(false);

  // Keep the screen on while a session is playing.
  useEffect(() => {
    if (player.state !== "playing") return;
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    };
  }, [player.state]);

  if (!session || !visible) {
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ title: "", headerRight: () => <LanguageSwitch /> }} />
        <Text style={styles.muted}>{t("session.notFound")}</Text>
      </View>
    );
  }

  const steps = session.body[lang];
  const step = steps[player.index];
  // The last spoken line before the current step (shown faded during pauses).
  const lastLine = [...steps.slice(0, player.index + 1)].reverse().find((s) => s.type === "line");
  const progress = player.total ? player.elapsed / player.total : 0;
  const isPlaying = player.state === "playing";
  const pauseLeft = step?.type === "pause" ? Math.ceil((player.stepDuration - player.stepElapsed) / 1000) : 0;

  return (
    <>
      <Stack.Screen options={{ title: "", headerRight: () => <LanguageSwitch /> }} />
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.title}>{session.title[lang]}</Text>
        <Text style={styles.muted}>{t("home.minutes", { count: session.targetMin })}</Text>
        {!isReviewed(session, lang) && <Text style={styles.badge}>{t("status.preview")}</Text>}

        <View style={styles.stage} accessibilityLiveRegion="polite">
          {player.state === "idle" ? (
            <Text style={styles.hint}>{t("session.textOnly")}</Text>
          ) : player.state === "done" ? (
            <View style={styles.doneBox}>
              <Text style={styles.doneTitle}>{t("session.doneTitle")}</Text>
              <Text style={styles.hint}>{t("session.doneHint")}</Text>
            </View>
          ) : step?.type === "line" ? (
            <Text style={styles.current}>{step.text}</Text>
          ) : (
            <View style={styles.pauseBox}>
              {lastLine?.type === "line" && <Text style={styles.faded}>{lastLine.text}</Text>}
              <View style={styles.breathDot} />
              <Text style={styles.pauseText}>
                {t("session.pauseNow")} · {t("session.secondsLeft", { seconds: Math.max(0, pauseLeft) })}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.min(100, progress * 100)}%` }]} />
        </View>
        <View style={styles.clockRow}>
          <Text style={styles.clock}>{formatClock(player.elapsed)}</Text>
          <Text style={styles.clock}>{formatClock(player.total)}</Text>
        </View>

        {player.state === "done" ? (
          <View style={styles.controls}>
            <ControlButton label={t("session.again")} onPress={player.play} />
            <ControlButton label={t("session.toList")} primary onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
          </View>
        ) : (
          <View style={styles.controls}>
            <ControlButton icon="‹" label={t("session.prev")} onPress={player.prev} disabled={player.index === 0} />
            <ControlButton
              primary
              label={isPlaying ? t("session.hold") : player.state === "idle" ? t("session.play") : t("session.resume")}
              onPress={isPlaying ? player.pause : player.play}
            />
            <ControlButton icon="›" label={t("session.next")} onPress={player.next} disabled={player.index >= steps.length - 1} />
          </View>
        )}
        {player.state !== "idle" && player.state !== "done" && (
          <Pressable onPress={player.restart} style={styles.linkBtn} accessibilityRole="button">
            <Text style={styles.link}>{t("session.restart")}</Text>
          </Pressable>
        )}

        <Pressable onPress={() => setShowText((v) => !v)} style={styles.linkBtn} accessibilityRole="button">
          <Text style={styles.link}>{showText ? t("session.hideText") : t("session.showText")}</Text>
        </Pressable>
        {showText && (
          <View style={styles.steps}>
            {steps.map((s, i) => {
              const active = i === player.index && player.state !== "idle";
              return s.type === "line" ? (
                <Text key={i} style={[styles.line, active && styles.lineActive]}>
                  {s.text}
                </Text>
              ) : (
                <Text key={i} style={[styles.pause, active && styles.lineActive]}>
                  {t("session.pause", { seconds: s.seconds })}
                </Text>
              );
            })}
          </View>
        )}
      </ScrollView>
    </>
  );
}

// With an icon, the button shows only the icon; the label is read by screen readers.
function ControlButton(props: { label: string; icon?: string; onPress: () => void; primary?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      accessibilityState={{ disabled: !!props.disabled }}
      style={[styles.btn, props.icon && styles.btnIcon, props.primary && styles.btnPrimary, props.disabled && styles.btnDisabled]}
    >
      <Text style={[styles.btnText, props.icon && styles.btnIconText, props.primary && styles.btnTextPrimary]}>
        {props.icon ?? props.label}
      </Text>
    </Pressable>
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
  stage: {
    marginTop: 24,
    minHeight: 240,
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 24,
    justifyContent: "center",
  },
  current: { fontSize: 22, lineHeight: 34, color: colors.text, textAlign: "center" },
  hint: { fontSize: 16, lineHeight: 24, color: colors.muted, textAlign: "center" },
  pauseBox: { alignItems: "center", gap: 16 },
  faded: { fontSize: 17, lineHeight: 26, color: colors.muted, opacity: 0.6, textAlign: "center" },
  breathDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: colors.accentSoft },
  pauseText: { fontSize: 14, color: colors.accent },
  doneBox: { alignItems: "center", gap: 8 },
  doneTitle: { fontSize: 22, fontWeight: "600", color: colors.text },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.accentSoft, marginTop: 20, overflow: "hidden" },
  fill: { height: 6, backgroundColor: colors.accent },
  clockRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 6 },
  clock: { fontSize: 13, color: colors.muted, fontVariant: ["tabular-nums"] },
  controls: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 12, marginTop: 20, flexWrap: "wrap" },
  btn: { paddingHorizontal: 18, paddingVertical: 12, borderRadius: 999, backgroundColor: colors.accentSoft },
  btnIcon: { width: 48, height: 48, paddingHorizontal: 0, paddingVertical: 0, alignItems: "center", justifyContent: "center" },
  btnIconText: { fontSize: 26, lineHeight: 28 },
  btnPrimary: { backgroundColor: colors.accent, paddingHorizontal: 28, minWidth: 160, alignItems: "center" },
  btnDisabled: { opacity: 0.4 },
  btnText: { color: colors.accent, fontWeight: "600", fontSize: 16 },
  btnTextPrimary: { color: "#fff" },
  linkBtn: { alignSelf: "center", marginTop: 14, padding: 6 },
  link: { color: colors.accent, fontSize: 15, textDecorationLine: "underline" },
  steps: { marginTop: 16, gap: 10 },
  line: { fontSize: 17, lineHeight: 26, color: colors.text },
  lineActive: { backgroundColor: colors.accentSoft, borderRadius: 6 },
  pause: { fontSize: 13, color: colors.accent, fontStyle: "italic", paddingVertical: 2 },
});
