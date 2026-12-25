import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCrmStore } from "@/components/crm/useCrmStore";
import { DEFAULT_SORT, useCrmClientsStore } from "@/components/crm/useCrmClientsStore";
import { formatYMD } from "@/src/helpers/ui/formatDate";
import { Backdrop, Box, Button, CircularProgress, Grid, Tab, Tabs } from "@mui/material";
import { delivery_types, order_types_all } from "@/components/crm/config";
import { formatRUR } from "@/src/helpers/utils/i18n";
import dayjs from "dayjs";
import useXLSExport from "@/src/hooks/useXLSXExport";
import { LoadingProvider } from "@/components/crm/useCrmLoadingContext";
import OrderDetailsModal from "@/components/shared/order/OrderDetailsModal";
import { api_laravel, api_laravel_local, credentialsConfig } from "@/src/api_new";
import axios from "axios";
import queryString from "query-string";
import useMyAlert from "@/src/hooks/useMyAlert";
import handleUserAccess from "@/src/helpers/access/handleUserAccess";
import HistoryClientModalCrm from "@/components/crm/HistoryClientModalCrm";
import MyAlert from "@/ui/MyAlert";
import { ClientsTab } from "@/components/crm/ClientsTab";
import CrmDashboard from "@/components/crm/dashboard/CrmDashboard";
import { SegmentTab } from "@/components/crm/SegmentTab";

