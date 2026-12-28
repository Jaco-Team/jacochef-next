"use client";

import { useState } from "react";
import { ButtonBase, Stack, Typography } from "@mui/material";
import CalendarMonthOutlinedIcon from "@mui/icons-material/CalendarMonthOutlined";
import LocalShippingOutlinedIcon from "@mui/icons-material/LocalShippingOutlined";
import MenuBookOutlinedIcon from "@mui/icons-material/MenuBookOutlined";
import RestaurantOutlinedIcon from "@mui/icons-material/RestaurantOutlined";
import TimerOutlinedIcon from "@mui/icons-material/TimerOutlined";
import VerifiedUserOutlinedIcon from "@mui/icons-material/VerifiedUserOutlined";
import { JacoButton, JacoModal } from "@/design-system/shared/ui";
import { uiRadii } from "@/design-system/shared/tokens";
import { contestPeriodLabel, contestSamePeriod, contestUpdatedAt } from "./ContestMeta";
import ContestRequirements from "./ContestRequirements";
import styles from "./ContestPodium.module.css";

const categories = {
  kitchen_load: { icon: RestaurantOutlinedIcon, short: "Кухня" },
  quality: { icon: VerifiedUserOutlinedIcon, short: "Качество" },
  manager_speed: { icon: TimerOutlinedIcon, short: "Скорость" },
  courier: { icon: LocalShippingOutlinedIcon, short: "Доставка" },
};

export function ContestNavigation({ nominations, value, onChange }) {
  return (
    <nav className={styles.nav} aria-label="Номинация">
      {nominations.map(({ id, name }) => {
        const { icon: Icon, short } = categories[id] || {};
        return (
          <ButtonBase
            key={id}
            className={styles.category}
            aria-label={name}
            aria-pressed={id === value}
            onClick={() => {
              if (value !== id) onChange(id);
            }}
          >
            {Icon ? <Icon fontSize="inherit" /> : null}
            <span className={styles.fullName}>{name}</span>
            <span className={styles.shortName}>{short || name}</span>
          </ButtonBase>
        );
      })}
    </nav>
  );
}

const compactButton = {
  minHeight: 36,
  px: 1.25,
  borderRadius: uiRadii.sm,
  fontSize: 13,
  fontWeight: 600,
  "@media (pointer: coarse)": { minHeight: 44 },
};

export function ContestSwitcher({ label, options, value, onChange }) {
  return (
    <div role="group" aria-label={label} className={styles.switcher}>
      {options.map((option) => (
        <JacoButton
          key={option.label}
          aria-label={option.label}
          variant="text"
          tone="secondary"
          compact
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          sx={{
            ...compactButton,
            minHeight: 32,
            "&[aria-pressed=false]": { bgcolor: "transparent" },
            "&[aria-pressed=true]": { color: "primary.main", boxShadow: "0 1px 5px #0001" },
          }}
        >
          {option.label}
        </JacoButton>
      ))}
    </div>
  );
}

export default function ContestToolbar({
  podium, onViewChange, nomination, qualityRemarksIncluded, participation, period, point, calculatedAt,
}) {
  const [dialog, setDialog] = useState(null);
  const close = () => setDialog(null);
  const rules = dialog === "rules";

  return (
    <div className={styles.tools}>
      {podium && period ? (
        <JacoButton
          tone="secondary"
          compact
          sx={compactButton}
          aria-haspopup="dialog"
          aria-label={`Период: ${contestPeriodLabel(period)}`}
          startIcon={<CalendarMonthOutlinedIcon />}
          onClick={() => setDialog("dates")}
        >
          {contestPeriodLabel(period)}
        </JacoButton>
      ) : null}
      <JacoButton
        tone="secondary"
        compact
        sx={compactButton}
        aria-haspopup="dialog"
        aria-label="Условия"
        startIcon={<MenuBookOutlinedIcon />}
        onClick={() => setDialog("rules")}
      >
        Условия
      </JacoButton>
      <ContestSwitcher
        label="Вид рейтинга"
        options={[
          { value: true, label: "Пьедестал" },
          { value: false, label: "Таблица" },
        ]}
        value={podium}
        onChange={onViewChange}
      />
      {dialog ? (
        <JacoModal
          open
          maxWidth="sm"
          title={rules ? "Условия" : "Период расчёта"}
          mobileCloseLabel="Закрыть"
          onClose={close}
        >
          {rules ? (
            <ContestRequirements
              nomination={nomination}
              qualityRemarksIncluded={qualityRemarksIncluded}
              participation={participation}
              archived={period?.version_id != null}
            />
          ) : (
            <Stack spacing={1.5}>
              {point?.point_name ? <Typography fontWeight={600}>{point.point_name}</Typography> : null}
              <Typography>Выбранный период: {contestPeriodLabel(period)}</Typography>
              {point?.calculated_period?.date_start && point.calculated_period.date_end &&
                !contestSamePeriod(period, point.calculated_period) ? (
                <Typography>Рассчитанный период: {contestPeriodLabel(point.calculated_period)}</Typography>
              ) : null}
              {point?.available_period?.date_start && point.available_period.date_end &&
                !contestSamePeriod(period, point.available_period) &&
                !contestSamePeriod(point.calculated_period, point.available_period) ? (
                <Typography>Доступные даты: {contestPeriodLabel(point.available_period)}</Typography>
              ) : null}
              {calculatedAt ? (
                <Typography variant="body2" color="text.secondary">
                  Рассчитано: {contestUpdatedAt(calculatedAt, period)}
                </Typography>
              ) : null}
            </Stack>
          )}
        </JacoModal>
      ) : null}
    </div>
  );
}
