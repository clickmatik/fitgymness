import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useTranslation } from "react-i18next";

import { AppText, Button, Card, Icon, IconButton } from "@/components/ui";
import { useStartRoutine } from "@/features/workouts/state/useStartWorkout";
import { notify } from "@/lib/dialogs";
import { useTheme } from "@/theme/ThemeProvider";

import { folderKey, groupByFolder } from "../domain/folders";
import type { RoutineSummary } from "../domain/types";
import { weekdaysOf } from "../domain/weekdays";
import { weekdayName } from "./weekdayLabels";

export function RoutineList({
  routines,
  workoutActive,
}: {
  routines: RoutineSummary[];
  workoutActive: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const startRoutine = useStartRoutine();
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const toggle = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  if (routines.length === 0) {
    return (
      <Card style={{ gap: spacing.sm }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.sm,
          }}
        >
          <Icon name="list-outline" size={22} color={colors.accentText} />
          <AppText variant="bodyStrong" style={{ flex: 1 }}>
            {t("routines.emptyTitle")}
          </AppText>
        </View>
        <AppText variant="caption" tone="secondary">
          {t("routines.emptyBody")}
        </AppText>
        <Button
          label={t("routines.create")}
          icon="add"
          variant="secondary"
          onPress={() => router.push("/routine/edit")}
        />
        <MoreRoutineActions />
      </Card>
    );
  }

  const onStart = async (id: string) => {
    const result = await startRoutine(id);
    if (result === "busy")
      notify(t("routines.busyTitle"), t("routines.busyBody"));
    if (result === "failed")
      notify(t("routines.startFailedTitle"), t("errors.database"));
  };

  const renderRoutine = (r: RoutineSummary) => (
    <Card
      key={r.id}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingRight: spacing.sm,
      }}
    >
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {r.name}
        </AppText>
        <AppText variant="caption" tone="secondary">
          {`${t("routines.exerciseCount", { count: r.exerciseCount })} · ${t("routines.setCount", { count: r.setCount })}`}
        </AppText>
        {r.weekdays !== 0 ? (
          <AppText
            variant="caption"
            tone="accent"
            accessibilityLabel={t("weekPlan.plannedDays", {
              days: weekdaysOf(r.weekdays)
                .map((i) => weekdayName(i, i18n.language, "long"))
                .join(", "),
            })}
          >
            {t("weekPlan.plannedDays", {
              days: weekdaysOf(r.weekdays)
                .map((i) => weekdayName(i, i18n.language, "short"))
                .join(" · "),
            })}
          </AppText>
        ) : null}
      </View>
      <IconButton
        icon="create-outline"
        accessibilityLabel={t("routines.editNamed", { name: r.name })}
        onPress={() =>
          router.push({ pathname: "/routine/edit", params: { id: r.id } })
        }
      />
      <Button
        label={t("routines.start")}
        icon="play"
        disabled={workoutActive}
        accessibilityLabel={t("routines.startNamed", { name: r.name })}
        onPress={() => void onStart(r.id)}
      />
    </Card>
  );

  const groups = groupByFolder(routines, i18n.language);
  const hasFolders = groups.some((g) => g.folder !== "");

  return (
    <View style={{ gap: spacing.md }}>
      {hasFolders
        ? groups.map((g) => {
            const key = g.folder === "" ? "" : folderKey(g.folder);
            const isCollapsed = collapsed.has(key);
            const title = g.folder || t("routineFolders.unfiled");
            return (
              <View key={key || "__unfiled"} style={{ gap: spacing.sm }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing.xs,
                  }}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: !isCollapsed }}
                    aria-expanded={!isCollapsed}
                    accessibilityLabel={t("routineFolders.toggle", {
                      name: title,
                      count: g.routines.length,
                    })}
                    onPress={() => toggle(key)}
                    style={{
                      flex: 1,
                      minHeight: 44,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: spacing.sm,
                    }}
                  >
                    <Icon
                      name={
                        g.folder
                          ? isCollapsed
                            ? "folder-outline"
                            : "folder-open-outline"
                          : "list-outline"
                      }
                      size={20}
                      color={colors.accentText}
                    />
                    <AppText
                      variant="bodyStrong"
                      numberOfLines={1}
                      style={{ flexShrink: 1 }}
                    >
                      {title}
                    </AppText>
                    <AppText variant="caption" tone="secondary">
                      {g.routines.length}
                    </AppText>
                    <Icon
                      name={isCollapsed ? "chevron-down" : "chevron-up"}
                      size={16}
                      color={colors.textSecondary}
                    />
                  </Pressable>
                  {g.folder ? (
                    <IconButton
                      icon="ellipsis-horizontal"
                      accessibilityLabel={t("routineFolders.manageNamed", {
                        name: g.folder,
                      })}
                      onPress={() =>
                        router.push({
                          pathname: "/routine/folder",
                          params: { name: g.folder },
                        })
                      }
                    />
                  ) : null}
                </View>
                {isCollapsed ? null : g.routines.map(renderRoutine)}
              </View>
            );
          })
        : routines.map(renderRoutine)}
      <Button
        label={t("routines.create")}
        icon="add"
        variant="ghost"
        onPress={() => router.push("/routine/edit")}
      />
      <MoreRoutineActions />
    </View>
  );
}

/** Start from a program template or import a routine someone shared. */
function MoreRoutineActions() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      <Button
        label={t("routineTemplates.open")}
        icon="albums-outline"
        variant="ghost"
        onPress={() => router.push("/routine/templates")}
      />
      <Button
        label={t("routineShare.importOpen")}
        icon="download-outline"
        variant="ghost"
        onPress={() => router.push("/routine/import")}
      />
    </View>
  );
}