export default function CrmPage() {
  const { is_load, all_items, points, module_name, access, update: updateMain } = useCrmStore();

  const canAccess = (property) => accessApi?.userCan("access", property);
  const accessApi = useMemo(() => handleUserAccess(access), [access]);
  const [categories, setCategories] = useState([]);
  const [cities, setCities] = useState([]);
  const [segments, setSegments] = useState([]);

  // State для активного таба
  const [activeTab, setActiveTab] = useState("clients");
  const [dashboardOpened, setDashboardOpened] = useState(false);

  // localizing form state for speed
  const initialForm = useCrmStore.getState();

  const [form, setForm] = useState(() => ({
    points_history: initialForm.points_history,
    promo: initialForm.promo,
    promo_dr: initialForm.promo_dr,
    promo_check: initialForm.promo_check,
    type_client: initialForm.type_client,
    phone: initialForm.phone,
    mail: initialForm.mail,
    order_types: order_types_all,
    delivery_type: delivery_types,
    items: initialForm.items,
    number: initialForm.number,
    date_start: initialForm.date_start,
    date_end: initialForm.date_end,
    gender: initialForm.gender,
    day_last: initialForm.day_last,
    day_first: initialForm.day_first,
    categories: initialForm.categories,
    orders_count: initialForm.orders_count,
    order_utm: initialForm.order_utm,
    segment: initialForm.segment,
    sum_from: initialForm.sum_from,
    sum_to: initialForm.sum_to,
  }));
  const { isAlert, showAlert, closeAlert, alertStatus, alertMessage } = useMyAlert();

  const setField = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
  };

  const getData = async (method, data = {}, dop_type = {}) => {
    try {
      updateMain({ is_load: true });

      const res = await api_laravel("crm", method, data, dop_type);
      if (!res) throw new Error("Пустой ответ сервера");
      if (dop_type.responseType === "blob" || method === "export_file_xls") {
        return res;
      }
      return res.data;
    } catch (e) {
      showAlert(e.message || "Ошибка");
    } finally {
      updateMain({ is_load: false });
    }
  };

  const parseBlobError = async (blob) => {
    if (!(blob instanceof Blob)) {
      return null;
    }

    try {
      const text = await blob.text();
      return JSON.parse(text);
    } catch {
      return null;
    }
  };

  const downloadBlobFile = (blob, fileName) => {
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  };

  /** Скачивает файл, который собирает сервер. */
  const downloadExport = async (method, data, defaultFileName) => {
    const payload = queryString.stringify({
      method,
      module: "crm",
      version: 2,
      data: JSON.stringify(data),
    });

    try {
      updateMain({ is_load: true });
      const response = await axios.post(
        `${(process.env.NEXT_PUBLIC_API_URL || "https://apichef2.jacochef.ru/api").replace(/\/+$/, "")}/crm/${method}`,
        payload,
        {
          ...credentialsConfig,
          responseType: "blob",
          validateStatus: (status) => status < 500,
        },
      );

      const contentType = response.headers["content-type"] || "";

      if (response.status >= 400 || contentType.includes("application/json")) {
        const errorData = await parseBlobError(response.data);
        showAlert(errorData?.message || errorData?.text || "Ошибка выгрузки", false);
        return;
      }

      if (!response.data?.size) {
        showAlert("Ошибка: получен пустой файл", false);
        return;
      }

      let fileName = defaultFileName;
      const contentDisposition = response.headers["content-disposition"];

      if (contentDisposition) {
        const match = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);

        if (match?.[1]) {
          fileName = decodeURIComponent(match[1].replace(/['"]/g, ""));
        }
      }

      downloadBlobFile(new Blob([response.data]), fileName);
    } catch (error) {
      const errorData = await parseBlobError(error?.response?.data);
      showAlert(
        errorData?.message || errorData?.text || error?.message || "Ошибка выгрузки",
        false,
      );
    } finally {
      updateMain({ is_load: false });
    }
  };
  const exportSegment = async (segment) => {
    if (segment?.id) {
      await downloadExport("export_segment", { id: segment.id }, `clients_export_${segment.id}.zip`);
    }
  };
  //

  //// submodule store
  const list = useCrmClientsStore();
  const { order, setOrder, clientModalOpened, setClientModalOpened, isOrderModalOpen, setIsOrderModalOpen } = list;
  const updateList = list.update;
  const listRequest = useRef(0);
  //

  const getPointAddress = useCallback(
    (point_id) => {
      const point = points.find((p) => p.id === point_id);
      return point ? point.name : point_id;
    },
    [points],
  );

  useEffect(() => {
    initData();
  }, []);

  const openOrder = useCallback(async (point_id, order_id) => {
    try {
      setOrder(null);
      updateMain({ is_load: true });
      const resData = await getData("get_order", { point_id, order_id });
      if (!resData?.st) {
        return showAlert(resData?.text || "Ошибка запроса заказа", false);
      }
      setOrder(resData);
      setIsOrderModalOpen(true);
    } catch (error) {
      console.error("Error fetching order:", error);
    } finally {
      updateMain({ is_load: false });
    }
  }, []);

  const openClient = useCallback(async (login) => {
    if (!login) return;
    const { setClientLogin, setClientModalOpened } = useCrmClientsStore.getState();
    updateMain({ is_load: true });
    setClientLogin(login);
    setClientModalOpened(true);
  }, []);

  const columns = useMemo(
    () => [
      {
        key: "number",
        label: "Клиент",
        format: (v) => (
          <Button
            variant="text"
            onClick={() => openClient(v)}
          >
            {v}
          </Button>
        ),
        formatRaw: (value) => String(value).replace(/^8/, "+7"),
      },
      {
        key: "client_name",
        label: "Имя",
        format: (value) => value || "-",
        formatRaw: (value) => value,
      },
      {
        key: "gender",
        label: "Пол",
        format: (value) => value || "-",
        formatRaw: (value) => value,
      },
      {
        key: "client_mail",
        label: "E-mail",
        format: (value) => value || "-",
        formatRaw: (value) => value,
      },
      {
        key: "total_sum_all_time",
        label: "Сумма заказов за всё время",
        format: (value) => formatRUR(value),
        numeric: true,
        formatRaw: (value) => value,
      },
      {
        key: "total_orders_all_time",
        label: "Заказов за всё время",
        numeric: true,
      },
      {
        key: "avg_check_all_time",
        label: "Средний чек за всё время",
        format: (value) => formatRUR(value),
        numeric: true,
        formatRaw: (value) => value,
      },
      {
        key: "date_time_order",
        label: "Дата посл.заказа",
        format: (value) => <div style={{ fontSize: "1rem" }}>{formatYMD(value)}</div>,
        formatRaw: (value) => value,
      },
      {
        key: "days_from_first",
        label: "Дней с первого заказа",
        numeric: true,
      },
      {
        key: "days_from_last",
        label: "Дней с последнего заказа",
        numeric: true,
      },
    ],
    [getPointAddress, openClient],
  );

  const saveSegment = async (data) => {
    const res = await getData("save_segment", data);
    getSegments();
  };

  const handleDelete = async (data) => {
    const res = await getData("delete_segment", data);
    getSegments();
  };

  const updateSegment = async (data) => {
    const res = await getData("update_segment", data);
    getSegments();
  };

  const initData = async () => {
    const data = await getData("get_all");

    if (data) {
      setCategories(data.category);
      setSegments(data.segments);
      setCities(data.cities);
      updateMain({
        all_items: data.all_items,
        cities: data.cities,
        points: data.points,
        access: data.acces,
        module_name: data.module_info?.name,
      });

      document.title = data.module_info.name;
      // Форма открывается со всеми кафе: это и есть применённые фильтры первого списка.
      updateMain({ points_history: data.points });
      loadAllClients({ ...DEFAULT_SORT, page: 0 });
    }
  };

  const allTimeFilters = (filters) => ({
    points: filters.points_history,
    phone: filters.phone,
    mail: filters.mail,
    gender: filters.gender,
    type_client: filters.type_client,
    segment: filters.segment?.id,
    day_last: filters.day_last,
    day_first: filters.day_first,
    orders_count: filters.orders_count,
  });

  /** Клиенты за всё время: страница и сортировка на сервере. patch — что изменилось в списке. */
  const loadAllClients = async (patch, filters = useCrmStore.getState()) => {
    const next = { ...useCrmClientsStore.getState(), ...patch };
    listRequest.current += 1;
    const request = listRequest.current;

    const res = await getData("get_clients", {
      ...allTimeFilters(filters),
      page: next.page,
      per_page: next.perPage,
      sort: next.sort,
      direction: next.direction,
    });
    if (request !== listRequest.current) return;
    if (!res?.st) {
      showAlert(res?.text || "Ошибка загрузки клиентов", false);
      return;
    }
    updateList({
      mode: "all",
      clientHistory: res.clients,
      total: res.total,
      page: res.page,
      perPage: res.per_page,
      sort: next.sort,
      direction: next.direction,
      dataThrough: res.data_through,
    });
  };

  const handleListChange = (patch) => {
    if (useCrmClientsStore.getState().mode === "all") {
      loadAllClients(patch);
    } else {
      updateList(patch);
    }
  };

  const exportClients = () => {
    const { sort, direction } = useCrmClientsStore.getState();
    return downloadExport(
      "export_clients",
      { ...allTimeFilters(useCrmStore.getState()), sort, direction },
      "crm_clients.zip",
    );
  };

  /** Фильтры по заказу имеют смысл только вместе с периодом. */
  const hasOrderFilters = (filters) =>
    Boolean(
      filters.promo ||
        filters.promo_dr ||
        filters.promo_check ||
        filters.order_utm ||
        filters.categories?.length ||
        filters.items?.length ||
        Number(filters.sum_from) ||
        Number(filters.sum_to) ||
        (filters.order_types?.length && filters.order_types.length < order_types_all.length) ||
        (filters.delivery_type?.length && filters.delivery_type.length < delivery_types.length),
    );

  const getClientHistory = async () => {
    const {
      date_start,
      date_end,
      number,
      promo,
      promo_dr,
      order_types,
      delivery_type,
      promo_check,
      items,
      orders_count,
      order_utm,
      points_history,
      gender,
      day_last,
      day_first,
      categories,
      segment,
      mail,
      phone,
      type_client,
      sum_from,
      sum_to,
    } = useCrmStore.getState();

    // validate
    if (!date_start) {
      showAlert("Укажите дату начала", false);
      return;
    }

    if (!date_end) {
      showAlert("Укажите дату окончания", false);
      return;
    }

    if (!order_types?.length) {
      showAlert("Укажите кто оформил", false);
      return;
    }

    const resData = await getData("get_client_history", {
      date_start: dayjs(date_start).format("YYYY-MM-DD"),
      date_end: dayjs(date_end).format("YYYY-MM-DD"),
      number,
      promo,
      promo_dr,
      order_types,
      promo_check,
      delivery_type,
      items,
      orders_count,
      order_utm,
      points: points_history,
      gender,
      day_last,
      day_first,
      categories,
      segment: segment?.id,
      mail,
      type_client,
      phone,
      sum_from,
      sum_to,
    });

    if (!resData?.st) {
      return showAlert(resData?.text || "За период нет данных", false);
    }
    listRequest.current += 1;
    updateList({ mode: "period", clientHistory: resData.history, page: 0, ...DEFAULT_SORT });
  };

  const applyRequest = () => {
    const allTime = !form.date_start && !form.date_end;
    const isDate = (value) => Boolean(value) && dayjs(value).isValid();
    if (!allTime && !(isDate(form.date_start) && isDate(form.date_end))) {
      return showAlert("Укажите обе даты или очистите период", false);
    }
    if (allTime && hasOrderFilters(form)) {
      return showAlert(
        "Чтобы отобрать по промокоду, UTM, позициям, сумме, типу доставки или тому, кто оформил, укажите период",
        false,
      );
    }
    updateMain(form);
    if (allTime) {
      loadAllClients({ page: 0 }, form);
    } else {
      getClientHistory();
    }
  };

  const exportXLSX = useXLSExport();

  // Обработчик смены таба
  const handleTabChange = (event, newValue) => {
    setActiveTab(newValue);
    if (newValue === "dashboard") {
      setDashboardOpened(true);
    }
    if (newValue === "segment") {
      getSegments();
    }
  };

  const getSegments = async () => {
    const res = await getData("get_segments");
    setSegments(res.segments);
  };

  const handleUpdateSegment = (updatedData) => {
    // Здесь ваш API запрос на обновление
    console.log("Обновленный сегмент:", updatedData);
    // Обновите список segments
  };

  return (
    <LoadingProvider
      isLoading={is_load}
      setIsLoading={(is_load) => updateMain({ is_load })}
    >
      <MyAlert
        isOpen={isAlert}
        onClose={closeAlert}
        status={alertStatus}
        text={alertMessage}
      />
      <Backdrop
        sx={{ zIndex: (theme) => theme.zIndex.modal + 2 }}
        open={is_load}
      >
        <CircularProgress color="inherit" />
      </Backdrop>
      {clientModalOpened && (
        <HistoryClientModalCrm
          canAccess={canAccess}
          showAlert={showAlert}
          openOrder={openOrder}
          open={clientModalOpened}
          onClose={() => setClientModalOpened(false)}
        />
      )}
      <OrderDetailsModal
        open={isOrderModalOpen}
        onClose={() => setIsOrderModalOpen(false)}
        order={order}
      />

      <Grid
        container
        className="container_first_child"
        spacing={2}
      >
        <Grid
          size={12}
          sx={{ mb: 2 }}
        >
          <h1>{module_name}</h1>
        </Grid>

        {/* Табы */}
        <Grid size={12}>
          <Tabs
            value={activeTab}
            onChange={handleTabChange}
            sx={{ mb: 2 }}
          >
            <Tab
              label="Клиенты"
              value="clients"
            />
            {canAccess("dashboard") ? (
              <Tab
                label="Дашборд"
                value="dashboard"
              />
            ) : null}
            {canAccess("segment") ? (
              <Tab
                label="Сегмент"
                value="segment"
              />
            ) : null}
          </Tabs>
        </Grid>

        {/* Контент табов */}
        <Grid size={12}>
          {activeTab === "clients" && (
            <ClientsTab
              form={form}
              setField={setField}
              points={points}
              categories={categories}
              segments={segments}
              all_items={all_items}
              list={list}
              onListChange={handleListChange}
              columns={columns}
              is_load={is_load}
              applyRequest={applyRequest}
              exportXLSX={exportXLSX}
              exportClients={exportClients}
              canAccess={canAccess}
            />
          )}
          {/* После первого открытия вкладка только скрывается: выбранный период и загруженные данные сохраняются. */}
          {dashboardOpened && canAccess("dashboard") && (
            <Box hidden={activeTab !== "dashboard"}>
              <CrmDashboard
                points={points}
                showAlert={showAlert}
              />
            </Box>
          )}
          {activeTab === "segment" && canAccess("segment") && (
            <SegmentTab
              categories={categories}
              points={points}
              items={all_items}
              handleDelete={handleDelete}
              canAccess={canAccess}
              segments={segments}
              updateSegment={updateSegment}
              saveSegment={saveSegment}
              exportSegment={exportSegment}
              cities={cities}
            />
          )}
        </Grid>
      </Grid>
    </LoadingProvider>
  );
}

export async function getServerSideProps({ res }) {
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=3600");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version",
  );
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Methods", "GET,DELETE,PATCH,POST,PUT");

  return {
    props: {},
  };
}
