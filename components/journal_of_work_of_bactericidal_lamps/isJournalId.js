export default function isJournalId(value) {
  return (
    (typeof value === "number" || typeof value === "string") &&
    /^\d+$/.test(value) &&
    Number(value) > 0 &&
    Number(value) <= 2147483647
  );
}
