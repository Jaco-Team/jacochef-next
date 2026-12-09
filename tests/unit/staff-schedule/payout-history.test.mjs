import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  CARD_PAYOUT_COMMENT_OTHER,
  CARD_PAYOUT_COMMENT_PRESETS,
  buildDopBonusHistoryRequest,
  buildPayoutHistoryRequest,
  filterPayoutHistoryByMode,
  formatDopBonusHistoryChange,
  formatPayoutHistoryChange,
  formatPayoutHistoryDate,
  formatPayoutPaymentDate,
  hasDopBonusHistory,
  hasPayoutHistory,
  hasSummaryHistory,
  isPayoutHistoryRowCurrentMode,
  resolveCardPayoutComment,
} from "../../../components/staff_schedule/staffSchedulePayoutHistory.mjs";

test("payout history is shown only in cash, card and withheld overview, while summary and team bonus history include bonuses", () => {
  for (const mode of ["given", "given_cart", "withheld"]) {
    assert.equal(hasPayoutHistory(mode), true);
    assert.equal(hasSummaryHistory(mode), true);
  }
  assert.equal(hasPayoutHistory("my_bonus"), false);
  assert.equal(hasSummaryHistory("my_bonus"), true);
  for (const mode of ["price_p_h", "dir_lv", "dop_bonus_toggle", "dop_bonus_user", undefined]) {
    assert.equal(hasPayoutHistory(mode), false);
    assert.equal(hasSummaryHistory(mode), false);
  }
  for (const mode of ["dop_bonus_toggle", "dop_bonus_user"]) {
    assert.equal(hasDopBonusHistory(mode), true);
  }
  assert.equal(hasDopBonusHistory("given"), false);
});

test("history request carries employee and period identity, normalizing manual bonus month to YYYY-MM-16 and types [4]", () => {
  assert.deepEqual(
    buildPayoutHistoryRequest({ date: "2026-10-16", user_id: 1, app_id: 5, smena_id: 10, give_price: 500 }),
    { date: "2026-10-16", user_id: 1, app_id: 5, smena_id: 10 },
  );
  assert.deepEqual(
    buildPayoutHistoryRequest({ date: "2026-10", user_id: 1, app_id: 5, smena_id: 10 }, "my_bonus"),
    { date: "2026-10-16", user_id: 1, app_id: 5, smena_id: 10, types: [4] },
  );
  assert.deepEqual(
    buildDopBonusHistoryRequest({ point_id: 3, date: "2026-10", part: 0 }, "dop_bonus_toggle"),
    { point_id: 3, date: "2026-10", part: 0 },
  );
  assert.deepEqual(
    buildDopBonusHistoryRequest(
      { point_id: 3, date: "2026-10-01", data: "2026-10", part: 0, user_id: 7, app_id: 5, smena_id: 10 },
      "dop_bonus_user",
    ),
    { point_id: 3, date: "2026-10-01", part: 0, user_id: 7, app_id: 5, smena_id: 10 },
  );
});

test("history rows format changes, dates, payment dates, card presets and team bonus decisions", () => {
  assert.equal(formatPayoutHistoryChange({ price: 5000, old_price: 3000 }).replace(/\s/g, " "), "3 000 → 5 000");
  assert.equal(formatPayoutHistoryChange({ price: 700, old_price: null }), "700");
  assert.equal(formatPayoutHistoryDate("2026-10-22 18:30:00"), "22.10 18:30");
  assert.equal(formatPayoutPaymentDate("2026-10-22"), "22.10.2026");
  assert.equal(isPayoutHistoryRowCurrentMode({ type: 2 }, "given_cart"), true);
  assert.equal(isPayoutHistoryRowCurrentMode({ type: 4 }, "my_bonus"), true);
  assert.equal(isPayoutHistoryRowCurrentMode({ type: 1 }, "given_cart"), false);

  assert.deepEqual(CARD_PAYOUT_COMMENT_PRESETS, [
    "Аванс",
    "Заработная плата",
    "Отпуск",
    "Больничный лист",
    "Другое",
  ]);
  assert.equal(resolveCardPayoutComment("Аванс", "игнорируется"), "Аванс");
  assert.equal(resolveCardPayoutComment(CARD_PAYOUT_COMMENT_OTHER, "   "), "");
  assert.equal(resolveCardPayoutComment(CARD_PAYOUT_COMMENT_OTHER, " Свой текст "), "Свой текст");

  assert.equal(
    formatDopBonusHistoryChange({ scope: "point", status: 1, status_label: "Выдано" }),
    "Решение по кафе: Выдано",
  );
  assert.equal(
    formatDopBonusHistoryChange({ scope: "point", status: 2, status_label: "Отказано" }),
    "Решение по кафе: Отказано",
  );
  assert.equal(
    formatDopBonusHistoryChange({ scope: "user", status: 2, status_label: "Лишён", old_price: 1200, price: 0 }).replace(/\s/g, " "),
    "Лишён: 1 200 → 0",
  );
  assert.equal(
    formatDopBonusHistoryChange({ scope: "user", status: 1, status_label: "Выдано", old_price: null, price: 1200 }).replace(/\s/g, " "),
    "Выдано: 1 200",
  );
});

test("summary dialog loads payout/manual-bonus and team-bonus history through the page API", () => {
  const dialog = readFileSync(
    new URL("../../../components/staff_schedule/modals/StaffScheduleSummaryActionDialog.jsx", import.meta.url),
    "utf8",
  );
  assert.match(dialog, /hasSummaryHistory\(modal\?\.mode\) && Boolean\(loadPayoutHistory\)/);
  assert.match(dialog, /hasDopBonusHistory\(modal\?\.mode\) && Boolean\(loadDopBonusHistory\)/);
  const page = readFileSync(new URL("../../../components/staff_schedule/StaffSchedulePage.jsx", import.meta.url), "utf8");
  assert.match(page, /loadPayoutHistory=\{page\.loadPayoutHistory\}/);
  assert.match(page, /loadDopBonusHistory=\{page\.loadDopBonusHistory\}/);
});

test("edit dialog keeps only its own type, while month overview shows payout history only", () => {
  const rows = [{ type: 1 }, { type: 2 }, { type: 3 }, { type: 4 }, { type: 2 }];
  assert.deepEqual(filterPayoutHistoryByMode(rows, "given_cart"), [{ type: 2 }, { type: 2 }]);
  assert.deepEqual(filterPayoutHistoryByMode(rows, "withheld"), [{ type: 3 }]);
  assert.deepEqual(filterPayoutHistoryByMode(rows, "my_bonus"), [{ type: 4 }]);
  assert.deepEqual(filterPayoutHistoryByMode(null, "given"), []);

  const read = (path) => readFileSync(new URL(`../../../components/staff_schedule/${path}`, import.meta.url), "utf8");
  assert.match(read("modals/StaffScheduleSummaryActionDialog.jsx"), /filterPayoutHistoryByMode\(history\.rows, modal\?\.mode\)/);
  const month = read("modals/StaffScheduleMonthModal.jsx");
  assert.match(month, /enabled: Boolean\(finance\.historyRequest\)/);
  assert.match(month, /title="История выплат за период"/);
  assert.match(read("StaffSchedulePage.jsx"), /onEditFinance=\{page\.handleEditMonthFinance\}\n\s+loadPayoutHistory=\{page\.loadPayoutHistory\}/);
  assert.match(read("useStaffSchedulePage.js"), /items\.filter\(\(item\) => hasPayoutHistory\(item\.key\)\)/);
});
