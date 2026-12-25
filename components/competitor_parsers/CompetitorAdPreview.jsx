"use client";

import dayjs from "dayjs";
import { Box, Stack, Tooltip, Typography } from "@mui/material";
import { JacoSurface } from "@/design-system/shared/ui";

const clean = (value) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "");
const money = (offer) =>
  offer && offer.currency === "RUB" && Number.isFinite(offer.amount) && offer.amount > 0
    ? `${offer.is_from ? "от " : ""}${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(offer.amount)} ₽`
    : null;
const withoutUrls = (value) =>
  clean(value)
    .replace(/(?:https?:\/\/|\/\/)[^\s]+/gi, "")
    .replace(/(?:yabs|an|bs)\.yandex\.[^\s]+/gi, "")
    .trim();
const offerTitle = (value) =>
  withoutUrls(value)
    .split(/\s+В магазин(?:\s|$)|\s+Цена\s+\d/iu, 1)[0]
    .trim();
const safeDomain = (value) => {
  const candidate = clean(value);
  return /^(?:[a-zа-яё0-9-]+\.)+[a-zа-яё0-9-]+$/iu.test(candidate) ? candidate : "";
};
function displayAddress(ad) {
  const domain = safeDomain(ad.domain);
  const displayed = clean(ad.displayed_url);
  if (!displayed) return domain;
  // Only a readable same-domain path; never expose click URLs, query tokens or fragments.
  const candidate = displayed.replace(/^https?:\/\//i, "").split(/[?#]/, 1)[0];
  if (!domain || !candidate.toLowerCase().startsWith(domain.toLowerCase())) return domain;
  return candidate.slice(0, 150).replace(/\s*[›»]\s*/g, " › ");
}
function description(ad, links) {
  let body = clean(ad.text);
  const title = clean(ad.title);
  const domain = clean(ad.domain);
  const displayed = clean(ad.displayed_url);
  const promoIndex = body.indexOf("Промо");
  const prefix = promoIndex >= 0 ? body.slice(0, promoIndex) : "";
  if (
    promoIndex >= 0 &&
    promoIndex < 500 &&
    ((title && prefix.includes(title)) || (domain && prefix.includes(domain)) || promoIndex === 0)
  ) {
    body = body.slice(promoIndex + "Промо".length).replace(/^[\s·:—-]+/, "");
  } else {
    for (const prefix of [title, displayed, domain]) {
      if (prefix && body.startsWith(prefix))
        body = body.slice(prefix.length).replace(/^[\s·›»—:-]+/, "");
    }
  }
  if (links.length > 1) {
    const escape = (value) =>
      Array.from(value, (char) =>
        ".*+?^${}()|[]".includes(char) || char.charCodeAt(0) === 92
          ? String.fromCharCode(92) + char
          : char,
      ).join("");
    const sequence = new RegExp(links.map(escape).join("\\s*"), "u");
    const match = sequence.exec(body);
    if (match && match.index > 0)
      body = body.slice(0, match.index) + " " + body.slice(match.index + match[0].length);
  }
  const contact = body.search(
    /Контактная информация(?:\s|[·:])|Телефон\s*:?\s*(?:\+7|8)[\d\s(*ХхXx·—-]{5,}/iu,
  );
  if (contact >= 0) body = body.slice(0, contact).trim();
  for (const label of [...links].reverse()) {
    if (label && body.endsWith(label))
      body = body.slice(0, -label.length).replace(/[\s·›»—:;-]+$/, "");
  }
  return withoutUrls(body);
}

export default function CompetitorAdPreview({ ad }) {
  if (!ad) return null;
  const links = (Array.isArray(ad.sitelinks) ? ad.sitelinks : [])
    .map((link) => withoutUrls(typeof link === "string" ? link : link?.title))
    .filter(Boolean);
  const callouts = (Array.isArray(ad.callouts) ? ad.callouts : [])
    .filter((item) => typeof item === "string")
    .map(withoutUrls)
    .filter(Boolean);
  const offers = (Array.isArray(ad.advertised_offers) ? ad.advertised_offers : []).filter((offer) =>
    money(offer),
  );
  const scalarPrice = money(ad.advertised_price) || (offers.length === 1 ? money(offers[0]) : null);
  const gallery = offers.length > 1 || offers.some((offer) => offer.source === "product_gallery");
  const body = gallery ? "" : description(ad, links);
  const observedAt =
    ad.collected_at && dayjs(ad.collected_at).isValid()
      ? new Intl.DateTimeFormat("ru-RU", {
          timeZone: "UTC",
          dateStyle: "short",
          timeStyle: "short",
        }).format(new Date(ad.collected_at))
      : "—";
  return (
    <Stack spacing={2}>
      <Typography
        variant="caption"
        color="text.secondary"
      >
        {observedAt} UTC ·{" "}
        <Tooltip title="Регион, выбранный для поискового запроса; не адрес рекламодателя.">
          <Box component="span">{clean(ad.region_name)}</Box>
        </Tooltip>{" "}
        · {ad.device === "mobile" ? "Телефон" : "Компьютер"}
      </Typography>
      <JacoSurface sx={{ p: { xs: 2, sm: 3 } }}>
        <Stack spacing={1.25}>
          <Typography
            variant="h6"
            sx={{ color: "info.dark", lineHeight: 1.35, overflowWrap: "anywhere" }}
          >
            {withoutUrls(ad.title) || "Объявление"}
          </Typography>
          <Typography
            variant="body2"
            sx={{ color: "success.dark", overflowWrap: "anywhere" }}
          >
            {displayAddress(ad)}
            <Box
              component="span"
              sx={{ color: "text.secondary", ml: 1 }}
            >
              Промо
            </Box>
          </Typography>
          {body && (
            <Typography
              variant="body1"
              sx={{ lineHeight: 1.6, overflowWrap: "anywhere" }}
            >
              {body}
            </Typography>
          )}
          {scalarPrice && (
            <Typography
              variant="h5"
              sx={{ fontWeight: 700 }}
            >
              {scalarPrice}
            </Typography>
          )}
          {callouts.length > 0 && (
            <Typography
              variant="body2"
              color="text.secondary"
            >
              {callouts.join(" · ")}
            </Typography>
          )}
          {!gallery && links.length > 0 && (
            <Stack
              direction="row"
              sx={{ flexWrap: "wrap", gap: 1.5 }}
            >
              {links.map((label, index) => (
                <Typography
                  key={index}
                  variant="body2"
                  sx={{ color: "info.dark", overflowWrap: "anywhere" }}
                >
                  {label}
                </Typography>
              ))}
            </Stack>
          )}
        </Stack>
      </JacoSurface>
      {offers.length > 1 && (
        <Stack spacing={1}>
          <Typography variant="subtitle2">Предложения в объявлении</Typography>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" },
              gap: 1,
            }}
          >
            {offers.map((offer, index) => (
              <JacoSurface
                key={index}
                sx={{ p: 2 }}
              >
                <Stack spacing={0.75}>
                  <Typography
                    variant="body2"
                    sx={{ overflowWrap: "anywhere" }}
                  >
                    {offerTitle(offer.title) || "Предложение"}
                  </Typography>
                  <Typography
                    variant="h6"
                    sx={{ fontWeight: 700 }}
                  >
                    {money(offer)}
                  </Typography>
                  {safeDomain(offer.domain) && (
                    <Typography
                      variant="caption"
                      color="text.secondary"
                    >
                      {safeDomain(offer.domain)}
                    </Typography>
                  )}
                </Stack>
              </JacoSurface>
            ))}
          </Box>
        </Stack>
      )}
    </Stack>
  );
}
