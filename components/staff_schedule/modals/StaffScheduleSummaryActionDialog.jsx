import { useEffect, useMemo, useState } from "react";
import dayjs from "dayjs";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import { alpha, Box, IconButton, Stack, Typography } from "@mui/material";
import {
  JacoAlert,
  JacoButton,
  JacoDatePicker,
  JacoSelect,
  JacoSelectableList,
  JacoSelectableListItem,
  JacoTextInput,
  uiColors,
  useJacoConfirm,
} from "@/design-system/shared/ui";
import StaffScheduleResponsiveModal from "./StaffScheduleResponsiveModal";
import { staffScheduleModalTypography } from "./staffScheduleModalTypography";
import {
  BONUS_HISTORY_MODE,
  CARD_PAYOUT_COMMENT_OPTIONS,
  CARD_PAYOUT_COMMENT_OTHER,
  buildDopBonusHistoryRequest,
  buildPayoutHistoryRequest,
  filterPayoutHistoryByMode,
  formatDopBonusHistoryChange,
  hasDopBonusHistory,
  hasSummaryHistory,
  resolveCardPayoutComment,
} from "../staffSchedulePayoutHistory.mjs";
import StaffSchedulePayoutHistoryList, { usePayoutHistory } from "./StaffSchedulePayoutHistoryList";

function buildInitialValue(modal) {
  return modal?.data?.value ?? "";
}

function buildInitialPaymentDate(modal) {
  return modal?.data?.paymentDate || dayjs().format("YYYY-MM-DD");
}

function normalizePickerDate(nextValue) {
  if (!nextValue) {
    return "";
  }
  if (dayjs.isDayjs(nextValue)) {
    return nextValue.isValid() ? nextValue.format("YYYY-MM-DD") : "";
  }
  if (typeof nextValue === "string") {
    const parsed = dayjs(nextValue);
    return parsed.isValid() ? parsed.format("YYYY-MM-DD") : "";
  }
  return "";
}

function isValidPaymentDate(value) {
  const text = String(value ?? "");
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && dayjs(text).isValid() && dayjs(text).format("YYYY-MM-DD") === text;
}

