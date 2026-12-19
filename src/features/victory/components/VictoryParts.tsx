import { View } from "react-native";
import { useTranslation } from "react-i18next";

import {
  AppText,
  Card,
  IconBadge,
  IconButton,
  ProgressBar,
  type IconName,
} from "@/components/ui";
import { achievementText, rankName } from "@/content/achievements";
import { useTheme } from "@/theme/ThemeProvider";

import type {
  AchievementCategory,
  AchievementState,
} from "../domain/achievements";
import type { LevelInfo } from "../domain/powerLevel";
import type { DayStreak } from "../domain/streak";

export const CATEGORY_ICON: Record<AchievementCategory, IconName> = {
  training: "barbell-outline",
  strength: "trophy-outline",
  wellbeing: "leaf-outline",
};

/** Level, rank and the bar towards the next level. */
export function PowerLevelBlock({ level }: { level: LevelInfo }) {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const nf = new Intl.NumberFormat(i18n.language);
  const fraction = level.xpForNextLevel
    ? level.xpIntoLevel / level.xpForNextLevel
    : 1;
  return (
    <View style={{ gap: spacing.sm }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "flex-end",
          gap: spacing.md,
        }}
      >
        <IconBadge icon="flash" tone="solid" size={48} />
        <View style={{ flex: 1 }}>
          <AppText variant="caption" tone="secondary">
            {rankName(level.level, i18n.language)}
          </AppText>
          <AppText variant="title">
            {t("victory.level", { level: level.level })}
          </AppText>
        </View>
        <AppText variant="caption" tone="secondary">
          {t("victory.totalXp", { xp: nf.format(level.totalXp) })}
        </AppText>
      </View>
      <ProgressBar
        fraction={fraction}
        accessibilityLabel={
          level.xpForNextLevel
            ? t("victory.toNextA11y", {
                into: nf.format(level.xpIntoLevel),
                need: nf.format(level.xpForNextLevel),
                next: level.level + 1,
              })
            : t("victory.maxLevel")
        }
      />
      <AppText variant="caption" tone="secondary">
        {level.xpForNextLevel
          ? t("victory.toNext", {
              left: nf.format(level.xpForNextLevel - level.xpIntoLevel),
              next: level.level + 1,
            })
          : t("victory.maxLevel")}
      </AppText>
    </View>
  );
}

/** One achievement: unlocked ones show the day, locked ones their progress. */
export function AchievementRow({
  state,
  dateFormat,
  onShare,
}: {
  state: AchievementState;
  dateFormat: Intl.DateTimeFormat;
  onShare?: (id: AchievementState["id"]) => void;
}) {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const copy = achievementText(state.id, i18n.language);
  const unlocked = state.unlockedOn != null;
  const nf = new Intl.NumberFormat(i18n.language);
  const [y, m, d] = (state.unlockedOn ?? "2000-01-01").split("-").map(Number);
  const status = unlocked
    ? t("victory.unlockedOn", {
        date: dateFormat.format(
          new Date(y as number, (m as number) - 1, d as number),
        ),
      })
    : t("victory.progress", {
        done: nf.format(state.progress),
        target: nf.format(state.target),
      });
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingVertical: spacing.sm,
        opacity: unlocked ? 1 : 0.8,
      }}
    >
      <View
        accessible
        accessibilityLabel={`${copy.title}. ${copy.description} ${status}`}
        style={{
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.md,
        }}
      >
        <IconBadge
          icon={
            unlocked ? CATEGORY_ICON[state.category] : "lock-closed-outline"
          }
          tone={unlocked ? "accent" : "neutral"}
        />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="bodyStrong">{copy.title}</AppText>
          <AppText variant="caption" tone="secondary">
            {copy.description}
          </AppText>
          {unlocked ? (
            <AppText variant="caption" tone="accent">
              {status}
            </AppText>
          ) : (
            <View style={{ gap: 4, marginTop: 2 }}>
              <ProgressBar
                fraction={state.progress / state.target}
                height={4}
                accessibilityLabel={status}
              />
              <AppText variant="caption" tone="tertiary">
                {status}
              </AppText>
            </View>
          )}
        </View>
      </View>
      {unlocked && onShare ? (
        <IconButton
          icon="share-outline"
          accessibilityLabel={t("share.openAchievement", { name: copy.title })}
          onPress={() => onShare(state.id)}
        />
      ) : null}
    </View>
  );
}

/** Card wrapper for a list of achievements, with thin dividers. */
export function AchievementList({
  items,
  dateFormat,
  onShare,
}: {
  items: readonly AchievementState[];
  dateFormat: Intl.DateTimeFormat;
  onShare?: (id: AchievementState["id"]) => void;
}) {
  const { colors, spacing } = useTheme();
  return (
    <Card style={{ paddingVertical: spacing.sm }}>
      {items.map((a, i) => (
        <View
          key={a.id}
          style={
            i > 0
              ? { borderTopWidth: 1, borderTopColor: colors.border }
              : undefined
          }
        >
          <AchievementRow state={a} dateFormat={dateFormat} onShare={onShare} />
        </View>
      ))}
    </Card>
  );
}

/** Day streak: days in a row (rest days included), training days, and how much rest is left. */
export function StreakBlock({
  streak,
  compact = false,
}: {
  streak: DayStreak;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const active = streak.days > 0;
  const title = active
    ? t("streak.days", { count: streak.days })
    : t("streak.none");
  const sub = active
    ? t("streak.trained", { count: streak.trainedDays })
    : t("streak.start");
  const today = !active
    ? null
    : streak.trainedToday
      ? t("streak.doneToday", { count: streak.restLeft })
      : t("streak.restLeft", { count: streak.restLeft });
  return (
    <View style={{ gap: spacing.sm }}>
      <View
        style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}
      >
        <IconBadge
          icon="flame"
          tone={active ? "solid" : "neutral"}
          size={compact ? 32 : 48}
        />
        <View style={{ flex: 1 }}>
          <AppText variant={compact ? "bodyStrong" : "title"}>{title}</AppText>
          <AppText variant="caption" tone="secondary">
            {sub}
          </AppText>
        </View>
      </View>
      {today ? (
        <AppText variant="caption" tone="secondary">
          {today}
        </AppText>
      ) : null}
      {compact ? null : (
        <>
          <AppText variant="caption" tone="secondary">
            {t("streak.saved", { count: streak.savedRest })}
          </AppText>
          {streak.bestDays > streak.days ? (
            <AppText variant="caption" tone="tertiary">
              {t("streak.best", { count: streak.bestDays })}
            </AppText>
          ) : null}
        </>
      )}
    </View>
  );
}
