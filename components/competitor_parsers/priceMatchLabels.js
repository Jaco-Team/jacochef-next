export const decisionLabel = (decision) => {
  if (decision === "match") return "Возможный аналог";
  if (decision === "different") return "AI считает товары разными — проверьте вручную";
  return "Нужна проверка";
};

const gramsFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 4 });

export const portionLabel = (item, portion = item?.comparison_eligibility?.competitor_portion) => {
  if (!portion || portion.invalid || portion.grams == null) return item?.weight || "—";
  return [
    `${gramsFormat.format(portion.grams)} г`,
    portion.diameter_cm != null ? `${gramsFormat.format(portion.diameter_cm)} см` : null,
    portion.pieces != null ? `${portion.pieces} шт.` : null,
  ].filter(Boolean).join(" · ");
};
