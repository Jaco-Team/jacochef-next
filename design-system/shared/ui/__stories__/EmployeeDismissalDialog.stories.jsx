import { useState } from "react";
import { Box, Stack, Typography } from "@mui/material";
import { JacoButton } from "@/design-system/shared/ui";
import EmployeeDismissalDialog from "@/components/employees/EmployeeDismissalDialog";

export default {
  title: "Chef Design System/Modules/Employees/Dismissal",
  parameters: {
    layout: "fullscreen",
    docs: {
      description: {
        component:
          "Диалог увольнения в модуле «Сотрудники». Показывает подтверждение действия с учётом данных конкретного сотрудника, обработку отказа в доступе и мобильное представление.",
      },
    },
  },
};

function Demo({ fail = false }) {
  const [open, setOpen] = useState(true);
  const [result, setResult] = useState("");
  return (
    <Box p={3}>
      <Stack spacing={2}>
        <JacoButton
          tone="danger"
          onClick={() => setOpen(true)}
        >
          Уволить сотрудника
        </JacoButton>
        {result ? <Typography>{result}</Typography> : null}
      </Stack>
      <EmployeeDismissalDialog
        open={open}
        personName="Иванов Иван Иванович"
        onClose={() => setOpen(false)}
        onSubmit={async (payload) => {
          if (fail) throw new Error("Нет доступа к изменению сотрудника");
          setResult(`Увольнение с ${payload.date_start_day} сохранено`);
        }}
      />
    </Box>
  );
}

export const Default = { render: () => <Demo /> };
export const PermissionFailure = { render: () => <Demo fail /> };
export const Mobile = {
  render: () => <Demo />,
  globals: { viewport: { value: "mobile1", isRotated: false } },
};
