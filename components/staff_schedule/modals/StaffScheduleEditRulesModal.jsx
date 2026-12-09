import { Box, Grid, Stack, Typography } from "@mui/material";
import { JacoButton, JacoSurface, uiColors, uiRadii } from "@/design-system/shared/ui";
import { STAFF_SCHEDULE_EDIT_RULE_SECTIONS } from "../staffScheduleEditRules.mjs";
import StaffScheduleResponsiveModal from "./StaffScheduleResponsiveModal";

export { STAFF_SCHEDULE_EDIT_RULE_SECTIONS };

export default function StaffScheduleEditRulesModal({ open, onClose }) {
  return (
    <StaffScheduleResponsiveModal
      open={open}
      onClose={onClose}
      title="Сроки редактирования"
      maxWidth="sm"
      paperSx={{ maxWidth: 620 }}
      actions={
        <Box sx={{ display: "flex", justifyContent: "flex-end", width: "100%" }}>
          <JacoButton
            compact
            onClick={onClose}
          >
            Понятно
          </JacoButton>
        </Box>
      }
    >
      <Grid
        container
        spacing={1.5}
        data-testid="staff-schedule-edit-rules-list"
      >
        {STAFF_SCHEDULE_EDIT_RULE_SECTIONS.map((section) => (
          <Grid
            key={section.id}
            size={12}
            sx={{ height: "max-content" }}
          >
            <JacoSurface
              sx={{
                p: 1.75,
                borderRadius: uiRadii.md,
                border: `1px solid ${uiColors.border}`,
                boxShadow: "none",
              }}
            >
              <Stack spacing={0.5}>
                <Typography sx={{ fontSize: 14, fontWeight: 700, lineHeight: 1.35, color: "#111827" }}>
                  {section.title}
                </Typography>
                <Typography sx={{ fontSize: 13, lineHeight: 1.45, color: "#4B5563" }}>
                  {section.description}
                </Typography>
              </Stack>
            </JacoSurface>
          </Grid>
        ))}
      </Grid>
    </StaffScheduleResponsiveModal>
  );
}
