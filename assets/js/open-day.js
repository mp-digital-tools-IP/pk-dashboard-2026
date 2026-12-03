(() => {
  const data = window.OPEN_DAY;
  const $ = (id) => document.getElementById(id);
  const esc = (value) => String(value).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const topics = new Map(data.topics.map(topic => [topic.id, topic]));
  const icons = {
    doc: '<path d="M7 3.5h6l4 4V20H7a2 2 0 0 1-2-2V5.5a2 2 0 0 1 2-2Z"/><path d="M13 3.5V8h4M8 12h8M8 15h8"/>',
    chat: '<path d="M4 5h16v11H10l-6 4V5Z"/><path d="M7 9h10M7 12h6"/>',
    map: '<path d="m4 6 5-2 6 2 5-2v14l-5 2-6-2-5 2V6Z"/><path d="M9 4v14M15 6v14"/>',
    book: '<path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H20v15H8a3 3 0 0 0-3 3V5.5Z"/><path d="M5 18V5.5M8 18h12"/>',
    exam: '<path d="M8 4h9a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2V7a3 3 0 0 1 3-3Z"/><path d="M8 8h7M8 12h8M8 16h5"/>',
    layers: '<path d="m12 3 8 4-8 4-8-4 8-4Z"/><path d="m4 12 8 4 8-4M4 17l8 4 8-4"/>',
    award: '<circle cx="12" cy="9" r="5.5"/><path d="m9.5 14-1 6 3.5-2 3.5 2-1-6"/>'
  };
  const icon = topic => '<span aria-hidden="true" class="icon ' + topic.color + '"><svg viewBox="0 0 24 24">' + icons[topic.icon] + '</svg></span>';
  const arrow = '<span class="tile-arrow" aria-hidden="true">→</span>';
  const hash = (topic, item) => "#" + topic.id + (item ? "/" + item.id : "");
  const dateFormatter = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "Europe/Moscow" });
  const calendarDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Moscow", year: "numeric", month: "2-digit", day: "2-digit" });
  let shownDay;
  const eventHistory = new Map();
  let activeTopic;
  let activeItem;
  let restoreFocus;
  let homeY = 0;
  let activeSearch = "";
  let scoreQuery = "";

  function updateMeetings() {
    const today = calendarDay.format(new Date());
    if (shownDay === today) return false;
    shownDay = today;
    const meetings = data.meetings.filter(meeting => meeting.day >= today);
    const next = meetings[0];
    const label = meeting => dateFormatter.format(new Date(meeting.day + "T12:00:00+03:00")) + " · " + meeting.time + " мск";
    const card = $("eventCard");
    card.innerHTML = next
      ? '<p class="eyebrow">' + (next.day === today ? "Сегодня" : "Ближайшая встреча") + ' · ' + esc(next.format) + '</p><h2 class="event-date">' + esc(label(next)) + '</h2><p class="event-place">' + esc(next.place) + '</p><a class="event-go" href="#events/meeting-' + next.day + '">Программа дня <span aria-hidden="true">→</span></a>'
      : '<p class="eyebrow">Дни открытых дверей</p><h2 class="event-date">Календарь встреч</h2><p class="event-place">Очные и онлайн-мероприятия</p><a class="event-go" href="#events/calendar">Смотреть даты →</a>';
    const eventTopic = topics.get("events");
    eventTopic.items = eventTopic.items.filter(item => !item.id.startsWith("meeting-"));
    for (const meeting of data.meetings) {
      const current = meeting.day >= today;
      const links = current ? [[meeting.format + " · регистрация", meeting.registration]] : [];
      if (meeting.announcement) links.push(["Программа встречи на сайте", meeting.announcement]);
      links.push(["Все дни открытых дверей", data.calendarUrl]);
      const item = { id: "meeting-" + meeting.day, title: label(meeting) + " · " + meeting.format,
        answer: (current ? "" : "Встреча прошла. ") + meeting.place + ". " + meeting.description, keywords: "сегодня встреча дата программа регистрация расписание", links };
      eventHistory.set(item.id, item);
    }
    eventTopic.items.unshift(...meetings.map(meeting => eventHistory.get("meeting-" + meeting.day)));
    return true;
  }

  function showTiles() {
    $("tiles").innerHTML = data.topics.filter(topic => !["contacts", "consultant"].includes(topic.id)).map(topic =>
      '<a class="tile" href="' + hash(topic) + '"><span class="tile-head">' + icon(topic) + arrow + '</span><strong>' + esc(topic.title) + '</strong><small>' + esc(topic.note) + '</small></a>'
    ).join("");
  }

  const normalize = s => s.toLowerCase().replace(/ё/g, "е").replace(/[^а-яa-z0-9]+/g, " ").trim();
  function findAnswers(query) {
    const stopWords = new Set(["как", "где", "что", "для", "мне", "есть", "ли", "на", "и", "в", "по", "какой", "какие", "сколько"]);
    const raw = normalize(query).split(" ").filter(Boolean);
    const terms = raw.filter(word => !stopWords.has(word));
    const tokens = (terms.length ? terms : raw).map(word => word.length > 5 ? word.slice(0, -2) : word);
    if (!tokens.length) return [];
    const matches = [];
    for (const topic of data.topics) {
      for (const item of topic.items) {
        const name = normalize(item.title + " " + item.keywords + " " + item.links.map(link => link[0]).join(" "));
        const title = normalize(topic.title);
        const body = normalize(item.answer);
        const weights = tokens.map(word => name.includes(word) ? 5 : title.includes(word) ? 3 : body.includes(word) ? 1 : 0);
        if (weights.every(Boolean)) matches.push({ topic, item, score: weights.reduce((sum, n) => sum + n, 0) });
      }
    }
    return matches.sort((a, b) => b.score - a.score);
  }

  function scoreLink(row) {
    return '<a class="result" href="#scores/' + row.id + '"><span><strong>' + esc(row.label) + '</strong><small>' + esc(row.context) + ' · бюджет 2026</small></span><b class="score-number">' + row.score + '</b></a>';
  }

  function renderScoreSearch() {
    const input = $("scoreSearch");
    scoreQuery = input.value;
    const query = scoreQuery.trim();
    const matches = query ? window.SCORE_FINDER.search(query) : [];
    $("scoreCount").textContent = query ? "Найдено строк: " + matches.length : "Поиск по " + window.SCORE_FINDER.total + " строкам с опубликованным проходным баллом.";
    $("scoreMatches").innerHTML = matches.map(scoreLink).join("");
  }

  function renderSearch() {
    const query = $("find").value.trim();
    activeSearch = query;
    $("clear").hidden = !query;
    $("tiles").hidden = Boolean(query);
    const matches = query ? findAnswers(query) : [];
    const scores = query ? window.SCORE_FINDER.search(query) : [];
    $("count").textContent = query ? "Найдено ответов: " + (matches.length + scores.length) : "";
    $("results").innerHTML = !query ? "" : matches.length || scores.length ? matches.map(({ topic, item }) =>
      '<a class="result" href="' + hash(topic, item) + '"><span><strong>' + esc(item.title) + '</strong><small>' + esc(topic.title) + '</small></span>' + arrow + '</a>'
    ).join("") + scores.map(scoreLink).join("") : '<div class="empty"><strong>Совпадений нет.</strong><p>Попробуйте название направления или короткий вопрос. Все образовательные программы доступны в каталоге университета.</p><a class="text-link" href="' + data.catalogueUrl + '">Открыть каталог программ →</a></div>';
  }

  function showDetail(topic, item) {
    const score = item.score !== undefined;
    const navId = score ? "past" : item.id;
    const lookup = topic.id === "scores" && item.id === "past";
    const lookupBox = lookup ? '<div class="score-lookup"><label for="scoreSearch">Найти проходной балл на бюджет в Москве</label><input id="scoreSearch" type="search" placeholder="Например, биотехнология или 09.03.03"><small id="scoreCount" role="status"></small><div id="scoreMatches"></div></div>' : "";
    const scoreBox = score ? '<div class="score-box"><span>' + esc(item.label.split(" · ")[0]) + ' · ' + esc(item.context) + '</span><strong>' + item.score + '</strong><span>Проходной балл на бюджет · 2026</span></div>' : "";
    const links = item.links.map(([label, url]) => '<a href="' + esc(url) + '"><span>' + esc(label) + '</span><span aria-hidden="true">' + (url.startsWith("#") ? "→" : "↗") + '</span></a>').join("");
    const questions = topic.items.map(q => '<a href="' + hash(topic, q) + '"' + (q.id === navId ? ' aria-current="page"' : "") + '>' + esc(q.title) + '</a>').join("");
    const options = topic.items.map(q => '<option value="' + hash(topic, q) + '"' + (q.id === navId ? " selected" : "") + '>' + esc(q.title) + '</option>').join("");
    $("detail").innerHTML = '<a class="back" href="#home">← К темам консультаций</a><div class="detail-heading">' + icon(topic) + '<h1>' + esc(topic.title) + '</h1></div>' +
      '<div class="detail-grid"><nav class="question-nav" aria-label="Вопросы по теме"><h2>Вопросы по теме</h2>' + questions + '</nav><div>' +
      (topic.items.length > 1 ? '<div class="question-picker"><label for="question">Вопрос по теме</label><select id="question">' + options + '</select></div>' : '') +
      '<article class="answer"><h2 id="answerTitle" tabindex="-1">' + esc(item.title) + '</h2>' + scoreBox + '<p>' + esc(item.answer) + '</p>' + lookupBox + '<div class="answer-links">' + links +
      '</div><div class="answer-meta"><span>Проверено ' + data.verified + '</span><button type="button" data-share>Передать ответ на телефон ↗</button></div></article>' +
      '<aside class="advice"><h2>Вопрос для беседы</h2><p>' + esc(topic.prompt) + '</p></aside></div></div>';
    if (lookup) {
      $("scoreSearch").value = scoreQuery;
      $("scoreSearch").addEventListener("input", renderScoreSearch);
      renderScoreSearch();
    }
    $("question")?.addEventListener("change", event => { location.hash = event.target.value; });
    document.title = item.title + " | Московский Политех";
  }

  function route(initial = false) {
    if (location.hash === "#main" && !initial) return;
    const [topicId, itemId] = location.hash.slice(1).split("/");
    const topic = topics.get(topicId);
    const result = topicId === "scores" ? window.SCORE_FINDER.byId.get(itemId) : topicId === "events" && eventHistory.get(itemId);
    const item = topic && (result || topic.items.find(q => q.id === itemId) || topic.items[0]);
    const oldTopic = activeTopic;
    activeTopic = topic;
    activeItem = item;
    $("homeView").hidden = Boolean(topic);
    $("detail").hidden = !topic;
    if (topic) {
      showDetail(topic, item);
      if (!initial) {
        const target = oldTopic?.id === topic.id ? $("answerTitle") : $("main");
        target.focus({ preventScroll: true });
      }
      window.scrollTo(0, 0);
    } else {
      document.title = "Навигатор дня открытых дверей | Московский Политех";
      if (!initial && oldTopic) {
        const element = restoreFocus && restoreFocus.isConnected ? restoreFocus : $("find");
        element.focus({ preventScroll: true });
        window.scrollTo(0, homeY);
      }
    }
  }

  function share() {
    const address = data.publicUrl + (activeTopic ? hash(activeTopic, activeItem) : "");
    $("shareDesc").textContent = activeItem?.title || "Навигатор дня открытых дверей";
    $("shareLink").value = address;
    $("copyNote").textContent = "";
    const qr = qrcode(0, "M");
    qr.addData(address);
    qr.make();
    $("qr").innerHTML = qr.createSvgTag({ cellSize: 5, margin: 20, scalable: true, alt: "QR-код для перехода к этой странице" });
    $("shareBox").showModal();
  }
  $("copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("shareLink").value);
      $("copyNote").textContent = "Ссылка скопирована";
    } catch {
      $("shareLink").focus();
      $("shareLink").select();
      $("copyNote").textContent = "Выделенная ссылка готова к копированию.";
    }
  });
  document.addEventListener("click", event => {
    if (event.target.closest("[data-share]")) share();
    const link = event.target.closest("a");
    if (link?.classList.contains("brand")) {
      $("find").value = "";
      scoreQuery = "";
      renderSearch();
      homeY = 0;
      restoreFocus = link;
      window.scrollTo(0, 0);
      return;
    }
    if (!activeTopic && link?.getAttribute("href")?.startsWith("#") && link.hash !== "#main") {
      restoreFocus = link;
      homeY = window.scrollY;
    }
  });
  $("find").addEventListener("input", renderSearch);
  $("clear").addEventListener("click", () => { $("find").value = ""; renderSearch(); $("find").focus(); });
  if (new URLSearchParams(location.search).get("open") === "high-achievers") {
    location.replace("archive-2026.html" + location.search + location.hash);
    return;
  }
  updateMeetings();
  showTiles();
  renderSearch();
  route(true);
  window.addEventListener("hashchange", () => route());
  const refreshCalendar = () => {
    if (updateMeetings()) {
      if (activeTopic?.id === "events") route(true);
      if (activeSearch) renderSearch();
    }
  };
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshCalendar(); });
  window.setInterval(refreshCalendar, 60000);
})();
