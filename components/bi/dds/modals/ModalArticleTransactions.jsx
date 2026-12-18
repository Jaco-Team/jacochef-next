"use client";

import { JacoAutocomplete, JacoButton } from "@/design-system/shared/ui";

import {
  Box,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { useState } from "react";
import useDDSStore from "../useDDSStore";
import DDSModal from "./DDSModal";
import { useDDSConfirm } from "../useDDSConfirm";

import { formatRUR } from "@/src/helpers/utils/i18n";
import useApi from "@/src/hooks/useApi";

// confirmation timer for mass change, seconds
const MASS_DELAY = 3;

export default function ModalArticleTransactions({ onClose, showAlert }) {
  const [articles, selectedTx = [], isModalArticleTxOpen, module] = useDDSStore((s) => [
    s.articles,
    s.selectedTx,
    s.isModalArticleTxOpen,
    s.module,
  ]);
  const setState = useDDSStore.setState;
  const { api_laravel } = useApi(module);
  const [selectedArticle, setSelectedArticle] = useState(null);
  const { withConfirm, ConfirmDialog } = useDDSConfirm();

  const updateTransactions = async (payload) => {
    try {
      setState({ is_load: true });
      const res = await api_laravel("update_transactions", payload);
      if (!res?.st) {
        throw new Error(res?.text || "Ошибка сервера");
      }
      showAlert(
        // res?.text ||
        `Успешно обновлено: ${selectedTx.length}`,
        true,
      );
    } catch (e) {
      showAlert(e?.message || "Ошибка обновления транзакций");
    } finally {
      setState({ is_load: false });
    }
  };

  const assignArticleToTransactions = async () => {
    const payload = {
      ids: selectedTx
        // .filter((t) => !t.is_order)
        .map((t) => t.id),
      data: { article_id: selectedArticle.id },
    };
    await updateTransactions(payload);
    setState({
      refreshToken: Date.now(),
      statsRefreshToken: Date.now(),
      page: 1,
      selectedTx: null,
    });
  };

  const close = () => {
    setState({ isModalArticleTxOpen: false, selectedTx: null });
    onClose?.();
  };

  return (
    <>
      <DDSModal
        open={isModalArticleTxOpen}
        onClose={close}
        maxWidth="md"
        title="Присвоить статью ДДС"
      >
        <Paper variant="outlined">
          <Box
            sx={{
              p: 2,
              display: "flex",
              flexDirection: "column",
              gap: 2,
            }}
          >
            <Box>
              <Typography
                sx={{
                  fontWeight: 500,
                }}
              >
                Назначить статью:
              </Typography>
              <JacoAutocomplete
                data={articles}
                value={selectedArticle}
                func={(_, v) => setSelectedArticle(v)}
                disableCloseOnSelect={false}
              />
            </Box>

            <Typography
              sx={{
                fontWeight: 500,
              }}
            >
              Для транзакций:
            </Typography>
            <TableContainer
              component={Paper}
              variant="outlined"
            >
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Дата</TableCell>
                    <TableCell>Поступление</TableCell>
                    <TableCell>Списание</TableCell>
                    <TableCell>Контрагент</TableCell>
                    <TableCell>Назначение</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {selectedTx
                    // ?.filter((t) => !t.is_order)
                    ?.map((tx) => {
                      const isIncome = tx.type === "income";
                      const isExpense = tx.type === "expense";
                      const amountFormatted = formatRUR(tx.amount);
                      return (
                        <TableRow
                          key={tx.id}
                          hover
                        >
                          <TableCell>{tx.date || "—"}</TableCell>
                          <TableCell sx={{ color: "success.main" }}>
                            {isIncome ? amountFormatted : "—"}
                          </TableCell>
                          <TableCell sx={{ color: "secondary.main" }}>
                            {isExpense ? amountFormatted : "—"}
                          </TableCell>
                          <TableCell>{tx.contractor}</TableCell>
                          <TableCell>{tx.naznachenie_platezha || "—"}</TableCell>
                        </TableRow>
                      );
                    })}
                </TableBody>
              </Table>
            </TableContainer>

            <JacoButton
              variant="contained"
              disabled={!selectedArticle}
              onClick={withConfirm(
                () => {
                  // console.log(selectedArticle);
                  if (selectedArticle?.id) {
                    assignArticleToTransactions(selectedArticle.id);
                    close();
                  }
                },
                `Подтвердите назначение статьи «${selectedArticle?.name ?? "—"}» для ${selectedTx?.length} транзакций`,
                selectedTx?.length > 1 ? MASS_DELAY : null,
              )}
            >
              Назначить
            </JacoButton>
          </Box>
        </Paper>
      </DDSModal>
      <ConfirmDialog />
    </>
  );
}
