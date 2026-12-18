"use client";

import { useState } from "react";
import { Box, Typography, Card, CardContent, Stack, Divider } from "@mui/material";
import { JacoButton, JacoStatusChip } from "@/design-system/shared/ui";
import Grid from "@mui/material/Grid";

import AdsDeleteConfirmation from "../AdsDeleteConfirmation";

import AdsAddConnectionModal from "../AdsAddConnectionModal";
import AdsOauthCodeModal from "../AdsOauthCodeModal";
import AdsSyncModal from "../AdsSyncModal";
import { useAdsStore } from "../useAdsStore";

export default function SettingsTab({ api_laravel, showAlert, canAccess }) {
  const [deleteTarget, setDeleteTarget] = useState(null);

  const connections = useAdsStore((s) => s.connections);

  const isAddOpen = useAdsStore((s) => s.isAddOpen);
  const oauthModal = useAdsStore((s) => s.oauthModal);
  const syncModal = useAdsStore((s) => s.syncModal);

  const setLoading = useAdsStore((s) => s.setLoading);
  const setAddOpen = useAdsStore((s) => s.setAddOpen);
  const setOauthModal = useAdsStore((s) => s.setOauthModal);
  const setSyncModal = useAdsStore((s) => s.setSyncModal);
  const refreshAll = useAdsStore((s) => s.refreshAll);

  const statusColorMap = useAdsStore((s) => s.statusColorMap);
  const isOauthRequired = useAdsStore((s) => s.isOauthRequired);

  const openSync = (conn) => setSyncModal({ open: true, connection: conn });
  const closeSync = () => setSyncModal({ open: false, connection: null });

  const toggleStatus = async (conn) => {
    setLoading(true);
    try {
      const nextStatus = conn.status === "disabled" ? "active" : "disabled";
      const res = await api_laravel("update", { id: conn.id, status: nextStatus });
      if (!res?.st) throw new Error(res?.text || "Ошибка изменения статуса");
      refreshAll();
    } catch (e) {
      showAlert?.(e?.message || "Ошибка");
    } finally {
      setLoading(false);
    }
  };

  const deleteConnection = async (conn) => {
    setLoading(true);
    try {
      const res = await api_laravel("delete", { id: conn.id });
      if (!res?.st) throw new Error(res?.text || "Ошибка удаления");
      refreshAll();
    } catch (e) {
      showAlert?.(e?.message || "Ошибка");
    } finally {
      setLoading(false);
    }
  };

  const refreshTokens = async (conn) => {
    setLoading(true);
    try {
      const res = await api_laravel("refresh", { id: conn.id });
      if (!res?.st) throw new Error(res?.text || "Ошибка обновления токенов");
      refreshAll();
    } catch (e) {
      showAlert?.(e?.message || "Ошибка");
    } finally {
      setLoading(false);
    }
  };

  const authorize = async (conn) => {
    setLoading(true);
    try {
      const res = await api_laravel("connect", { id: conn.id });
      if (!res?.st) throw new Error(res?.message || "Ошибка создания OAuth ссылки");

      const url = res?.url;
      if (!url) throw new Error("Backend did not return oauth url");

      window.open(url, "_blank", "noopener,noreferrer");
      try {
        await navigator.clipboard.writeText(url);
      } catch {}

      setOauthModal({ open: true, connection: conn });
    } catch (e) {
      showAlert?.(e?.message || "Ошибка");
    } finally {
      setLoading(false);
    }
  };

  const exchangeCode = async (code) => {
    const conn = oauthModal.connection;
    if (!conn) return;

    setLoading(true);
    try {
      const res = await api_laravel("exchange_code", { id: conn.id, code });
      if (!res?.st) throw new Error(res?.message || "Ошибка обмена кода");
      setOauthModal({ open: false, connection: null });
      refreshAll();
    } catch (e) {
      showAlert?.(e?.message || "Ошибка");
    } finally {
      setLoading(false);
    }
  };

  const syncConnection = async (days) => {
    const conn = syncModal.connection;
    if (!conn) return;

    setLoading(true);
    try {
      const res = await api_laravel("sync_connection", { id: conn.id, days });
      if (!res?.st) throw new Error(res?.message || "Ошибка запуска синхронизации");
      closeSync();
    } catch (e) {
      showAlert?.(e?.message || "Ошибка");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <AdsDeleteConfirmation
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteConnection(deleteTarget)}
      />
      <AdsAddConnectionModal
        api_laravel={api_laravel}
        isOpened={isAddOpen}
        onClose={() => setAddOpen(false)}
        onSuccess={refreshAll}
        showAlert={showAlert}
      />
      <AdsOauthCodeModal
        open={oauthModal.open}
        connection={oauthModal.connection}
        onClose={() => setOauthModal({ open: false, connection: null })}
        onSubmit={({ code }) => exchangeCode(code)}
      />
      <AdsSyncModal
        open={syncModal.open}
        connection={syncModal.connection}
        onClose={closeSync}
        onSubmit={({ days }) => syncConnection(days)}
      />
      <Grid
        container
        spacing={1}
      >
        <Grid size={12}>
          <Stack
            direction="row"
            sx={{
              justifyContent: "space-between",
              alignItems: "center",
              gap: 2,
              flexWrap: "wrap",
            }}
          >
            <Box>
              <Typography variant="h6">Настройка соединений с API</Typography>
            </Box>

            <Stack
              direction="row"
              sx={{
                gap: 1,
                flexWrap: "wrap",
              }}
            >
              <JacoButton
                tone="secondary"
                onClick={refreshAll}
              >
                Обновить
              </JacoButton>

              <JacoButton
                tone="primary"
                onClick={() => setAddOpen(true)}
                disabled={!canAccess("settings")}
              >
                Добавить апи
              </JacoButton>
            </Stack>
          </Stack>
        </Grid>

        {connections?.length === 0 ? (
          <Grid size={12}>
            <Card>
              <CardContent>
                <Typography variant="body1">Нет записей</Typography>
              </CardContent>
            </Card>
          </Grid>
        ) : (
          connections.map((conn) => {
            const oauthNeeded = isOauthRequired(conn.status);
            const chipTone =
              { success: "success", warning: "warning", error: "danger", default: "neutral" }[
                statusColorMap[conn.status]
              ] || "neutral";

            return (
              <Grid
                size={{ xs: 12, md: 6, lg: 4 }}
                key={conn.id}
              >
                <Card>
                  <CardContent>
                    <Stack spacing={1.25}>
                      <Stack
                        direction="row"
                        sx={{
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                          gap: 2,
                        }}
                      >
                        <Box sx={{ minWidth: 0 }}>
                          <Typography
                            variant="h6"
                            noWrap
                            title={conn.title}
                          >
                            {conn.title || "—"}
                          </Typography>
                          <Typography
                            variant="body2"
                            sx={{ opacity: 0.7 }}
                            noWrap
                          >
                            {conn.name} • {conn.provider} • {conn.external_account_id || "—"}
                          </Typography>
                        </Box>

                        <JacoStatusChip
                          size="small"
                          label={conn.status}
                          tone={chipTone}
                        />
                      </Stack>

                      <Divider />

                      <Stack spacing={0.5}>
                        <Typography variant="body2">Валюта: {conn.currency || "—"}</Typography>
                        <Typography variant="body2">
                          Последнее изменение:{" "}
                          {conn.updated_at ? new Date(conn.updated_at).toLocaleString() : "—"}
                        </Typography>
                      </Stack>

                      <Stack
                        direction="row"
                        spacing={1}
                        useFlexGap
                        sx={{
                          flexWrap: "wrap",
                        }}
                      >
                        <JacoButton
                          size="small"
                          tone="secondary"
                          onClick={() => toggleStatus(conn)}
                          disabled={!canAccess("settings")}
                        >
                          {conn.status === "disabled" ? "Включить" : "Отключить"}
                        </JacoButton>

                        <JacoButton
                          size="small"
                          tone="secondary"
                          onClick={() => refreshTokens(conn)}
                          disabled={!canAccess("settings")}
                        >
                          Обновить токены
                        </JacoButton>

                        {oauthNeeded ? (
                          <JacoButton
                            size="small"
                            tone="primary"
                            onClick={() => authorize(conn)}
                            disabled={!canAccess("settings")}
                          >
                            Подключиться
                          </JacoButton>
                        ) : (
                          <JacoButton
                            size="small"
                            tone="secondary"
                            onClick={() => openSync(conn)}
                            disabled={!canAccess("settings")}
                          >
                            Обновить статистику
                          </JacoButton>
                        )}

                        <JacoButton
                          size="small"
                          tone="danger"
                          onClick={(event) => {
                            event.stopPropagation();
                            event.preventDefault();
                            setDeleteTarget(conn);
                          }}
                          disabled={!canAccess("settings")}
                        >
                          Удалить
                        </JacoButton>
                      </Stack>
                    </Stack>
                  </CardContent>
                </Card>
              </Grid>
            );
          })
        )}
      </Grid>
    </>
  );
}
