"use client";

import { useState } from "react";
import { Box, Grid, Typography } from "@mui/material";
import { JacoSegmentedTabs, JacoSelect, uiColors } from "@/design-system/shared/ui";
import { MyAutocomplite, MySelect, MyTextInput, TextEditor } from "@/ui/Forms";
import { usePagesStore } from "./usePagesStore";
import { PageTextPreview, PreviewWidthTabs, initialPreviewWidth } from "./PageTextPreview";
import { getAlternateLayout } from "./pagePreviewDocument";
import { useSiteSettingStore } from "@/components/site_setting/useSiteSettingStore";
import handleUserAccess from "@/src/helpers/access/handleUserAccess";

const defaultLayout = { id: "article", name: "Текстовая страница" };

export function PageTextModal({ cities }) {
  const [mode, setMode] = useState("form");
  const [width, setWidth] = useState(initialPreviewWidth);
  const [selectedLayout, setSelectedLayout] = useState(defaultLayout.id);
  const alternate = usePagesStore((state) => getAlternateLayout(state.item));
  const layout = alternate?.id === selectedLayout ? selectedLayout : defaultLayout.id;
  const preview = mode === "preview";
  const access = useSiteSettingStore((state) => state.access);
  const canEdit = handleUserAccess(access).userCan("edit", "seo");

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        height: preview ? "100%" : "auto",
        minHeight: preview ? 260 : undefined,
        ".MuiDialog-paper:has(&)": {
          height: "100%",
          "& > .MuiDialogTitle-root": { pr: 8, overflowWrap: "anywhere" },
        },
      }}
    >
      <Box
        sx={{
          position: "sticky",
          top: -10,
          zIndex: 2,
          bgcolor: uiColors.surface,
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          gap: 1.5,
          pt: 1,
          pb: 2,
        }}
      >
        <JacoSegmentedTabs
          size="compact"
          aria-label="Режим страницы"
          items={[
            { id: "form", label: canEdit ? "Редактирование" : "Просмотр" },
            { id: "preview", label: "Предпросмотр" },
          ]}
          value={mode}
          onChange={(event, value) => {
            event.currentTarget.closest(".MuiDialogContent-root")?.scrollTo(0, 0);
            setMode(value);
          }}
          sx={{ width: { xs: "100%", sm: 320 } }}
          tabSx={{ px: 0.5, py: 1 }}
        />
        {preview && alternate && (
          <JacoSelect
            label="Макет"
            options={[defaultLayout, alternate]}
            allowNone={false}
            value={layout}
            onChange={(event) => setSelectedLayout(event.target.value)}
            sx={{ width: { xs: "100%", sm: 264 } }}
          />
        )}
        {preview && <PreviewWidthTabs width={width} onChange={setWidth} />}
      </Box>
      <Box hidden={preview} sx={{ pt: 1.5 }}>
        <PageTextForm cities={cities} access={access} />
      </Box>
      {preview && <PageTextPreview width={width} layout={layout} />}
    </Box>
  );
}

function PageTextForm({ cities, access }) {
  const { categories, changeItemProp, changeItemText, changeAutoComplete } =
    usePagesStore.getState();
  const currentItem = usePagesStore((s) => s.item);

  const canEdit = (key) => handleUserAccess(access).userCan("edit", key);
  const canAccess = (key) => handleUserAccess(access).userCan("access", key);

  return (
    <Grid
      container
      spacing={3}
    >
      <Grid
        size={{
          xs: 12,
          sm: 6,
        }}
      >
        <MySelect
          is_none={false}
          label="Город"
          data={cities || []}
          disabled={!canEdit("seo")}
          value={currentItem?.city_id || -1}
          func={(e) => changeItemProp("city_id", e)}
        />
      </Grid>
      <Grid
        size={{
          xs: 12,
          sm: 6,
        }}
      >
        <MyAutocomplite
          label="Категория"
          multiple={false}
          disabled={!canEdit("seo")}
          data={categories || []}
          disableCloseOnSelect={false}
          value={categories.find((c) => c.id === currentItem?.category_id) || 0}
          func={(...params) => changeAutoComplete("category_id", ...params)}
        />
      </Grid>
      <Grid
        size={{
          xs: 12,
          sm: 6,
        }}
      >
        <MyTextInput
          label="Страница"
          disabled={!canEdit("seo")}
          value={currentItem?.page_name || ""}
          func={(e) => changeItemProp("page_name", e)}
        />
      </Grid>
      <Grid
        size={{
          xs: 12,
          sm: 6,
        }}
      >
        <MyTextInput
          label="Ссылка"
          disabled={!canEdit("seo")}
          value={currentItem?.link || ""}
          func={(e) => changeItemProp("link", e)}
        />
      </Grid>
      <Grid
        size={{
          xs: 12,
          sm: 6,
        }}
      >
        <MyTextInput
          label="Заголовок (H1-H2)"
          disabled={!canEdit("seo")}
          value={currentItem?.page_h || ""}
          func={(e) => changeItemProp("page_h", e)}
        />
      </Grid>
      <Grid
        size={{
          xs: 12,
          sm: 6,
        }}
      >
        <MyTextInput
          label="Заголовок (title)"
          disabled={!canEdit("seo")}
          value={currentItem?.title || ""}
          func={(e) => changeItemProp("title", e)}
        />
      </Grid>
      <Grid
        size={{
          xs: 12,
          sm: 12,
        }}
      >
        <MyTextInput
          label="Описание (description)"
          multiline={true}
          disabled={!canEdit("seo")}
          maxRows={5}
          value={currentItem?.description || ""}
          func={(e) => changeItemProp("description", e)}
        />
      </Grid>
      <Grid
        size={{
          xs: 12,
          sm: 12,
        }}
      >
        <Typography gutterBottom>Текст на сайте</Typography>
        <TextEditor
          disabled={
            !canEdit("seo") ||
            (!canAccess("edit_spec_text") && Number(currentItem?.rule_edit_text) === 1)
          }
          value={currentItem?.content || ""}
          func={(e) => changeItemText("content", e)}
        />
      </Grid>
    </Grid>
  );
}
