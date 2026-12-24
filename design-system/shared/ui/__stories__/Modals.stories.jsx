import { useState } from "react";
import { Box, Stack, Typography } from "@mui/material";

import {
  JacoButton,
  JacoModal,
  JacoResponsiveModalShell,
  useJacoConfirm,
} from "@/design-system/shared/ui";

const meta = {
  title: "Chef Design System/Shared UI/Modals",
  parameters: {
    docs: {
      description: {
        component: `Импорт — \`@/design-system/shared/ui\`.

- **\`useJacoConfirm\`** — подтверждение действия. Без \`delay\` кнопка ОК выполняет действие сразу. Положительный \`delay\` (секунды) оставляет окно открытым после ОК: пользователь видит обратный отсчёт и может отменить действие. \`withConfirm\` принимает объект опций или прежние аргументы \`(callback, message, delay)\`. Задавайте текст и \`confirmTone\` по смыслу действия.
- **\`JacoModal\`** — диалог с заголовком, содержимым и действиями. Используйте для формы или подтверждения, когда достаточно общего расположения кнопок.
- **\`JacoResponsiveModalShell\`** — оболочка со связным поведением на десктопе и мобильном экране. Например, детали заказа в модуле «Заказы» и диалоги модуля «График работы (наиновейший)». Используйте управляемое открытие и закрытие; проверяйте действие закрытия и прокрутку содержимого на мобильном экране.`,
      },
    },
  },
};

export default meta;

function ActionConfirmation({ destructive = false }) {
  const { confirm, ConfirmDialog } = useJacoConfirm();
  return (
    <>
      <JacoButton
        onClick={() =>
          confirm({
            message: destructive ? "Закрыть без сохранения?" : "Сохранить изменения?",
            confirmLabel: destructive ? "Закрыть" : "Сохранить",
            confirmTone: destructive ? "danger" : "success",
            cancelLabel: "Отмена",
            cancelTone: "danger",
          })
        }
      >
        Открыть подтверждение
      </JacoButton>
      <ConfirmDialog />
    </>
  );
}
export const SaveConfirmation = () => <ActionConfirmation />;
export const DiscardConfirmation = () => <ActionConfirmation destructive />;

export function DelayedConfirmation() {
  const [result, setResult] = useState("Запись на месте");
  const { withConfirm, ConfirmDialog } = useJacoConfirm();
  return (
    <Stack
      spacing={2}
      alignItems="flex-start"
    >
      <JacoButton
        tone="danger"
        onClick={withConfirm(() => setResult("Запись удалена"), {
          message: "Удалить запись?",
          cancelLabel: "Отмена",
          confirmTone: "danger",
          delay: 3,
        })}
      >
        Удалить с задержкой
      </JacoButton>
      <Typography>{result}</Typography>
      <ConfirmDialog />
    </Stack>
  );
}

export function MobileHeaderClose() {
  const [open, setOpen] = useState(true);
  return (
    <>
      <JacoButton onClick={() => setOpen(true)}>Открыть модальное окно</JacoButton>
      <JacoModal
        open={open}
        onClose={() => setOpen(false)}
        title="Детализация: Иванов Иван"
        mobileCloseLabel="Закрыть детализацию"
      >
        <Stack spacing={1.5}>
          {Array.from({ length: 20 }, (_, index) => (
            <Typography key={index}>
              Единый shell для desktop dialog и mobile bottom sheet в Chef-потоках.
            </Typography>
          ))}
        </Stack>
      </JacoModal>
    </>
  );
}
MobileHeaderClose.parameters = { viewport: { defaultViewport: "mobile1" } };

export function ResponsiveModal() {
  const [open, setOpen] = useState(true);

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default", p: 4 }}>
      <JacoButton onClick={() => setOpen(true)}>Открыть модальное окно</JacoButton>
      <JacoResponsiveModalShell
        open={open}
        onClose={() => setOpen(false)}
        title="Редактирование"
        actions={
          <Stack
            direction="row"
            sx={{
              gap: 1,
              justifyContent: "flex-end",
            }}
          >
            <JacoButton
              tone="secondary"
              onClick={() => setOpen(false)}
            >
              Отмена
            </JacoButton>
            <JacoButton onClick={() => setOpen(false)}>Сохранить</JacoButton>
          </Stack>
        }
      >
        <Stack spacing={1.5}>
          <Typography sx={{ fontWeight: 700 }}>Иванов Иван</Typography>
          <Typography sx={{ color: "text.secondary" }}>
            Единый shell для desktop dialog и mobile bottom sheet в Chef-потоках.
          </Typography>
        </Stack>
      </JacoResponsiveModalShell>
    </Box>
  );
}
