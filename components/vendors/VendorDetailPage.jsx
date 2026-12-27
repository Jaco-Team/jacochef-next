"use client";

import { JacoAlert, JacoButton, useJacoConfirm } from "@/design-system/shared/ui";
import { useCallback, useState } from "react";
import { useRouter } from "next/router";
import { useShallow } from "zustand/react/shallow";
import {
  Backdrop,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Grid,
  Stack,
  Tab,
  Tabs,
  Typography,
} from "@mui/material";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import HistoryOutlinedIcon from "@mui/icons-material/HistoryOutlined";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import KeyboardBackspaceIcon from "@mui/icons-material/KeyboardBackspace";
import PlaceOutlinedIcon from "@mui/icons-material/PlaceOutlined";
import SummarizeOutlinedIcon from "@mui/icons-material/SummarizeOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import TabPanel from "@/ui/TabPanel/TabPanel";
import a11yProps from "@/ui/TabPanel/a11yProps";
import TabInfo from "./tabs/TabInfo";
import TabLocations from "./tabs/TabLocations";
import TabProducts from "./tabs/TabProducts";
import TabDocuments from "./tabs/TabDocuments";
import TabHistory from "./tabs/TabHistory";
import ModalAddDeclaration from "./ModalAddDeclaration";
import VendorInfoEditorDialog from "./VendorInfoEditorDialog";
import VendorPointMailsDialog from "./VendorPointMailsDialog";
import useVendorAccess from "./useVendorAccess";
import useVendorDetailsPage from "./useVendorDetailsPage";
import useVendorDetailsStore from "./useVendorDetailsStore";
import useVendorsStore from "./useVendorsStore";

const TAB_DEFINITIONS = [
  { index: 0, key: "overview", label: "Обзор", icon: <SummarizeOutlinedIcon fontSize="small" /> },
  {
    index: 1,
    key: "locations",
    label: "Локации",
    icon: <PlaceOutlinedIcon fontSize="small" />,
  },
  {
    index: 2,
    key: "products",
    label: "Продукты",
    icon: <Inventory2OutlinedIcon fontSize="small" />,
  },
  {
    index: 3,
    key: "documents",
    label: "Документы",
    icon: <DescriptionOutlinedIcon fontSize="small" />,
  },
  {
    index: 4,
    key: "history",
    label: "История",
    icon: <HistoryOutlinedIcon fontSize="small" />,
  },
];

function normalizeTabQuery(tab) {
  return Array.isArray(tab) ? tab[0] : tab;
}

function getTabIndexFromQuery(tab) {
  const normalizedTab = normalizeTabQuery(tab);
  if (!normalizedTab || typeof normalizedTab !== "string") {
    return 0;
  }
  if (normalizedTab === "cost") {
    return 2;
  }
  return TAB_DEFINITIONS.find((item) => item.key === normalizedTab)?.index ?? 0;
}

function getTabQueryFromIndex(index) {
  return TAB_DEFINITIONS.find((item) => item.index === index)?.key ?? "";
}

