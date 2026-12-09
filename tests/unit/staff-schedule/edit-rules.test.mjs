import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { STAFF_SCHEDULE_EDIT_RULE_SECTIONS } from "../../../components/staff_schedule/staffScheduleEditRules.mjs";

const read = (path) =>
  readFileSync(new URL(`../../../components/staff_schedule/${path}`, import.meta.url), "utf8");

test("edit rules reference covers all six schedule editing windows with renamed payout labels", () => {
  assert.deepEqual(
    STAFF_SCHEDULE_EDIT_RULE_SECTIONS.map((section) => section.id),
    [
      "archive",
      "day_card",
      "month_and_fast_actions",
      "payouts_and_rates",
      "bonuses",
      "appeals_and_hr",
    ],
  );
  const fullText = STAFF_SCHEDULE_EDIT_RULE_SECTIONS.map(
    (item) => `${item.title} ${item.description}`,
  ).join(" ");

  for (const phrase of [
    "Выдано в кассе",
    "Выдано на карту",
    "Удержано по исп. листу",
    "Закрытая половина месяца недоступна для редактирования всем ролям",
    "3 прошлых лет",
    "3 ближайших полупериода",
  ]) {
    assert.match(fullText, new RegExp(phrase));
  }
});

test("desktop and mobile schedule toolbars expose the edit rules modal using the shared toolbar control shell", () => {
  const modal = read("modals/StaffScheduleEditRulesModal.jsx");
  assert.match(modal, /<StaffScheduleResponsiveModal/);
  assert.match(modal, /title="Сроки редактирования"/);
  assert.doesNotMatch(modal, /from ["']@?\/?.*ui\/My/);

  for (const file of [
    "sections/StaffScheduleTableSection.jsx",
    "sections/StaffScheduleMobileScheduleControls.jsx",
  ]) {
    const source = read(file);
    assert.match(source, /StaffScheduleEditRulesModal/);
    assert.match(source, /aria-label="Сроки редактирования"/);
    assert.match(source, /minHeight: uiControl\.height/);
    assert.match(source, /borderRadius: uiRadii\.md/);
    assert.match(source, /fontSize: 14, lineHeight: 1\.25, fontWeight: 500, color: "#666666"/);
  }
});
