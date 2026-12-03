(() => {
  const forms = { full: "Очная", evening: "Очно-заочная", distance: "Заочная" };
  const clean = text => text.toLowerCase().replace(/ё/g, "е").replace(/[^а-яa-z0-9]+/g, " ").trim();
  const common = new Set(["баллы", "балл", "проходной", "проходные", "на", "бюджет", "2026", "по", "в", "у", "сколько", "какой", "какие", "для"]);
  const entries = window.ADMISSION_RESULTS_2026.map(row => {
    const level = row.book === "mag" ? "Магистратура" : row.code.split(".")[1] === "05" ? "Специалитет" : "Бакалавриат";
    const context = level + " · " + forms[row.form] + " форма · Москва";
    const identity = row.book + "-" + row.form + "-" + row.code;
    const hint = row.direction && row.direction !== row.name ? row.direction + ". " : "";
    return {
      id: identity, title: row.name, label: row.code + " · " + row.name, context, score: row.score, code: row.code,
      answer: hint + "В отчёте приёмной комиссии указан проходной балл на бюджет по этой конкурсной группе. Это результат завершившегося конкурса.",
      links: [["Отчёт ПК 2026 · страница " + row.page, "docs/results-2026/" + row.book + ".pdf#page=" + row.page], ["Оригиналы отчётов на сайте", "https://mospolytech.ru/postupayushchim/priem-v-universitet/prohodnye-bally/"], ["К поиску по отчётам", "#scores/past"]],
      searchable: clean(row.code + " " + row.name + " " + row.direction + " " + level + " " + forms[row.form])
    };
  });
  const byId = new Map(entries.map(row => [row.id, row]));
  function search(query) {
    const cleaned = clean(query);
    const tokens = cleaned.split(" ").filter(word => word && !common.has(word));
    if (!tokens.length) return [];
    const code = query.match(/\b\d{2}(?:\.\d{2}){1,3}\b/);
    return entries.filter(row => (!code || row.code.startsWith(code[0])) && tokens.every(word => row.searchable.includes(word.length > 5 ? word.slice(0, -2) : word)));
  }
  window.SCORE_FINDER = { byId, search, total: entries.length };
})();
