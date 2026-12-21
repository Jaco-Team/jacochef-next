import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(
  new URL("../../../components/staff_schedule/modals/StaffScheduleMonthModal.jsx", import.meta.url),
  "utf8",
);

test("employee card is one window with Часы, Расчёт and Персонал tabs, opening on Часы", () => {
  assert.match(source, /const \[activeTab, setActiveTab\] = useState\("hours"\);/);
  assert.match(source, /\{ id: "hours", label: "Часы" \}/);
  assert.match(source, /\{ id: "finance", label: "Расчёт" \}/);
  assert.match(source, /canManageEmployee \? \[\{ id: "personnel", label: "Персонал" \}\] : \[\]/);
  assert.equal((source.match(/<StaffScheduleResponsiveModal\b/g) || []).length, 1);
  assert.match(source, /open=\{modal\.open\}/);
  assert.match(source, /actions=\{resolvedTab === "hours" \? hoursActions : null\}/);
  assert.doesNotMatch(source, /Обзор и расчёт/);
});

test("card edits stay inside tabs: custom hours, finance editing and personnel", () => {
  assert.match(source, /isCustomTimeOpen \? \(\s+<CustomTimePanel/);
  assert.match(source, /<StaffScheduleSummaryActionDialog\s+inline/);
  assert.match(source, /<StaffScheduleEmployeePanel/);
  assert.match(source, /onClick=\{\(\) => handleTabChange\("hours"\)\}/);
});

test("closing the card asks before dropping unsaved hours, switching tabs keeps them", () => {
  assert.match(source, /if \(!hasMonthChanges && !hasAssignmentChanges\) \{\s+closeCard\(\);/);
  assert.match(source, /withConfirm\(closeCard, \{/);
  const tabChange = source.slice(
    source.indexOf("const handleTabChange"),
    source.indexOf("const handleEditorDayClick"),
  );
  assert.doesNotMatch(tabChange, /withConfirm|setEditorDraft/);
});

test("hour range choice is an explicit radio with a selected state and hint", () => {
  assert.match(source, /role="radiogroup"/);
  assert.match(source, /role="radio"\s+aria-checked=\{selected\}/);
  assert.match(source, /visibility: selected \? "visible" : "hidden"/);
  assert.match(source, /flexDirection: "column"/);
  assert.match(source, /Свой промежуток/);
  assert.match(source, /Нажмите на день в календаре, чтобы поставить эти часы\./);
});
