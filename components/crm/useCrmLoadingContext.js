import { createContext, useContext } from "react";

const LoadingContext = createContext({
  isLoading: false,
  setIsLoading: () => {},
});

export const useLoading = () => useContext(LoadingContext);

/** Состояние загрузки страницы CRM для вложенных компонентов. */
export const LoadingProvider = ({ isLoading, setIsLoading, children }) => (
  <LoadingContext.Provider value={{ isLoading, setIsLoading }}>{children}</LoadingContext.Provider>
);