export default function StaffScheduleSummaryActionDialog({
  modal,
  onClose,
  onSave,
  loadPayoutHistory,
  loadDopBonusHistory,
  inline = false,
}) {
  const [value, setValue] = useState(() => buildInitialValue(modal));
  const [paymentDate, setPaymentDate] = useState(() => buildInitialPaymentDate(modal));
  const [commentPreset, setCommentPreset] = useState(() => modal?.data?.commentPreset || "");
  const [customComment, setCustomComment] = useState(() => modal?.data?.customComment || "");
  const [freeComment, setFreeComment] = useState(() => modal?.data?.comment || "");
  const [saveError, setSaveError] = useState("");
  const { confirm, ConfirmDialog } = useJacoConfirm();

  const withHistory = modal.open && hasSummaryHistory(modal?.mode) && Boolean(loadPayoutHistory);
  const summaryHistoryRequest = useMemo(
    () => (withHistory && modal.request ? buildPayoutHistoryRequest(modal.request, modal?.mode) : null),
    [modal?.mode, modal.request, withHistory],
  );
  const history = usePayoutHistory({
    enabled: Boolean(summaryHistoryRequest),
    request: summaryHistoryRequest,
    load: loadPayoutHistory,
    reloadKey: summaryHistoryRequest ? JSON.stringify(summaryHistoryRequest) : "",
  });
  const ownHistory = useMemo(
    () => (history.status === "ready" ? { ...history, rows: filterPayoutHistoryByMode(history.rows, modal?.mode) } : history),
    [history, modal?.mode],
  );

  const withDopBonusHistory =
    modal.open && hasDopBonusHistory(modal?.mode) && Boolean(loadDopBonusHistory);
  const dopBonusHistoryRequest = useMemo(
    () =>
      withDopBonusHistory && modal.request
        ? buildDopBonusHistoryRequest(modal.request, modal?.mode)
        : null,
    [modal?.mode, modal.request, withDopBonusHistory],
  );
  const dopBonusHistory = usePayoutHistory({
    enabled: Boolean(dopBonusHistoryRequest),
    request: dopBonusHistoryRequest,
    load: loadDopBonusHistory,
    reloadKey: dopBonusHistoryRequest ? JSON.stringify(dopBonusHistoryRequest) : "",
  });

  useEffect(() => {
    if (!modal.open) {
      return;
    }

    setValue(buildInitialValue(modal));
    setPaymentDate(buildInitialPaymentDate(modal));
    setCommentPreset(modal?.data?.commentPreset || "");
    setCustomComment(modal?.data?.customComment || "");
    setFreeComment(modal?.data?.comment || "");
    setSaveError("");
  }, [modal]);

  const options = useMemo(() => modal?.data?.options ?? [], [modal?.data?.options]);
  const isListMode = options.length > 0;
  const isTeamBonusMode =
    modal?.mode === "dop_bonus_toggle" || modal?.mode === "dop_bonus_user";
  const isCardPayoutMode = modal?.mode === "given_cart";
  const isWithheldMode = modal?.mode === "withheld";
  const hasPersonalHeader = Boolean(modal?.data?.columnLabel);
  const modalTitle = hasPersonalHeader ? (
    <Box
      component="span"
      data-staff-schedule-finance-header
      sx={{ display: "inline-flex", flexDirection: "column", minWidth: 0, maxWidth: "100%" }}
    >
      <Box component="span">
        {[modal.data.columnLabel, modal.data.periodLabel].filter(Boolean).join(" · ")}
      </Box>
      <Box
        component="span"
        sx={{ fontSize: 14, lineHeight: 1.3, color: "#666666" }}
      >
        {[modal.data.personName, modal.data.positionName].filter(Boolean).join(" · ")}
      </Box>
    </Box>
  ) : (
    modal?.data?.title || "Изменение"
  );
  const inlineTitle = hasPersonalHeader
    ? [modal.data.columnLabel, modal.data.periodLabel].filter(Boolean).join(" · ")
    : modal?.data?.title || "Изменение";
  const initialValue = buildInitialValue(modal);
  const hasChanges = String(value) !== String(initialValue);
  const trimmedValue = String(value ?? "").trim();
  const parsedAmount = trimmedValue === "" ? Number.NaN : Number(trimmedValue);
  const initialNumeric =
    String(initialValue ?? "").trim() === "" ? Number.NaN : Number(initialValue);
  const hasValidNumericAmount =
    trimmedValue !== "" && Number.isFinite(parsedAmount) && parsedAmount >= 0;
  const resolvedComment = isCardPayoutMode
    ? resolveCardPayoutComment(commentPreset, customComment)
    : isWithheldMode
      ? String(freeComment ?? "").trim().slice(0, 255)
      : "";

  const canSave = useMemo(() => {
    if (trimmedValue === "") {
      return false;
    }

    if (isCardPayoutMode || isWithheldMode) {
      if (!hasValidNumericAmount) {
        return false;
      }
      if (parsedAmount === 0) {
        return hasChanges && !(Number.isFinite(initialNumeric) && initialNumeric === 0);
      }
      return isValidPaymentDate(paymentDate) && resolvedComment.length > 0;
    }

    return hasChanges;
  }, [
    hasChanges,
    hasValidNumericAmount,
    initialNumeric,
    isCardPayoutMode,
    isWithheldMode,
    parsedAmount,
    paymentDate,
    resolvedComment,
    trimmedValue,
  ]);

  const handleSave = async () => {
    if (!onSave || !canSave) {
      return;
    }

    setSaveError("");

    const accepted = await confirm({
      message: (
        <Typography sx={{ ...staffScheduleModalTypography.title, textAlign: "center" }}>
          Сохранить изменения?
        </Typography>
      ),
      confirmLabel: "Да, сохранить",
      confirmTone: "success",
      cancelTone: "danger",
    });

    if (!accepted) {
      return;
    }

    const payoutMeta =
      isCardPayoutMode || isWithheldMode
        ? {
            paymentDate: parsedAmount > 0 || resolvedComment ? paymentDate : "",
            payment_date: parsedAmount > 0 || resolvedComment ? paymentDate : "",
            comment: resolvedComment,
          }
        : {};

    try {
      await onSave({
        mode: modal?.mode,
        value,
        request: modal?.request,
        ...payoutMeta,
      });
    } catch (error) {
      setSaveError(error?.message || "Не удалось сохранить изменения");
    }
  };

  const actions = (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: "auto minmax(0, 1fr) auto",
        gap: 1.5,
        width: "100%",
      }}
    >
      <JacoButton
        compact
        tone="danger"
        onClick={onClose}
        sx={{
          minWidth: 108,
          minHeight: 44,
          borderRadius: "12px",
          fontSize: 16,
          fontWeight: 500,
        }}
      >
        Отмена
      </JacoButton>
      <JacoButton
        compact
        tone="success"
        onClick={handleSave}
        disabled={!canSave}
        sx={{
          gridColumn: 3,
          minWidth: 112,
          minHeight: 44,
          borderRadius: "12px",
          fontSize: 16,
        }}
      >
        Сохранить
      </JacoButton>
    </Box>
  );

  const rejectSelectedLabel = modal?.mode === "dop_bonus_user" ? "Лишён" : "Отказано";

  const content = (
    <Stack
      spacing={2}
      data-staff-schedule-finance-content
    >
      {modal.error ? <JacoAlert severity="error">{modal.error}</JacoAlert> : null}
      {saveError ? <JacoAlert severity="error">{saveError}</JacoAlert> : null}

      {isListMode ? (
        <JacoSelectableList sx={{ p: 0 }}>
          {options.map((item) => {
            const optionValue = item?.id ?? "";
            const selected = String(value) === String(optionValue);
            const isApproveOption = isTeamBonusMode && Number(optionValue) === 1;
            const isRejectOption = isTeamBonusMode && Number(optionValue) === 2;
            const optionColor = isApproveOption ? uiColors.success : uiColors.danger;
            const optionTextColor = isApproveOption ? uiColors.successHover : uiColors.danger;
            const optionLabel = selected
              ? isApproveOption
                ? "Выдано"
                : isRejectOption
                  ? rejectSelectedLabel
                  : item?.name
              : item?.name;

            return (
              <JacoSelectableListItem
                key={String(optionValue)}
                selected={selected}
                onClick={() => setValue(optionValue)}
                sx={{
                  minHeight: 52,
                  px: 2,
                  color: isTeamBonusMode ? optionTextColor : "#666666",
                  backgroundColor: isTeamBonusMode ? alpha(optionColor, 0.07) : undefined,
                  "&:hover": {
                    backgroundColor: isTeamBonusMode ? alpha(optionColor, 0.23) : "#F5F5F5",
                  },
                  "&.Mui-selected": {
                    backgroundColor: isTeamBonusMode ? alpha(optionColor, 0.19) : "#E5E5E5",
                  },
                  "&.Mui-selected:hover": {
                    backgroundColor: isTeamBonusMode ? alpha(optionColor, 0.3) : "#DCDCDC",
                  },
                  ...(isTeamBonusMode
                    ? {
                        "&.Mui-focusVisible": {
                          backgroundColor: alpha(optionColor, selected ? 0.3 : 0.23),
                        },
                      }
                    : {}),
                }}
              >
                <Stack
                  direction="row"
                  spacing={1}
                  sx={{
                    width: "100%",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <Typography
                    sx={{
                      ...staffScheduleModalTypography.fieldValue,
                      color: "inherit",
                      fontWeight: isTeamBonusMode && selected ? 500 : 400,
                    }}
                  >
                    {optionLabel ?? ""}
                  </Typography>
                  {isTeamBonusMode && selected ? (
                    <CheckRoundedIcon sx={{ fontSize: 20, color: optionTextColor }} />
                  ) : null}
                </Stack>
              </JacoSelectableListItem>
            );
          })}
        </JacoSelectableList>
      ) : (
        <Stack spacing={1.5}>
          <JacoTextInput
            label={modal?.data?.label || "Значение"}
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />

          {modal?.data?.fullAmount !== undefined && modal?.data?.fullAmount !== null ? (
            <Typography sx={staffScheduleModalTypography.helperText}>
              Вся сумма:{" "}
              <Box
                component="span"
                onClick={() => setValue(String(modal.data.fullAmount))}
                sx={{
                  color: "#EE2737",
                  borderBottom: "1px dotted #EE2737",
                  cursor: "pointer",
                }}
              >
                {modal.data.fullAmount}
              </Box>
            </Typography>
          ) : null}

          {isCardPayoutMode || isWithheldMode ? (
            <JacoDatePicker
              label="Дата выплаты"
              value={paymentDate}
              onChange={(nextValue) => setPaymentDate(normalizePickerDate(nextValue))}
            />
          ) : null}

          {isCardPayoutMode ? (
            <JacoSelect
              allowNone={false}
              label="Комментарий"
              options={CARD_PAYOUT_COMMENT_OPTIONS}
              value={commentPreset}
              onChange={(event) => setCommentPreset(event.target.value)}
            />
          ) : null}

          {isCardPayoutMode && commentPreset === CARD_PAYOUT_COMMENT_OTHER ? (
            <JacoTextInput
              label="Свой комментарий"
              placeholder="Введите комментарий"
              value={customComment}
              inputProps={{ maxLength: 255 }}
              onChange={(event) => setCustomComment(event.target.value)}
            />
          ) : null}

          {isWithheldMode ? (
            <JacoTextInput
              label="Комментарий"
              placeholder="Введите комментарий"
              value={freeComment}
              inputProps={{ maxLength: 255 }}
              onChange={(event) => setFreeComment(event.target.value)}
            />
          ) : null}
        </Stack>
      )}

      {isTeamBonusMode ? (
        <StaffSchedulePayoutHistoryList
          state={dopBonusHistory}
          title="История командного бонуса"
          emptyText="Изменений командного бонуса ещё не было"
          formatChange={formatDopBonusHistoryChange}
        />
      ) : (
        <StaffSchedulePayoutHistoryList
          state={ownHistory}
          title={
            modal?.mode === BONUS_HISTORY_MODE
              ? "История изменений ручного бонуса"
              : "История изменений за период"
          }
          emptyText={
            modal?.mode === BONUS_HISTORY_MODE
              ? "Изменений ручного бонуса ещё не было"
              : "Изменений за период ещё не было"
          }
        />
      )}
    </Stack>
  );

  if (inline) {
    return (
      <>
        <Stack spacing={2}>
          <Stack
            direction="row"
            spacing={1}
            sx={{ alignItems: "center" }}
          >
            <IconButton
              aria-label="Назад к расчёту"
              onClick={onClose}
            >
              <ArrowBackRoundedIcon />
            </IconButton>
            <Typography sx={{ fontSize: 18, fontWeight: 700 }}>
              {inlineTitle}
            </Typography>
          </Stack>
          {content}
          {actions}
        </Stack>
        <ConfirmDialog />
      </>
    );
  }

  return (
    <>
      <StaffScheduleResponsiveModal
        open={modal.open}
        onClose={onClose}
        title={modalTitle}
        titleContainerSx={hasPersonalHeader ? { height: "auto", minHeight: 64, py: 1 } : undefined}
        mobileTitleContainerSx={hasPersonalHeader ? { minHeight: 72, py: 1.5 } : undefined}
        maxWidth="sm"
        paperSx={{ maxWidth: 520 }}
        contentSx={{ px: 2.5, pt: 2.5, pb: 2 }}
        actions={actions}
        actionsSx={{
          px: 2.5,
          pt: 1,
          pb: 2.5,
          display: "block",
        }}
      >
        {content}
      </StaffScheduleResponsiveModal>
      <ConfirmDialog />
    </>
  );
}