export default function VendorDetailPage() {
  const router = useRouter();
  const vendorId = Number(router.query.id);
  const { canEdit, canUpload, canDeleteDeclaration, canEditDeclaration, canEditСost } =
    useVendorAccess();
  const setLoading = useVendorsStore((state) => state.setLoading);
  const [isInfoDialogOpen, setIsInfoDialogOpen] = useState(false);
  const [isPointMailsDialogOpen, setIsPointMailsDialogOpen] = useState(false);
  const { allCities, allPoints, isDocModalOpen, mails, vendor, vendorCities } =
    useVendorDetailsStore(
      useShallow((state) => ({
        allCities: state.allCities || [],
        allPoints: state.allPoints || [],
        isDocModalOpen: state.isDocModalOpen,
        mails: state.mails || [],
        vendor: state.vendor,
        vendorCities: state.vendorCities || [],
      })),
    );
  const { ConfirmDialog, withConfirm } = useJacoConfirm();
  const {
    alertMessage,
    alertStatus,
    closeAlert,
    closeDocModal,
    handleAddVendorItem,
    handleUploadDeclaration,
    handleDeleteDeclaration,
    handleDeleteVendor,
    handleDocumentModalSubmit,
    getItemVendorOptions,
    handleSaveDeclaration,
    handleQuickToggleVendorField,
    handleToggleCity,
    handleVendorInfoSubmit,
    handleVendorMailsSubmit,
    handleRemoveVendorItem,
    isAlert,
    isLoading,
    loadItemVendors,
    openDocModal,
  } = useVendorDetailsPage(vendorId);
  const activeTab = router.isReady ? getTabIndexFromQuery(router.query.tab) : 0;
  const activeTabDefinition =
    TAB_DEFINITIONS.find((tab) => tab.index === activeTab) ?? TAB_DEFINITIONS[0];

  const handleTabChange = useCallback(
    (_, value) => {
      const nextTabQuery = getTabQueryFromIndex(value);
      const nextQuery = { ...router.query };
      if (nextTabQuery) {
        nextQuery.tab = nextTabQuery;
      } else {
        delete nextQuery.tab;
      }
      router.replace(
        {
          pathname: router.pathname,
          query: nextQuery,
        },
        undefined,
        { shallow: true },
      );
    },
    [router],
  );

  return (
    <>
      <Backdrop
        sx={{ zIndex: (theme) => theme.zIndex.modal + 2 }}
        open={isLoading}
      >
        <CircularProgress />
      </Backdrop>
      <JacoAlert
        isOpen={isAlert}
        status={alertStatus}
        text={alertStatus ? alertMessage || undefined : alertMessage}
        onClose={closeAlert}
      />
      <ConfirmDialog />
      <ModalAddDeclaration
        open={isDocModalOpen}
        onClose={closeDocModal}
        onSubmit={handleDocumentModalSubmit}
      />
      <VendorInfoEditorDialog
        open={isInfoDialogOpen}
        vendor={vendor}
        vendorCities={vendorCities}
        allCities={allCities}
        isSubmitting={isLoading}
        onClose={() => setIsInfoDialogOpen(false)}
        onSubmit={withConfirm(
          async (nextVendor, nextVendorCities) => {
            const isSaved = await handleVendorInfoSubmit(nextVendor, nextVendorCities);
            if (isSaved) {
              setIsInfoDialogOpen(false);
            }
          },
          {
            title: "Требуется подтверждение",
            message: "Сохранить изменения в информации о поставщике?",
            cancelLabel: "Отмена",
            confirmLabel: "ОК",
            tone: "success",
            confirmTone: "primary",
          },
        )}
      />
      <VendorPointMailsDialog
        open={isPointMailsDialogOpen}
        mails={mails}
        allPoints={allPoints}
        vendorCities={vendorCities}
        isSubmitting={isLoading}
        onClose={() => setIsPointMailsDialogOpen(false)}
        onSubmit={withConfirm(
          async (nextMails) => {
            const isSaved = await handleVendorMailsSubmit(nextMails);
            if (isSaved) {
              setIsPointMailsDialogOpen(false);
            }
          },
          {
            title: "Требуется подтверждение",
            message: "Сохранить изменения в email по точкам?",
            cancelLabel: "Отмена",
            confirmLabel: "ОК",
            tone: "success",
            confirmTone: "primary",
          },
        )}
      />
      <Grid
        container
        className="container_first_child"
        spacing={3}
      >
        <Grid
          size={{ xs: 12, sm: 3, md: 2 }}
          sx={{ display: { xs: "none", md: "block" }, position: "relative" }}
        >
          <Card sx={{ minHeight: "calc(100vh - 120px)", position: "sticky", top: 80 }}>
            <CardContent sx={{ p: 0 }}>
              <Stack spacing={0}>
                <Button
                  variant="text"
                  color="primary"
                  startIcon={<KeyboardBackspaceIcon />}
                  sx={{
                    alignSelf: "flex-start",
                    justifyContent: "flex-start",
                    mx: 2,
                    mt: 1,
                    mb: 2,
                    px: 1,
                  }}
                  onClick={() => {
                    setLoading(true);
                    router.push("/vendors");
                  }}
                >
                  Все поставщики
                </Button>
                <Box sx={{ px: 3, pb: 3 }}>
                  <Typography
                    variant="h6"
                    sx={{ fontWeight: 800 }}
                  >
                    {vendor?.name || "Поставщик"}
                  </Typography>
                </Box>
                <Tabs
                  orientation="vertical"
                  value={activeTab}
                  onChange={handleTabChange}
                  aria-label="Vendor tabs"
                  sx={{
                    borderTop: "1px solid",
                    borderColor: "divider",
                  }}
                >
                  {TAB_DEFINITIONS.map((tab) => (
                    <Tab
                      key={tab.index}
                      icon={tab.icon}
                      iconPosition="start"
                      label={tab.label}
                      {...a11yProps(tab.index)}
                      sx={{
                        display: "flex",
                        justifyContent: "flex-start",
                        flexDirection: "row",
                        px: 3,
                        py: 1.5,
                        alignItems: "center",
                        whiteSpace: "nowrap",
                        minHeight: 56,
                        minWidth: 180,
                        columnGap: 1,
                        "& .MuiTab-icon": {
                          marginBottom: "0 !important",
                          marginRight: "0 !important",
                        },
                      }}
                    />
                  ))}
                </Tabs>
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, md: 10 }}>
          <Stack
            spacing={3}
            sx={{ pb: { xs: 10, md: 0 } }}
          >
            <Box>
              <Box sx={{ display: { xs: "flex", md: "none" }, mb: 1 }}>
                <JacoButton
                  tone="secondary"
                  startIcon={<KeyboardBackspaceIcon />}
                  onClick={() => {
                    setLoading(true);
                    router.push("/vendors");
                  }}
                >
                  Назад
                </JacoButton>
              </Box>

              <Stack
                direction={{ xs: "column", sm: "row" }}
                spacing={2}
                sx={{
                  alignItems: { xs: "stretch", sm: "center" },
                  justifyContent: "space-between",
                }}
              >
                <Typography
                  variant="h5"
                  sx={{ fontWeight: 800 }}
                >
                  {activeTabDefinition.label}
                </Typography>

                {activeTab === 0 || activeTab === 1 ? (
                  canEdit ? (
                    <Stack
                      direction={{ xs: "column", sm: "row" }}
                      spacing={1}
                      sx={{
                        alignSelf: { xs: "center", sm: "auto" },
                        width: { xs: "100%", sm: "auto" },
                      }}
                    >
                      <JacoButton
                        tone="secondary"
                        variant="outlined"
                        startIcon={<EditOutlinedIcon />}
                        onClick={() =>
                          activeTab === 0
                            ? setIsInfoDialogOpen(true)
                            : setIsPointMailsDialogOpen(true)
                        }
                        disabled={isLoading || !vendor}
                        sx={{ width: { xs: "100%", sm: "auto" } }}
                      >
                        Редактировать
                      </JacoButton>
                      <JacoButton
                        tone="danger"
                        variant="contained"
                        startIcon={<DeleteOutlineIcon />}
                        onClick={withConfirm(handleDeleteVendor, {
                          title: "Требуется подтверждение",
                          message: "Удалить поставщика без возможности восстановления?",
                          cancelLabel: "Отмена",
                          confirmLabel: "ОК",
                          tone: "danger",
                          confirmTone: "danger",
                        })}
                        sx={{ width: { xs: "100%", sm: "auto" } }}
                      >
                        Удалить
                      </JacoButton>
                    </Stack>
                  ) : null
                ) : null}
              </Stack>
            </Box>

            {!isLoading && !vendor ? (
              <JacoAlert severity="error">Поставщик не найден или не загрузился.</JacoAlert>
            ) : (
              <>
                <TabPanel
                  value={activeTab}
                  index={0}
                >
                  <TabInfo
                    canEdit={canEdit}
                    onToggleVendorField={handleQuickToggleVendorField}
                    onToggleVendorActive={() => handleQuickToggleVendorField("is_show")}
                    withConfirm={withConfirm}
                  />
                </TabPanel>
                <TabPanel
                  value={activeTab}
                  index={1}
                >
                  <TabLocations
                    canEdit={canEdit}
                    onToggleCity={handleToggleCity}
                  />
                </TabPanel>
                <TabPanel
                  value={activeTab}
                  index={2}
                >
                  <TabProducts
                    canEdit={canEdit}
                    canEditDeclaration={canEditDeclaration}
                    canUpload={canUpload}
                    canEditСost={canEditСost}
                    getItemVendorOptions={getItemVendorOptions}
                    handleAddVendorItem={handleAddVendorItem}
                    handleUploadDeclaration={handleUploadDeclaration}
                    handleRemoveVendorItem={handleRemoveVendorItem}
                    handleSaveDeclaration={handleSaveDeclaration}
                    loadItemVendors={loadItemVendors}
                    openDocModal={openDocModal}
                    vendorId={vendorId}
                  />
                </TabPanel>
                <TabPanel
                  value={activeTab}
                  index={3}
                >
                  <TabDocuments
                    canUpload={canUpload}
                    canEditDeclaration={canEditDeclaration}
                    canDeleteDeclaration={canDeleteDeclaration}
                    handleDeleteDeclaration={handleDeleteDeclaration}
                    getItemVendorOptions={getItemVendorOptions}
                    handleSaveDeclaration={handleSaveDeclaration}
                    loadItemVendors={loadItemVendors}
                    openDocModal={openDocModal}
                  />
                </TabPanel>
                <TabPanel
                  value={activeTab}
                  index={4}
                >
                  <TabHistory />
                </TabPanel>
              </>
            )}
          </Stack>
        </Grid>
      </Grid>
      <Box
        sx={{
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          display: { xs: "block", md: "none" },
          borderTop: "1px solid",
          borderColor: "divider",
          bgcolor: "background.paper",
          zIndex: (theme) => theme.zIndex.appBar,
        }}
      >
        <Tabs
          value={activeTab}
          onChange={handleTabChange}
          variant="fullWidth"
          aria-label="Vendor mobile tabs"
          sx={{}}
        >
          {TAB_DEFINITIONS.map((tab) => (
            <Tab
              key={tab.index}
              icon={tab.icon}
              iconPosition="start"
              label={""}
              {...a11yProps(tab.index)}
              sx={{
                display: "flex",
                minHeight: 60,
                minWidth: 60,
                flexDirection: "row",
                alignItems: "center",
                whiteSpace: "nowrap",
                // columnGap: 0,
                "& .MuiTab-icon": {
                  marginBottom: "0 !important",
                  marginRight: "0 !important",
                },
              }}
            />
          ))}
        </Tabs>
      </Box>
    </>
  );
}
