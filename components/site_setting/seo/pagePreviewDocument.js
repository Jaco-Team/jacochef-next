import { pagePreviewStyles } from "./pagePreviewStyles";

export const pagePreviewDocument = `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="referrer" content="no-referrer">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; img-src https: data: blob:">
  <title>Предпросмотр страницы</title>
  <style>${pagePreviewStyles}</style>
</head>
<body></body>
</html>`;

const catalogLayout = { id: "catalog", name: "Блок каталога" };
const infoLayout = { id: "info", name: "Информация" };
const articleLayouts = new Map([
  ["/", { id: "city", name: "Выбор города" }],
  ["jobs", { id: "jobs", name: "Вакансии" }],
  ["legal", { id: "legal", name: "Юридическая информация" }],
  ["muzyka_v_kafe", infoLayout],
  ["beskontaktnyy_dostup", infoLayout],
  ["sroki_godnosti_i_usloviia_hraneniia_gotovyh_bliud", { id: "storage", name: "Условия хранения" }],
]);

export function getAlternateLayout(item) {
  if (!item) return null;
  const link = String(item.link ?? "").trim().toLowerCase();
  if ((!link && !item.isNew) || link === "menu" || link === "rolly" || Number(item.category_id) > 0) {
    return catalogLayout;
  }
  return articleLayouts.get(link) ?? null;
}

const textTags = new Set(
  ("a abbr address article b bdi bdo blockquote br caption cite code col colgroup dd del div dl dt " +
    "em figcaption figure font h1 h2 h3 h4 h5 h6 hr i img ins kbd li mark ol p pre q s section small " +
    "span strong sub sup table tbody td tfoot th thead tr u ul wbr").split(" "),
);
const textAttributes = new Set(
  ("align alt border cellpadding cellspacing color colspan dir face height rowspan scope size " +
    "start title type valign width").split(" "),
);
const textStyles = new Set(
  ("background-color color height letter-spacing line-height list-style-type text-align " +
    "text-decoration text-decoration-line text-indent text-transform vertical-align white-space " +
    "width max-width").split(" "),
);

function imageSource(value) {
  try {
    const url = new URL(value, "https://jacofood.ru/");
    if (["https:", "blob:"].includes(url.protocol) || url.href.startsWith("data:image/")) {
      return url.href;
    }
  } catch {
    // Некорректный адрес картинки не должен прерывать предпросмотр.
  }
  return null;
}

function previewContent(doc, html) {
  // Разбираем HTML в инертном шаблоне и переносим только статическое оформление.
  const template = doc.createElement("template");
  template.innerHTML = html;
  for (const node of template.content.querySelectorAll("*")) {
    if (node.namespaceURI !== "http://www.w3.org/1999/xhtml" || !textTags.has(node.localName)) {
      node.remove();
      continue;
    }
    const src = node.localName === "img" && node.getAttribute("src");
    const style = node.style;
    for (const name of node.getAttributeNames()) {
      if (name !== "style" && !textAttributes.has(name)) node.removeAttribute(name);
    }
    for (const name of Array.from(style)) {
      if (!textStyles.has(name) && !/^(font|margin|padding|border(?!-image))(-|$)/.test(name)) {
        style.removeProperty(name);
      }
    }
    const source = src && imageSource(src);
    if (source) node.src = source;
  }
  return template.content;
}

function enableExpand(doc, content, button) {
  const view = doc.defaultView;
  const controller = new view.AbortController();
  const { signal } = controller;
  let expanded = false;

  function setExpanded(value) {
    expanded = value;
    const state = expanded || button.hidden ? "isExpanded" : "isCollapsed";
    content.className = `homePreFooterText__content ${state}`;
    button.classList.toggle("isExpanded", expanded);
    button.setAttribute("aria-expanded", String(expanded));
    button.textContent = expanded ? "Свернуть" : "Подробнее";
  }

  function measure() {
    content.className = "homePreFooterText__content isCollapsed";
    button.hidden = content.scrollHeight <= content.clientHeight + 1;
    setExpanded(!button.hidden && expanded);
  }

  view.addEventListener("resize", measure, { signal });
  content.addEventListener("load", measure, { signal, capture: true });
  button.addEventListener("click", () => setExpanded(!expanded), { signal });
  measure();
  return () => controller.abort();
}

export function renderPagePreview(doc, item, layout = "article") {
  const catalog = layout === "catalog";
  const title = String(item?.page_h ?? "").trim();
  const content = doc.createElement("div");
  content.append(previewContent(doc, item?.content ?? ""));
  const hasContent = Boolean(
    content.textContent.trim() || (!catalog && content.querySelector("img, hr, table")),
  );

  const main = doc.createElement("main");
  main.className = catalog ? "catalog" : "article";
  if (!catalog && getAlternateLayout(item)?.id === layout) {
    main.classList.add(layout);
    if (layout === "storage") main.classList.add("info");
  }
  doc.documentElement.scrollTop = 0;
  doc.documentElement.scrollLeft = 0;
  doc.body.replaceChildren(main);
  if (!title && !hasContent) {
    const hint = doc.createElement("p");
    hint.className = "empty";
    hint.textContent = "Добавьте заголовок или текст для предпросмотра";
    doc.body.replaceChildren(hint);
    return;
  }
  if (title) {
    const heading = doc.createElement("h1");
    if (catalog) heading.className = "homeDeliveryTitle";
    heading.textContent = title;
    main.append(heading);
  }
  if (!hasContent) return;
  if (!catalog) {
    content.className = "content";
    main.append(content);
    return;
  }

  const block = doc.createElement("div");
  block.className = "homePreFooterText";
  const button = doc.createElement("button");
  button.type = "button";
  button.className = "homePreFooterText__toggle";
  block.append(content, button);
  main.append(block);
  return enableExpand(doc, content, button);
}
