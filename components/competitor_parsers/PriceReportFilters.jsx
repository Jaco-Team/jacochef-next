import dayjs from "dayjs";
import { JacoAutocomplete, JacoDatePicker, JacoSearchField, JacoSelect } from "@/design-system/shared/ui";
import { Box } from "@mui/material";

const ALL_CATEGORIES = { id: "__ALL__", name: "Все категории" };

export default function PriceReportFilters({
  cities,
  cityId,
  loading,
  reviewBusy,
  selectCity,
  snapshotDate,
  setSnapshotDate,
  categories,
  category,
  setCategory,
  competitorOptions,
  competitors,
  setCompetitors,
  search,
  setSearch,
}) {
  return (
    <Box
      sx={{
        display: "flex",
        gap: 1.5,
        flexDirection: { xs: "column", md: "row" },
        alignItems: { xs: "stretch", md: "center" },
        width: "100%",
        flexWrap: "wrap",
      }}
    >
      <JacoSelect
        label="Город"
        options={cities}
        value={cityId}
        disabled={loading || reviewBusy}
        allowNone={false}
        onChange={(event) => selectCity(event.target.value)}
        sx={{ flex: 1, minWidth: { md: 150 } }}
      />
      <Box sx={{ flex: 1, minWidth: { md: 170 } }}>
        <JacoDatePicker
          label="Дата цен конкурентов"
          value={snapshotDate}
          maxDate={dayjs()}
          clearable
          disabled={!cityId || loading}
          onChange={(value) => {
            if (!value || value.isValid())
              setSnapshotDate(value ? value.format("YYYY-MM-DD") : null);
          }}
        />
      </Box>
      <Box sx={{ flex: 1, minWidth: { md: 264 } }}>
        <JacoAutocomplete
          multiple
          disableCloseOnSelect
          limitTags={1}
          label="Категория"
          options={[ALL_CATEGORIES, ...categories]}
          value={category.length ? category : [ALL_CATEGORIES]}
          disabled={!cityId || loading}
          onChange={(_, selected, reason, details) => {
            if (reason === "clear" || details?.option?.id === ALL_CATEGORIES.id) {
              setCategory([]);
              return;
            }
            setCategory(selected.filter((option) => option.id !== ALL_CATEGORIES.id));
          }}
          getOptionKey={(option) => option.id}
          isOptionEqualToValue={(option, selected) => option.id === selected.id}
          autocompleteSx={{ width: "100%" }}
        />
      </Box>
      <Box sx={{ flex: 1, minWidth: { md: 180 } }}>
        <JacoAutocomplete
          multiple
          limitTags={1}
          label="Конкурент"
          options={competitorOptions}
          value={competitors}
          disabled={!cityId || loading}
          onChange={(_, selected) => setCompetitors(selected)}
          getOptionKey={(option) => option.id}
          isOptionEqualToValue={(option, selected) => option.id === selected.id}
          autocompleteSx={{ width: "100%" }}
        />
      </Box>
      <JacoSearchField
        minLength={1}
        label="Поиск товара"
        value={search}
        onValueChange={setSearch}
        disabled={!cityId || loading}
        sx={{ flex: 1, minWidth: { md: 180 } }}
      />
    </Box>
  );
}
