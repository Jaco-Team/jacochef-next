import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";
import { ButtonBase, Stack, Typography } from "@mui/material";
import StaffScheduleEditRulesModal from "../modals/StaffScheduleEditRulesModal";
import StaffScheduleColorLegendModal from "./StaffScheduleColorLegendModal";
import {
  JacoButton,
  JacoFieldSwitch,
  JacoIconButton,
  uiColors,
  uiControl,
  uiRadii,
  uiStateColors,
} from "@/design-system/shared/ui";
import { useState } from "react";

export default function StaffScheduleMobileScheduleControls({
  canCreateSmena,
  isCalendarHidden,
  onCalendarVisibilityChange,
  useColors,
  onColorModeChange,
  onOpenCreateSmena,
}) {
  const [isColorLegendOpen, setIsColorLegendOpen] = useState(false);
  const [isEditRulesOpen, setIsEditRulesOpen] = useState(false);

  return (
    <>
      <Stack
        spacing={1.25}
        sx={{ pb: 1.5 }}
      >
        {canCreateSmena ? (
          <JacoButton
            tone="secondary"
            onClick={onOpenCreateSmena}
            sx={{
              borderRadius: uiRadii.md,
              color: uiColors.textMuted,
              "&.MuiButton-root": {
                fontSize: 16,
                lineHeight: 1.25,
                fontWeight: 500,
              },
            }}
          >
            Новая смена
          </JacoButton>
        ) : null}

        <JacoFieldSwitch
          label="Календарь"
          checked={!isCalendarHidden}
          onChange={onCalendarVisibilityChange}
        />

        <JacoFieldSwitch
          label="Цветовые обозначения"
          checked={useColors}
          onChange={onColorModeChange}
          labelAction={
            <JacoIconButton
              aria-label="Показать цветовые обозначения"
              onClick={() => setIsColorLegendOpen(true)}
              sx={{
                width: 24,
                height: 24,
                borderRadius: uiRadii.full,
                border: "none",
                backgroundColor: "transparent",
                color: "#666666",
                "&:hover": { backgroundColor: "#F2F2F2" },
              }}
            >
              <HelpOutlineRoundedIcon sx={{ fontSize: 18 }} />
            </JacoIconButton>
          }
        />

        <ButtonBase
          onClick={() => setIsEditRulesOpen(true)}
          aria-label="Сроки редактирования"
          sx={{
            boxSizing: "border-box",
            width: "100%",
            minHeight: uiControl.height,
            borderRadius: uiRadii.md,
            border: `1px solid ${uiColors.border}`,
            backgroundColor: uiColors.surface,
            px: 2,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1.5,
            textAlign: "left",
            transition: "background-color 0.15s ease",
            "&:hover": { backgroundColor: uiStateColors.hover },
            "&.Mui-focusVisible": {
              outline: `2px solid ${uiColors.primary}`,
              outlineOffset: 1,
            },
          }}
        >
          <Typography
            component="span"
            sx={{ fontSize: 14, lineHeight: 1.25, fontWeight: 500, color: "#666666" }}
          >
            Сроки редактирования
          </Typography>
          <HelpOutlineRoundedIcon sx={{ fontSize: 18, color: "#666666", flexShrink: 0 }} />
        </ButtonBase>
      </Stack>

      <StaffScheduleColorLegendModal
        open={isColorLegendOpen}
        onClose={() => setIsColorLegendOpen(false)}
      />
      <StaffScheduleEditRulesModal
        open={isEditRulesOpen}
        onClose={() => setIsEditRulesOpen(false)}
      />
    </>
  );
}
