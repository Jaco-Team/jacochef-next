import { Stack } from "@mui/material";
import JacoExcelButton from "../JacoExcelButton";

export default {
  title: "Chef Design System/Shared UI/JacoExcelButton",
  component: JacoExcelButton,
  parameters: { layout: "centered" },
};

export function Appearances() {
  return (
    <Stack
      direction="row"
      spacing={2}
      sx={{ p: 4 }}
    >
      <JacoExcelButton
        appearance="filled"
        label="Экспорт всех данных в Excel"
      />
      <JacoExcelButton
        appearance="outlined"
        label="Экспорт источника в Excel"
      />
    </Stack>
  );
}

export function Disabled() {
  return (
    <Stack
      direction="row"
      spacing={2}
      sx={{ p: 4 }}
    >
      <JacoExcelButton
        appearance="filled"
        disabled
      />
      <JacoExcelButton
        appearance="outlined"
        disabled
      />
    </Stack>
  );
}

export function Loading() {
  return (
    <JacoExcelButton
      appearance="filled"
      loading
    />
  );
}
