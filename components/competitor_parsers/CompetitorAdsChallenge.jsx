"use client";

import { useEffect, useRef, useState } from "react";
import { Box, Stack, Typography } from "@mui/material";
import { JacoAlert, JacoButton, JacoModal, JacoTextInput } from "@/design-system/shared/ui";

const ACTIVE = ["starting", "awaiting_human", "ready"];
const LABELS = {
  starting: "Браузер запускается",
  awaiting_human: "Требуется действие человека",
  ready: "Можно продолжить сбор",
  completed: "Сбор завершён",
  error: "Ошибка сессии",
};
const failure = (error) =>
  error?.response?.data?.message ||
  error?.response?.data?.text ||
  error?.message ||
  "Сборщик недоступен";

export default function CompetitorAdsChallenge({
  api,
  onError,
  session: initialSession,
  onClose,
  onCompleted,
}) {
  const [session, setSession] = useState(initialSession);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [input, setInput] = useState("");
  const [message, setMessage] = useState("");
  const [now, setNow] = useState(Date.now());
  const refs = useRef({ api, onError, onClose, onCompleted });
  refs.current = { api, onError, onClose, onCompleted };
  const current = useRef(initialSession);
  const mounted = useRef(false);
  const locked = useRef(false);
  const closing = useRef(false);
  const controller = useRef(null);
  const polling = useRef(null);
  const gesture = useRef(null);
  const cleanupTimer = useRef(null);
  const [pollStopped, setPollStopped] = useState(false);
  const [pollTick, setPollTick] = useState(0);
  const expires = Date.parse(session.expires_at);
  const remaining = Number.isFinite(expires) ? Math.max(0, Math.ceil((expires - now) / 1000)) : 0;
  const active = ACTIVE.includes(session.status) && remaining > 0;
  const interactive = active && session.status === "awaiting_human" && !busy;
  const canResume = active && ["awaiting_human", "ready"].includes(session.status) && !busy;

  useEffect(() => {
    mounted.current = true;
    clearTimeout(cleanupTimer.current);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      mounted.current = false;
      clearInterval(clock);
      controller.current?.abort();
      polling.current?.abort();
      gesture.current = null;
      cleanupTimer.current = setTimeout(() => {
        if (!closing.current && ACTIVE.includes(current.current.status)) {
          refs.current
            .api("cancel_ads_challenge", { session_id: current.current.id })
            .catch(() => {});
        }
      }, 0);
    };
  }, []);

  const request = async (method, payload = {}, background = false) => {
    if (closing.current || !mounted.current || locked.current) return;
    if (background && polling.current) return;
    const abort = new AbortController();
    if (background) polling.current = abort;
    else {
      polling.current?.abort();
      polling.current = null;
      locked.current = true;
      controller.current = abort;
      setBusy(true);
      setSaving(method === "resume_ads_challenge");
    }
    try {
      const res = await refs.current.api(
        method,
        { session_id: current.current.id, ...payload },
        { signal: abort.signal },
      );
      if (!mounted.current || closing.current || abort.signal.aborted) return;
      if (!res?.st || !res.session || res.session.id !== current.current.id)
        throw new Error(res?.message || res?.text || "Сборщик недоступен");
      const imported = method === "resume_ads_challenge" && res.imported != null;
      const awaitingImport = res.session.status === "completed" && !imported;
      const next = {
        ...res.session,
        image: res.session.image || current.current.image,
        status: awaitingImport ? "ready" : res.session.status,
      };
      current.current = next;
      setSession(next);
      setMessage(
        next.status === "awaiting_human" && next.error_code === "captcha_not_solved"
          ? "Проверка ещё не завершена"
          : "",
      );
      if (awaitingImport) setPollStopped(true);
      if (next.status === "error") {
        setMessage(next.error_code || "Ошибка сессии");
        refs.current.onError?.(next.error_code || "Ошибка сессии");
      }
      if (next.status === "completed" && imported) {
        closing.current = true;
        refs.current.onCompleted?.(res.imported);
      }
      return res;
    } catch (error) {
      if (mounted.current && !closing.current && !abort.signal.aborted) {
        setMessage(failure(error));
        setPollStopped(true);
        refs.current.onError?.(failure(error));
      }
    } finally {
      if (background) {
        if (polling.current === abort) polling.current = null;
      } else {
        locked.current = false;
        if (controller.current === abort) controller.current = null;
        if (mounted.current && !closing.current) {
          setBusy(false);
          setSaving(false);
        }
      }
    }
  };

  useEffect(() => {
    if (!active || busy || pollStopped) return;
    const timer = setTimeout(() => {
      if (!gesture.current) request("get_ads_challenge", {}, true);
      else setPollTick((value) => value + 1);
    }, 1500);
    return () => clearTimeout(timer);
  }, [active, busy, pollStopped, session, pollTick]);

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    controller.current?.abort();
    polling.current?.abort();
    gesture.current = null;
    if (ACTIVE.includes(current.current.status)) {
      refs.current
        .api("cancel_ads_challenge", { session_id: current.current.id })
        .catch((error) => refs.current.onError?.(failure(error)));
    }
    refs.current.onClose?.();
  };
  const point = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const viewport = current.current.viewport;
    if (!rect.width || !rect.height || !viewport?.width || !viewport?.height) return null;
    return {
      x: Math.max(
        0,
        Math.min(
          viewport.width - 1,
          Math.round(((event.clientX - rect.left) * viewport.width) / rect.width),
        ),
      ),
      y: Math.max(
        0,
        Math.min(
          viewport.height - 1,
          Math.round(((event.clientY - rect.top) * viewport.height) / rect.height),
        ),
      ),
    };
  };
  const pointerDown = (event) => {
    if (!interactive || locked.current || gesture.current || event.button !== 0) return;
    polling.current?.abort();
    polling.current = null;
    const position = point(event);
    if (!position) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = {
      ...position,
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
    };
  };
  const pointerUp = (event) => {
    const from = gesture.current;
    if (!from || from.pointerId !== event.pointerId) return;
    gesture.current = null;
    const to = point(event);
    if (!to || !interactive) return;
    const drag = Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY) > 5;
    request(
      "act_ads_challenge",
      drag
        ? { action: "drag", x: from.x, y: from.y, to_x: to.x, to_y: to.y }
        : { action: "click", x: from.x, y: from.y },
    );
  };
  const sendText = async (event) => {
    event.preventDefault();
    if (!input.trim() || input.length > 200 || !interactive || locked.current) return;
    const res = await request("act_ads_challenge", { action: "type", text: input });
    if (res) setInput("");
  };

  return (
    <JacoModal
      open
      onClose={close}
      title="Самостоятельный сбор рекламы"
      maxWidth="lg"
      actions={
        <>
          <JacoButton
            tone="secondary"
            onClick={close}
          >
            Закрыть
          </JacoButton>
          <JacoButton
            loading={saving}
            disabled={!canResume}
            onClick={() => request("resume_ads_challenge")}
          >
            {session.status === "ready" ? "Сохранить объявления" : "Продолжить сбор"}
          </JacoButton>
        </>
      }
    >
      <Stack spacing={1.5}>
        <Typography variant="body2">
          {session.query} · {session.region_id === 51 ? "Самара" : "Тольятти"} ·{" "}
          {session.device === "mobile" ? "Телефон" : "Компьютер"}
        </Typography>
        <Typography
          variant="body2"
          aria-live="polite"
        >
          {LABELS[session.status] || session.status} ·{" "}
          {remaining > 0
            ? `Осталось ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`
            : "Время сессии истекло"}
        </Typography>
        <Typography
          variant="body2"
          color="text.secondary"
        >
          {session.status === "ready"
            ? "Страница готова. Нажмите «Сохранить объявления»."
            : "Решите CAPTCHA на снимке, затем продолжите сбор."}
        </Typography>
        {message && <JacoAlert severity="error">{message}</JacoAlert>}
        {active && (
          <JacoButton
            compact
            tone="secondary"
            disabled={busy}
            onClick={() => {
              setPollStopped(false);
              request("get_ads_challenge");
            }}
          >
            Обновить снимок
          </JacoButton>
        )}
        {session.image ? (
          <Box
            component="img"
            src={`data:image/jpeg;base64,${session.image}`}
            alt="Текущий снимок удалённого браузера: управляйте мышью или касанием"
            draggable={false}
            onPointerDown={pointerDown}
            onPointerUp={pointerUp}
            onPointerCancel={() => {
              gesture.current = null;
            }}
            onLostPointerCapture={() => {
              gesture.current = null;
            }}
            sx={{
              display: "block",
              width: "100%",
              height: "auto",
              touchAction: "none",
              userSelect: "none",
              cursor: interactive ? "crosshair" : busy ? "wait" : "default",
            }}
          />
        ) : (
          <Typography variant="body2">
            {active
              ? "Ожидание снимка браузера…"
              : "Снимок недоступен. Для новой попытки откройте сборщик заново."}
          </Typography>
        )}
        <Stack
          component="form"
          direction={{ xs: "column", sm: "row" }}
          spacing={1}
          onSubmit={sendText}
        >
          <JacoTextInput
            label="Текст для выбранного поля в браузере"
            value={input}
            disabled={!interactive}
            slotProps={{ htmlInput: { maxLength: 200 } }}
            onChange={(event) => setInput(event.target.value)}
          />
          <JacoButton
            type="submit"
            tone="secondary"
            disabled={!interactive || !input.trim() || input.length > 200}
          >
            Ввести текст
          </JacoButton>
        </Stack>
        <Stack
          direction="row"
          sx={{ flexWrap: "wrap", gap: 1 }}
        >
          {["Enter", "Tab", "Backspace"].map((key) => (
            <JacoButton
              key={key}
              compact
              tone="secondary"
              disabled={!interactive}
              onClick={() => request("act_ads_challenge", { action: "key", key })}
            >
              {key}
            </JacoButton>
          ))}
          <JacoButton
            compact
            tone="secondary"
            disabled={!interactive}
            onClick={() => request("act_ads_challenge", { action: "scroll", delta_y: -400 })}
          >
            Прокрутить вверх
          </JacoButton>
          <JacoButton
            compact
            tone="secondary"
            disabled={!interactive}
            onClick={() => request("act_ads_challenge", { action: "scroll", delta_y: 400 })}
          >
            Прокрутить вниз
          </JacoButton>
        </Stack>
      </Stack>
    </JacoModal>
  );
}
