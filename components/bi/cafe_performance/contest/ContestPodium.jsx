"use client";

import { useId } from "react";
import { ButtonBase } from "@mui/material";
import CalendarMonthOutlinedIcon from "@mui/icons-material/CalendarMonthOutlined";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import EmojiEventsOutlinedIcon from "@mui/icons-material/EmojiEventsOutlined";
import MilitaryTechOutlinedIcon from "@mui/icons-material/MilitaryTechOutlined";
import {
  ContestWarnings,
  contestPeriodLabel,
  contestUpdatedAt,
} from "./ContestMeta";
import ContestMedal from "./ContestMedal";
import { contestEmployeeName, COURIER_TIME_RATINGS, positiveId, sortContestRows } from "./model";
import { displayScore } from "./podiumScores";
import styles from "./ContestPodium.module.css";

const columns = {
  kitchen_load: "Мин/ч",
  quality: "Дни работы",
  manager_speed: "Нарушений в день",
  courier: "Доставки",
  ...Object.fromEntries(COURIER_TIME_RATINGS.map(({ id, label }) => [id, label])),
};

function Participant({ row, podium, score, onOpen, disabled }) {
  const infoId = useId();
  const rank = positiveId(row.rank) ? Number(row.rank) : null;
  const name = contestEmployeeName(row.employee_name);
  const props = {
    disabled,
    "aria-label": `Подробнее: ${name}, ${row.point_name}`,
    "aria-describedby": infoId,
    "aria-haspopup": "dialog",
    onClick: () => onOpen(row),
  };
  if (podium) {
    const Icon = rank === 1 ? EmojiEventsOutlinedIcon : MilitaryTechOutlinedIcon;
    return (
      <ButtonBase {...props} className={styles.winner} data-place={rank}>
        <ContestMedal place={rank} className={styles.medal} />
        <span className={styles.place}><Icon fontSize="inherit" />{rank} место</span>
        <strong>{name}</strong>
        <span id={infoId} className={styles.score}>
          <span className={styles.srOnly}>{rank} место. </span>
          <span className={styles.figure}>
            <span className={styles.value}>{score.value}</span>
            <small>{score.unit}</small>
          </span>
          <small>{score.caption}</small>
        </span>
      </ButtonBase>
    );
  }
  return (
    <ButtonBase {...props} className={styles.participant} data-unranked={!rank}>
      <span className={styles.rank}>{rank ?? "—"}</span>
      <strong>{name}</strong>
      <span id={infoId} className={styles.caption}>
        {rank ? <span className={styles.srOnly}>{rank} место. </span> : "Без места · "}
        {score.caption}
        <span className={styles.srOnly}>. {score.value} {score.unit}</span>
      </span>
      <span className={styles.result}>{score.value}</span>
      <ChevronRightRoundedIcon fontSize="inherit" />
    </ButtonBase>
  );
}

function summaryFor(nomination, items) {
  const has = (code) => items.some((item) => item.code === code);
  if (nomination === "courier" && has("remark_coverage_unconfirmed"))
    return has("error_coverage_unconfirmed")
      ? "Ошибки и замечания об ожидании требуют проверки"
      : "Замечания об ожидании требуют проверки";
  if (has("hours_unconfirmed")) return "Есть смены без подтверждённых часов";
  if (has("shorter_period")) return "Учтены не все даты";
  if (has("rules_provisional")) return "Правила расчёта ещё не утверждены";
  if (has("error_coverage_unconfirmed")) return "Учёт личных ошибок требует проверки";
  if (has("source_error")) return "Не все источники доступны";
  return items.find((item) => item.code && item.message?.length <= 85)?.message || "Данные расчёта";
}

export default function ContestPodium({
  nomination, timeRating, rows, status, reasons, warnings, employeeIssues, onOpen, includeRemarks,
  period, calculatedPeriod, calculatedAt, disabled, minHours, children,
}) {
  const rating = timeRating?.id ?? nomination;
  const winners = [];
  const rest = [];
  for (const row of sortContestRows(rows, "rank", "asc", rating)) {
    if (positiveId(row.rank) && Number(row.rank) <= 3) winners.push(row);
    else rest.push(row);
  }
  const classic = winners.length === 3 && winners.every((row, i) => Number(row.rank) === i + 1);
  const cards = classic ? [winners[1], winners[0], winners[2]] : winners;
  const renderParticipant = (row, podium) => (
    <Participant
      key={`${row.point_id}-${row.employee_id}`}
      row={row}
      podium={podium}
      score={displayScore(rating, row, {
        issues: employeeIssues.get(String(row.employee_id)),
        warnings,
        includeRemarks,
        minHours,
      })}
      onOpen={onOpen}
      disabled={disabled}
    />
  );
  const items = [...reasons];
  if (!items.length && status.value !== "complete") {
    if (calculatedPeriod) {
      items.push({
        code: "shorter_period",
        dates: [],
        message: `Выбрано: ${contestPeriodLabel(period)}. В рейтинг вошли данные за ${contestPeriodLabel(calculatedPeriod)}.`,
      });
    } else if (warnings.some((warning) => warning.code === "rules_provisional")) {
      items.push({ code: "rules_provisional", dates: [], message: "Итоговые правила конкурса ещё не утверждены." });
    } else {
      items.push({
        dates: [],
        message: rows.length
          ? "Проверьте допуск и состояние данных участников в таблице."
          : "Для выбранного кафе и периода пока нет подтверждённых данных рейтинга.",
      });
    }
  }

  return (
    <div className={styles.board}>
      {items.length > 0 ? (
        <ContestWarnings
          items={items}
          banner={{ ...status, summary: summaryFor(nomination, items) }}
        />
      ) : null}
      {children}
      {cards.length > 0 ? (
        <div role="group" aria-label="Пьедестал" className={styles.winners} data-size={cards.length}>
          {cards.map((row) => renderParticipant(row, true))}
        </div>
      ) : null}
      {rest.length > 0 ? (
        <div
          role="group"
          aria-label={cards.length ? "Остальные участники" : "Участники"}
          className={styles.list}
        >
          <div className={styles.listHeading}>
            <h3>{cards.length ? "Остальные участники" : "Участники"}</h3>
            <span>{columns[rating]}</span>
          </div>
          {rest.map((row) => renderParticipant(row, false))}
        </div>
      ) : null}
      <footer className={styles.footer}>
        {calculatedPeriod ? (
          <span><CalendarMonthOutlinedIcon fontSize="inherit" />Учтено: {contestPeriodLabel(calculatedPeriod)}</span>
        ) : null}
        {!items.length ? <span>{status.label}</span> : null}
        {calculatedAt ? <span>Рассчитано: {contestUpdatedAt(calculatedAt, period)}</span> : null}
      </footer>
    </div>
  );
}
