"use client";

import {
  JacoAlert,
  JacoTextInput,
  JacoSelect,
  JacoButton,
  useJacoConfirm,
} from "@/design-system/shared/ui";
import { memo, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Backdrop,
  Chip,
  CircularProgress,
  Grid,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Stack,
  Tooltip,
  Typography,
  Box,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";

import useApi from "@/src/hooks/useApi";
import useMyAlert from "@/src/hooks/useMyAlert";
import ModalAddVendor from "./ModalAddVendor";
import useVendorAccess from "./useVendorAccess";
import useVendorsStore from "./useVendorsStore";
import { getCityNamesByIds, normalizeCatalogItems } from "./vendorFormUtils";
import { formatPlural } from "@/src/helpers/utils/i18n";

function VendorsPage() {
  const router = useRouter();

  const { api_laravel } = useApi("vendors");
  const { ConfirmDialog, withConfirm } = useJacoConfirm();
  const { isAlert, closeAlert, showAlert, alertMessage, alertStatus } = useMyAlert();
  const [search, setSearch] = useState("");
  const [isBootstrapped, setIsBootstrapped] = useState(false);
  const { canEdit } = useVendorAccess();

  const module_name = useVendorsStore((state) => state.module_name);
  const cities = useVendorsStore((state) => state.cities);
  const city = useVendorsStore((state) => state.city);
  const vendors = useVendorsStore((state) => state.vendors);
  const vendorsLoadedCity = useVendorsStore((state) => state.vendorsLoadedCity);
  const isLoading = useVendorsStore((state) => state.isLoading);
  const openModal = useVendorsStore((state) => state.openModal);
  const setBootstrap = useVendorsStore((state) => state.setBootstrap);
  const setCity = useVendorsStore((state) => state.setCity);
  const setVendors = useVendorsStore((state) => state.setVendors);
  const setLoading = useVendorsStore((state) => state.setLoading);

  const filteredVendors = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    if (!normalizedSearch) {
      return vendors ?? [];
    }

    return (
      vendors?.filter(
        (vendor) =>
          vendor.name?.toLowerCase().includes(normalizedSearch) ||
          vendor.inn?.toLowerCase().includes(normalizedSearch),
      ) ?? []
    );
  }, [vendors, search]);

  const activeVendors = filteredVendors.filter((vendor) => Number(vendor.is_show) === 1);
  const inactiveVendors = filteredVendors.filter((vendor) => Number(vendor.is_show) !== 1);
  const citySelectValue = cities.length ? city : "";

  const handleDeleteVendor = async (vendorId) => {
    if (!vendorId) {
      return false;
    }

    const response = await callApi("delete_vendor", {
      vendor_id: Number(vendorId),
    });

    if (!response?.st) {
      return false;
    }

    const nextVendors = (useVendorsStore.getState().vendors ?? []).filter(
      (vendor) => Number(vendor.id) !== Number(vendorId),
    );
    setVendors(nextVendors);
    showAlert("Поставщик удален", true);
    return true;
  };

  const callApi = async (method, data = {}) => {
    try {
      setLoading(true);
      const response = await api_laravel(method, data);

      if (!response?.st) {
        throw new Error(response?.text || "Ошибка запроса");
      }

      return response;
    } catch (error) {
      showAlert(error?.message || "Ошибка запроса", false);
      return null;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;

    const loadBootstrap = async () => {
      const response = await callApi("get_all");

      if (!response || !isMounted) {
        return;
      }

      const availableCities = response.cities || [];
      const hasCurrentCity = availableCities.some((option) => Number(option.id) === Number(city));
      const nextCity = hasCurrentCity
        ? Number(city)
        : Number(
            availableCities.find((option) => Number(option.id) === -1)?.id ??
              availableCities[0]?.id ??
              -1,
          );

      setBootstrap({
        module_name: response.module_info?.name || "Поставщики",
        access: response.access || {},
        cities: availableCities,
        allPoints: response.all_points || [],
        allDeclarations: response.all_declarations || [],
        allItems: normalizeCatalogItems(response.all_items),
        city: nextCity,
      });
      document.title = response.module_info?.name || "Поставщики";
      setIsBootstrapped(true);
    };

    loadBootstrap();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isBootstrapped) {
      return;
    }

    if (Number(vendorsLoadedCity) === Number(city)) {
      return;
    }

    let isMounted = true;

    const loadVendors = async () => {
      const response = await callApi("get_vendors", { city: Number(city) });

      if (response && isMounted) {
        setVendors(response.vendors || [], Number(city));
      }
    };

    loadVendors();

    return () => {
      isMounted = false;
    };
  }, [city, isBootstrapped, vendorsLoadedCity]);

  const renderVendorTable = (list, { canDelete = false } = {}) => (
    <TableContainer>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Поставщик</TableCell>
            <TableCell sx={{ display: { xs: "none", sm: "table-cell" } }}>Город</TableCell>
            <TableCell align="right">Продукты</TableCell>
            <TableCell sx={{ display: { xs: "none", sm: "table-cell" } }}>Декларации</TableCell>
            {canDelete ? <TableCell align="right">Действия</TableCell> : null}
          </TableRow>
        </TableHead>
        <TableBody>
          {list.map((vendor) => {
            const cityText = getCityNamesByIds(vendor.cities, cities).join(", ");
            const itemsCount = Number(vendor.items_count || 0);
            const currentDeclarations = Number(vendor.current_declarations || 0);
            const expiringDeclarations = Number(vendor.expiring_declarations || 0);

            return (
              <TableRow
                key={vendor.id}
                hover
                sx={{ cursor: "pointer" }}
                onClick={() => {
                  setLoading(true);
                  router.push(`/vendors/${vendor.id}`);
                }}
              >
                <TableCell>
                  <Stack spacing={0.25}>
                    <Typography sx={{ fontWeight: 600 }}>
                      {vendor.name || "Без названия"}
                    </Typography>
                    <Typography
                      variant="caption"
                      sx={{
                        color: "text.secondary",
                        display: { xs: "block", sm: "none" },
                      }}
                    >
                      {cityText || "—"}
                    </Typography>
                  </Stack>
                </TableCell>
                <TableCell sx={{ display: { xs: "none", sm: "table-cell" } }}>
                  {cityText || "—"}
                </TableCell>
                <TableCell align="right">
                  <Stack
                    direction="column"
                    spacing={0.5}
                    sx={{
                      alignItems: "flex-end",
                    }}
                  >
                    <Typography variant="body2">
                      {formatPlural(itemsCount, ["продукт", "продукта", "продуктов"])}
                    </Typography>
                    {expiringDeclarations > 0 ? (
                      <Chip
                        label={formatPlural(expiringDeclarations, [
                          "истекает",
                          "истекают",
                          "истекают",
                        ])}
                        color="error"
                        variant="outlined"
                        size="small"
                        sx={{
                          display: { xs: "inline-flex", sm: "none" },
                          height: 20,
                          fontSize: 11,
                        }}
                      />
                    ) : null}
                  </Stack>
                </TableCell>
                <TableCell sx={{ display: { xs: "none", sm: "table-cell" } }}>
                  <Stack
                    direction="row"
                    spacing={0.5}
                    sx={{
                      alignItems: "center",
                      color: expiringDeclarations ? "error.main" : "text.secondary",
                    }}
                  >
                    <DescriptionOutlinedIcon sx={{ fontSize: 16 }} />
                    <Tooltip
                      title="Действующие декларации"
                      arrow
                    >
                      <Box
                        sx={{
                          bgcolor: "#e8f5e9",
                          px: 0.75,
                          py: 0.25,
                          borderRadius: 1,
                          borderLeft: "2px solid #2e7d32",
                        }}
                      >
                        <Typography
                          variant="body2"
                          sx={{ color: "#1b5e20", fontWeight: "medium" }}
                        >
                          {currentDeclarations}
                        </Typography>
                      </Box>
                    </Tooltip>

                    {expiringDeclarations > 0 ? (
                      <Tooltip
                        title="Срок действия истекает:"
                        arrow
                      >
                        <Box
                          sx={{
                            bgcolor: "#ffebee",
                            px: 0.75,
                            py: 0.25,
                            borderRadius: 1,
                            borderLeft: "2px solid #d32f2f",
                          }}
                        >
                          <Typography
                            variant="body2"
                            sx={{ color: "#c62828", fontWeight: "bold" }}
                          >
                            {expiringDeclarations}
                          </Typography>
                        </Box>
                      </Tooltip>
                    ) : null}
                  </Stack>
                </TableCell>
                {canDelete ? (
                  <TableCell align="right">
                    {canEdit ? (
                      <Tooltip title="Удалить поставщика">
                        <IconButton
                          onClick={(event) => {
                            event.stopPropagation();
                            withConfirm(() => handleDeleteVendor(vendor.id), {
                              title: "Требуется подтверждение",
                              message:
                                "Удалить неактивного поставщика без возможности восстановления?",
                              cancelLabel: "Отмена",
                              confirmLabel: "ОК",
                              tone: "danger",
                              confirmTone: "danger",
                            })();
                          }}
                          sx={{ color: "primary.main" }}
                        >
                          <DeleteOutlineIcon />
                        </IconButton>
                      </Tooltip>
                    ) : null}
                  </TableCell>
                ) : null}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );

  return (
    <>
      <Backdrop
        sx={{ zIndex: (theme) => theme.zIndex.modal + 2 }}
        open={isLoading}
      >
        <CircularProgress />
      </Backdrop>

      <ModalAddVendor onSaved={setVendors} />

      <JacoAlert
        isOpen={isAlert}
        status={alertStatus}
        text={alertStatus ? alertMessage || undefined : alertMessage}
        onClose={closeAlert}
      />

      <ConfirmDialog />

      <Grid
        container
        spacing={2}
        className="container_first_child"
      >
        <Grid
          size={12}
          sx={{ mb: 2 }}
        >
          <h1>{module_name}</h1>
        </Grid>
        <Grid
          size={12}
          sx={{
            display: "flex",
            flexDirection: { xs: "column", sm: "row" },
            gap: 1,
            justifyContent: "space-between",
          }}
        >
          <JacoSelect
            label="Город"
            data={(cities || []).map((option) => ({
              id: option.id,
              name: option.name,
            }))}
            value={citySelectValue}
            func={(event) => setCity(Number(event.target.value))}
            is_none={false}
            sx={{ minWidth: 180, maxWidth: { xs: "auto", sm: 300 } }}
          />
          <JacoTextInput
            type="search"
            label="Поиск по названию или ИНН"
            value={search}
            func={(event) => setSearch(event.target.value)}
            sx={{ maxWidth: { xs: "auto", sm: 300 } }}
          />

          <JacoButton
            tone="primary"
            variant="contained"
            startIcon={<AddIcon />}
            onClick={openModal}
            disabled={!canEdit}
            sx={{ minWidth: 180, whiteSpace: "nowrap", ml: { sm: "auto", xs: "none" } }}
          >
            Добавить поставщика
          </JacoButton>
        </Grid>

        <Grid size={12}>
          <Accordion
            defaultExpanded
            sx={{ borderRadius: "16px !important" }}
          >
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Typography sx={{ fontWeight: 700 }}>Активные ({activeVendors.length})</Typography>
            </AccordionSummary>
            <AccordionDetails>{renderVendorTable(activeVendors)}</AccordionDetails>
          </Accordion>
        </Grid>

        <Grid size={12}>
          <Accordion sx={{ borderRadius: "16px !important" }}>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Typography sx={{ fontWeight: 700 }}>
                Неактивные ({inactiveVendors.length})
              </Typography>
            </AccordionSummary>
            <AccordionDetails>
              {renderVendorTable(inactiveVendors, { canDelete: true })}
            </AccordionDetails>
          </Accordion>
        </Grid>
      </Grid>
    </>
  );
}

export default memo(VendorsPage);
