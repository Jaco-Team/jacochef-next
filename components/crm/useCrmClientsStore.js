import { create } from "zustand";

export const DEFAULT_SORT = { sort: "date_time_order", direction: "desc" };

/** Список клиентов CRM, карточка клиента и окно заказа. */
export const useCrmClientsStore = create((set) => ({
  // all — за всё время: страницы и сортировка на сервере; period — за период: весь список сразу.
  mode: "all",
  clientHistory: [],
  page: 0,
  perPage: 50,
  total: 0,
  ...DEFAULT_SORT,
  dataThrough: "",

  clientLogin: null,
  client: null,
  clientLoading: false,
  clientModalOpened: false,

  isOrderModalOpen: false,
  order: null,

  setClientLogin: (clientLogin) => set({ clientLogin }),
  setClient: (client) => set({ client }),
  setClientLoading: (clientLoading) => set({ clientLoading }),
  setClientModalOpened: (clientModalOpened) => set({ clientModalOpened }),
  setIsOrderModalOpen: (isOrderModalOpen) => set({ isOrderModalOpen }),
  setOrder: (order) => set({ order }),
  update: (patch) => set(patch),
}));
