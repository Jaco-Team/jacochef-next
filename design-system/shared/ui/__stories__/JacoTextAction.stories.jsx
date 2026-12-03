import { Stack, Typography } from "@mui/material";
import JacoTextAction from "../JacoTextAction";

export default {
  title: "Chef Design System/Shared UI/JacoTextAction",
  component: JacoTextAction,
  parameters: { layout: "centered" },
};

export function Default() {
  return <JacoTextAction>Картофель фри</JacoTextAction>;
}

export function Disabled() {
  return <JacoTextAction disabled>Картофель фри</JacoTextAction>;
}

export function LongName() {
  return (
    <Stack
      spacing={2}
      sx={{ maxWidth: 240 }}
    >
      <JacoTextAction>Калифорния с лососем запечённый унаги</JacoTextAction>
      <Typography
        variant="body2"
        color="text.secondary"
      >
        Действие открывает карточку. Навигация с клавиатуры — Tab и Enter.
      </Typography>
    </Stack>
  );
}
