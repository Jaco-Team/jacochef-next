"use client";

import { Stack, Typography } from "@mui/material";
import { uiTypography } from "@/design-system/shared/tokens";
import { CP_SPACE } from "../layout";
import { CONTEST_NOMINATIONS } from "./model";

const requirements = {
  kitchen_load: {
    admission:
      "Участвуют сотрудники с подтверждённым временем работы поваром. В нагрузку входят первый и второй этапы приготовления, третий этап пиццы и наставничество.",
    ranking:
      "Делим минуты нагрузки за весь период на отработанные поваром часы. Чем больше минут на час, тем выше место. Наставнику добавляем 50% нагрузки каждого стажёра за время совместной работы.",
  },
  quality: {
    admission:
      "Участвуют все, кто работал в кафе. Для допуска нужно подтвердить отсутствие личных ошибок. Из замечаний учитываем только утверждённые для конкурса виды.",
    ranking: "Среди прошедших отбор выше тот, кто отработал больше дней.",
  },
  manager_speed: {
    admission:
      "Участвуют менеджеры, ответственные за кафе хотя бы один день. Порог для обычного заказа — больше 40 минут от оформления до выдачи кухней, без доставки клиенту.",
    ranking:
      "Чем меньше нарушений на день ответственности, тем выше место. Предзаказ замеряем с выхода на стол или начала готовки первой позиции, что раньше. Нарушение — только при замере свыше 40 минут и выдаче позже назначенного времени. Среднее время отдачи справочное, включает и предзаказы, выданные вовремя.",
  },
  courier: {
    admission:
      "Курьеру нужны подтверждённая смена и хотя бы одна выполненная доставка. Для допуска требуется подтвердить отсутствие личных ошибок и замечаний о долгом ожидании.",
    ranking:
      "Выше тот, кто выполнил больше доставок за период. Опоздание само по себе не подтверждает замечание. «Долгое ожидание» как личную ошибку считаем один раз, отдельно от замечаний. При неполных данных места предварительные.",
  },
};

export default function ContestRequirements({ nomination, qualityRemarksIncluded }) {
  const name = CONTEST_NOMINATIONS.find((item) => item.id === nomination)?.name;
  if (!name || !requirements[nomination]) return null;
  const { admission, ranking } = requirements[nomination];
  return (
    <Stack
      component="section"
      aria-label={`Условия номинации «${name}»`}
      spacing={CP_SPACE.group}
    >
      <Stack spacing={CP_SPACE.micro} sx={{ flex: 1 }}>
        <Typography sx={{ ...uiTypography.label, fontWeight: 600 }}>Условия по ТЗ · «{name}»</Typography>
        <Typography variant="body2">{admission}</Typography>
      </Stack>
      <Stack spacing={CP_SPACE.micro} sx={{ flex: 1 }}>
        <Typography sx={{ ...uiTypography.label, fontWeight: 600 }}>Как определяем место в каждом кафе</Typography>
        <Typography variant="body2">
          {nomination === "quality" && typeof qualityRemarksIncluded === "boolean"
            ? qualityRemarksIncluded
              ? "В этом расчёте также нужно подтвердить отсутствие замечаний. "
              : "В этом расчёте замечания не учитываем. "
            : null}
          {ranking} При равном результате место общее.
        </Typography>
      </Stack>
    </Stack>
  );
}
