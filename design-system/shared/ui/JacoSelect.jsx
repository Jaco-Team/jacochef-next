import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import { Checkbox, FormControl, InputLabel, ListItemText, MenuItem, Select } from "@mui/material";
import { useId, useState } from "react";

import { uiColors, uiRadii, uiShadows, uiStateColors, uiTypography } from "../tokens";

function normalizeOptions(options) {
  return Array.isArray(options)
    ? options.map((option) => ({
        ...option,
        id: String(option?.id ?? ""),
        name: option?.name ?? option?.label ?? String(option?.id ?? ""),
      }))
    : [];
}

export default function JacoSelect({
  options,
  data,
  value,
  onChange,
  func,
  allowNone,
  is_none,
  noneLabel = "None",
  label,
  multiple = false,
  selectAllLabel,
  withCheckboxes = false,
  getOptionDisabled,
  disabled = false,
  sx,
  menuSx,
  customRI,
  unifiedPopup = true,
  id: providedId,
  inputProps: providedInputProps,
  open: controlledOpen,
  defaultOpen = false,
  onOpen,
  onClose,
  MenuProps: providedMenuProps,
  ...props
}) {
  const [internalOpen, setInternalOpen] = useState(Boolean(defaultOpen));
  const generatedId = useId().replace(/:/g, "");
  const selectId = providedId || `jaco-select-${generatedId}`;
  const nativeInputId = `${selectId}-input`;
  const labelId = label ? `${selectId}-label` : undefined;
  const normalizedOptions = normalizeOptions(options ?? data);
  const withNone = (allowNone ?? is_none) !== false;
  const items = withNone
    ? [{ id: "none", name: noneLabel }, ...normalizedOptions]
    : normalizedOptions;
  const {
    MenuListProps: legacyMenuListProps,
    slotProps: providedSlotProps,
    ...otherMenuProps
  } = providedMenuProps ?? {};
  const normalizedValue = multiple
    ? Array.isArray(value)
      ? value.map(String)
      : []
    : value != null && value !== ""
      ? String(value)
      : withNone
        ? "none"
        : "";
  const isOptionDisabled = (item) => !!item && getOptionDisabled?.(item) === true;
  const selectableOptions = normalizedOptions.filter((item) => !isOptionDisabled(item));
  const selectedSelectableCount = getOptionDisabled
    ? selectableOptions.filter((item) => normalizedValue.includes(item.id)).length
    : normalizedValue.length;
  const allSelectableSelected = getOptionDisabled
    ? selectableOptions.length > 0 && selectedSelectableCount === selectableOptions.length
    : normalizedValue.length === normalizedOptions.length;
  const showCheckboxes = multiple && withCheckboxes;
  const isOpen = controlledOpen ?? internalOpen;
  const controlRadius = uiRadii.md;

  const handleOpen = (event) => {
    setInternalOpen(true);
    onOpen?.(event);
  };

  const handleClose = (event) => {
    setInternalOpen(false);
    onClose?.(event);
  };

  const renderValue = (selected) => {
    if (multiple) {
      if (!Array.isArray(selected) || selected.length === 0) {
        return noneLabel;
      }
      if (selectAllLabel && allSelectableSelected) {
        return selectAllLabel;
      }
      return items
        .filter((item) => selected.includes(item.id))
        .map((item) => item.name)
        .join(", ");
    }

    return items.find((item) => item.id === selected)?.name ?? (withNone ? noneLabel : "");
  };

  return (
    <FormControl
      fullWidth
      size="small"
      disabled={disabled}
      sx={sx}
    >
      {label ? (
        <InputLabel
          id={labelId}
          htmlFor={nativeInputId}
          sx={{
            ...uiTypography.label,
            color: uiColors.textMuted,
            transform: "translate(16px, 13px) scale(1)",
            "&.MuiInputLabel-shrink": {
              transform: "translate(16px, -9px) scale(0.75)",
            },
            "&.Mui-focused": {
              color: uiColors.primary,
            },
          }}
        >
          {label}
        </InputLabel>
      ) : null}
      <Select
        {...props}
        id={selectId}
        labelId={labelId}
        inputProps={{ ...providedInputProps, id: nativeInputId }}
        multiple={multiple}
        value={normalizedValue}
        label={label}
        onChange={(event, child) => {
          if (
            !multiple &&
            isOptionDisabled(items.find((item) => item.id === String(event.target.value)))
          ) {
            return;
          }
          if (multiple && Array.isArray(event.target.value)) {
            const next = event.target.value.map(String);
            const lockedSelection = getOptionDisabled
              ? normalizedOptions
                  .filter((item) => isOptionDisabled(item) && normalizedValue.includes(item.id))
                  .map((item) => item.id)
              : [];
            if (selectAllLabel && next.includes("__all__")) {
              event.target.value = allSelectableSelected
                ? lockedSelection
                : [...lockedSelection, ...selectableOptions.map((item) => item.id)];
            } else if (getOptionDisabled) {
              event.target.value = [
                ...new Set([
                  ...next.filter((id) => !isOptionDisabled(items.find((item) => item.id === id))),
                  ...lockedSelection,
                ]),
              ];
            }
          }
          (onChange ?? func)?.(event, child);
        }}
        open={controlledOpen}
        defaultOpen={defaultOpen}
        onOpen={handleOpen}
        onClose={handleClose}
        renderValue={renderValue}
        IconComponent={KeyboardArrowDownRoundedIcon}
        MenuProps={{
          ...otherMenuProps,
          anchorOrigin: providedMenuProps?.anchorOrigin ?? {
            vertical: "bottom",
            horizontal: "left",
          },
          transformOrigin: providedMenuProps?.transformOrigin ?? {
            vertical: "top",
            horizontal: "left",
          },
          slotProps: {
            ...providedSlotProps,
            paper: {
              ...providedSlotProps?.paper,
              sx: {
                mt: "-1px",
                boxSizing: "border-box",
                border: `1px solid ${unifiedPopup ? uiColors.primary : uiColors.border}`,
                borderTop: unifiedPopup ? "none" : undefined,
                borderRadius: unifiedPopup
                  ? `0 0 ${controlRadius} ${controlRadius}`
                  : controlRadius,
                boxShadow: uiShadows.popover,
                overflow: "hidden",
                ...providedSlotProps?.paper?.sx,
                ...menuSx,
              },
            },
            list: (ownerState) => {
              const legacyListProps =
                typeof legacyMenuListProps === "function"
                  ? legacyMenuListProps(ownerState)
                  : legacyMenuListProps;
              const providedListProps =
                typeof providedSlotProps?.list === "function"
                  ? providedSlotProps.list(ownerState)
                  : providedSlotProps?.list;

              return {
                ...legacyListProps,
                ...providedListProps,
                sx: [{ py: 0 }, legacyListProps?.sx, providedListProps?.sx].filter(Boolean),
              };
            },
          },
        }}
        sx={{
          height: 44,
          borderRadius:
            unifiedPopup && isOpen ? `${controlRadius} ${controlRadius} 0 0` : controlRadius,
          color: uiColors.text,
          backgroundColor: disabled ? uiStateColors.disabledSurface : uiColors.surface,
          "& .MuiOutlinedInput-notchedOutline": {
            borderColor: uiColors.border,
          },
          "&:hover .MuiOutlinedInput-notchedOutline": {
            borderColor: uiColors.border,
          },
          "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
            borderColor: uiColors.primary,
            borderWidth: 1,
          },
          "& .MuiSelect-select": {
            display: "flex",
            alignItems: "center",
            boxSizing: "border-box",
            height: "100% !important",
            minHeight: "0 !important",
            py: "0 !important",
            pl: "16px !important",
            pr: "40px !important",
            ...uiTypography.body,
          },
          "& .MuiSelect-icon": {
            top: "50%",
            right: 12,
            transform: "translateY(-50%)",
            color: uiColors.textMuted,
          },
          "& .MuiSelect-iconOpen": {
            transform: "translateY(-50%) rotate(180deg)",
          },
        }}
      >
        {multiple && selectAllLabel ? (
          <MenuItem
            value="__all__"
            disabled={!!getOptionDisabled && selectableOptions.length === 0}
            sx={{
              minHeight: "44px !important",
              px: showCheckboxes ? "11px" : "15px",
              py: 0,
              ...uiTypography.body,
              color: uiColors.textStrong,
            }}
          >
            {showCheckboxes ? (
              <Checkbox
                checked={allSelectableSelected}
                indeterminate={
                  selectedSelectableCount > 0 && selectedSelectableCount < selectableOptions.length
                }
                size="small"
              />
            ) : null}
            {showCheckboxes ? <ListItemText primary={selectAllLabel} /> : selectAllLabel}
          </MenuItem>
        ) : null}
        {items.map((item) => (
          <MenuItem
            key={item.id}
            value={item.id}
            disabled={isOptionDisabled(item)}
            sx={{
              minHeight: "44px !important",
              px: "15px",
              py: 0,
              ...uiTypography.body,
              color: uiColors.textStrong,
              "&.Mui-selected": {
                backgroundColor: uiColors.primarySoft,
              },
              "&.Mui-selected:hover": {
                backgroundColor: uiColors.primarySoft,
              },
            }}
          >
            {showCheckboxes ? (
              <Checkbox
                checked={normalizedValue.includes(item.id)}
                disabled={isOptionDisabled(item)}
                size="small"
              />
            ) : null}
            {showCheckboxes ? <ListItemText primary={item.name} /> : item.name}
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
}
