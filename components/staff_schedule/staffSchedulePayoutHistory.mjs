export const PAYOUT_HISTORY_MODES = ["given", "given_cart", "withheld"];
export const BONUS_HISTORY_MODE = "my_bonus";
export const SUMMARY_HISTORY_MODES = [...PAYOUT_HISTORY_MODES, BONUS_HISTORY_MODE];
export const DOP_BONUS_HISTORY_MODES = ["dop_bonus_toggle", "dop_bonus_user"];

export const CARD_PAYOUT_COMMENT_OTHER = "Другое";
export const CARD_PAYOUT_COMMENT_PRESETS = [
  "Аванс",
  "Заработная плата",
  "Отпуск",
  "Больничный лист",
  CARD_PAYOUT_COMMENT_OTHER,
];
export const CARD_PAYOUT_COMMENT_OPTIONS = CARD_PAYOUT_COMMENT_PRESETS.map((name) => ({
  id: name,
  name,
}));

const MODE_TYPES = { given: 1, given_cart: 2, withheld: 3, my_bonus: 4 };

export function hasPayoutHistory(mode) {
  return PAYOUT_HISTORY_MODES.includes(mode);
}

export function hasSummaryHistory(mode) {
  return SUMMARY_HISTORY_MODES.includes(mode);
}

export function hasDopBonusHistory(mode) {
  return DOP_BONUS_HISTORY_MODES.includes(mode);
}

export function resolveCardPayoutComment(preset, customComment = "") {
  const normalizedPreset = String(preset ?? "").trim();
  if (!normalizedPreset) {
    return "";
  }
  if (normalizedPreset === CARD_PAYOUT_COMMENT_OTHER) {
    return String(customComment ?? "").trim().slice(0, 255);
  }
  return normalizedPreset.slice(0, 255);
}

export function buildPayoutHistoryRequest(request = {}, mode) {
  const isBonusRequest =
    mode === BONUS_HISTORY_MODE ||
    (Array.isArray(request?.types) &&
      request.types.length === 1 &&
      Number(request.types[0]) === MODE_TYPES[BONUS_HISTORY_MODE]);
  const rawDate = request?.date ?? "";
  const date =
    isBonusRequest && /^\d{4}-\d{2}$/.test(String(rawDate)) ? `${rawDate}-16` : rawDate;

  if (isBonusRequest) {
    return {
      date,
      user_id: request.user_id,
      app_id: request.app_id,
      smena_id: request.smena_id,
      types: [MODE_TYPES[BONUS_HISTORY_MODE]],
    };
  }

  return {
    date: request.date,
    user_id: request.user_id,
    app_id: request.app_id,
    smena_id: request.smena_id,
    ...(Array.isArray(request?.types) ? { types: request.types } : {}),
  };
}

export function buildDopBonusHistoryRequest(request = {}, mode) {
  const base = {
    point_id: request.point_id,
    date: request.date ?? request.data,
    ...(request.part !== undefined ? { part: request.part } : {}),
  };

  if (mode === "dop_bonus_user" || (mode === undefined && Number(request.user_id) > 0)) {
    return {
      ...base,
      user_id: request.user_id,
      app_id: request.app_id,
      smena_id: request.smena_id,
    };
  }

  return base;
}

export function isPayoutHistoryRowCurrentMode(row, mode) {
  return Number(row?.type) === MODE_TYPES[mode];
}

function formatAmount(value) {
  return Number(value ?? 0).toLocaleString("ru-RU");
}

export function formatPayoutHistoryChange(row) {
  return row?.old_price === null || row?.old_price === undefined
    ? formatAmount(row?.price)
    : `${formatAmount(row.old_price)} → ${formatAmount(row.price)}`;
}

export function formatDopBonusHistoryChange(row) {
  if (row?.scope === "point") {
    const label = row?.status_label || (Number(row?.status) === 1 ? "Выдано" : "Отказано");
    return `Решение по кафе: ${label}`;
  }

  const label = row?.status_label || (Number(row?.status) === 1 ? "Выдано" : "Лишён");
  const hasPrice = row?.price !== null && row?.price !== undefined;
  const hasOldPrice = row?.old_price !== null && row?.old_price !== undefined;

  if (hasOldPrice && hasPrice && Number(row.old_price) !== Number(row.price)) {
    return `${label}: ${formatAmount(row.old_price)} → ${formatAmount(row.price)}`;
  }

  if (hasPrice) {
    return `${label}: ${formatAmount(row.price)}`;
  }

  return label;
}

export function formatPayoutHistoryDate(value) {
  const match = String(value ?? "").match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  return match ? `${match[3]}.${match[2]} ${match[4]}:${match[5]}` : String(value ?? "");
}

export function formatPayoutPaymentDate(value) {
  const match = String(value ?? "").trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : String(value ?? "").trim();
}

export function filterPayoutHistoryByMode(rows, mode) {
  return (Array.isArray(rows) ? rows : []).filter((row) => isPayoutHistoryRowCurrentMode(row, mode));
}
