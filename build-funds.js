// Собирает ../luch-fonds/index.html — страницу только с фондами (без прибыли,
// процентов и выплат). Данные берёт из index.html, в страницу кладёт
// только то, что относится к фондам.
// (отдельный репозиторий korsh22/luch-fonds). Запуск после каждой правки index.html:  node build-funds.js
"use strict";
const fs = require("fs");
const path = require("path");

const src = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const state = JSON.parse(src.match(/boot\((\{"months".*?\})\);\r?\n/)[1]);
const css = src.match(/<style>([\s\S]*?)<\/style>/)[1].replace(/\s*\.denis-badge\{[^}]*\}/, "");
const fontsLink = (src.match(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>/) || [""])[0];

const FUNDS = {
  holds: "Фонд зацепов",
  rebuild: "Фонд перестройки стенда/фанеры",
  other: "Прочее (усмотрение правления)",
};
const ORDER = ["holds", "rebuild", "other"];

// Та же формула, что в index.html: какая доля месяца уходит в фонды.
function fundBase(m) {
  const p = Number(m.profit);
  if (!p) return 0;
  if (m.scheme === "old") return p * 0.45;
  if (m.scheme === "new") return (p - p * 0.05) * 0.5;
  return 0; // old_nofunds — фондов нет
}

function fmt(n) {
  const r = Math.round(n);
  return r.toLocaleString("ru-RU");
}
function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

const months = state.months
  .map((m) => {
    const b = fundBase(m);
    return { name: m.name, holds: b / 4, rebuild: b / 2, other: b / 4, total: b };
  })
  .filter((m) => m.total > 0);

const acc = { holds: 0, rebuild: 0, other: 0 };
months.forEach((m) => ORDER.forEach((k) => (acc[k] += m[k])));
const spent = { holds: 0, rebuild: 0, other: 0 };
state.planned.forEach((p) => { if (p.fund in spent) spent[p.fund] += Number(p.amount) || 0; });
const free = {};
ORDER.forEach((k) => (free[k] = acc[k] - spent[k]));
const freeTotal = ORDER.reduce((s, k) => s + free[k], 0);

function dateKey(d) {
  const [dd, mm] = String(d || "").split(".").map(Number);
  return (mm || 0) * 100 + (dd || 0);
}
const expenses = state.planned
  .filter((p) => p.fund in FUNDS)
  .slice()
  .sort((a, b) => dateKey(b.date) - dateKey(a.date));

const cards = ORDER.map((k) => {
  const pct = acc[k] ? Math.min(100, (spent[k] / acc[k]) * 100) : 0;
  return `<div class="card">
      <div class="name">${FUNDS[k]}</div>
      <div class="free${free[k] < 0 ? " neg" : ""}">${fmt(free[k])} ₽</div>
      <div class="bar"><span style="width:${pct.toFixed(1)}%"></span></div>
      <div class="rows"><span>поступило <b>${fmt(acc[k])}</b></span><span>потрачено <b>${fmt(spent[k])}</b></span></div>
    </div>`;
}).join("\n    ");

const monthRows = months.map((m) => `<tr>
          <td class="name-cell">${esc(m.name)}</td>
          <td data-label="Зацепы">${fmt(m.holds)}</td>
          <td data-label="Перестройка">${fmt(m.rebuild)}</td>
          <td data-label="Прочее">${fmt(m.other)}</td>
          <td data-label="Всего">${fmt(m.total)}</td>
        </tr>`).join("\n        ");

const expRows = expenses.map((p) => `<tr>
          <td class="name-cell">${esc(p.name)}</td>
          <td data-label="Дата">${esc(p.date || "")}</td>
          <td data-label="Фонд" class="fund-cell">${FUNDS[p.fund]}</td>
          <td data-label="Сумма">${fmt(p.amount)}</td>
        </tr>`).join("\n        ");

const accTotal = ORDER.reduce((s, k) => s + acc[k], 0);
const spentTotal = ORDER.reduce((s, k) => s + spent[k], 0);

const html = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Фонды — Луч</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
${fontsLink}
<style>${css}
  td.fund-cell{ color: var(--text-muted); }
  .updated{ color: var(--text-muted); font-size: 12.5px; margin-top: 30px; }
</style>
</head>
<body>
<div class="wrap">
  <header class="top">
    <div class="eyebrow">Скалодром «Луч»</div>
    <h1>Фонды</h1>
    <p class="sub">Сколько поступило в каждый фонд, на что потрачено и сколько свободно сейчас.</p>
  </header>

  <div class="hero">
    <div>
      <div class="num">${fmt(freeTotal)} ₽</div>
      <div class="num-label">свободно сейчас во всех трёх фондах</div>
    </div>
  </div>

  <section>
    <h2>Фонды сейчас</h2>
    <div class="cards">
    ${cards}
    </div>
  </section>

  <section>
    <h2>Поступления по месяцам</h2>
    <div class="wide-scroll-wrap">
      <table>
        <thead><tr><th>Месяц</th><th>Зацепы</th><th>Перестройка</th><th>Прочее</th><th>Всего</th></tr></thead>
        <tbody>
        ${monthRows}
        </tbody>
        <tfoot><tr>
          <td class="name-cell">Итого</td>
          <td data-label="Зацепы">${fmt(acc.holds)}</td>
          <td data-label="Перестройка">${fmt(acc.rebuild)}</td>
          <td data-label="Прочее">${fmt(acc.other)}</td>
          <td data-label="Всего">${fmt(accTotal)}</td>
        </tr></tfoot>
      </table>
    </div>
  </section>

  <section>
    <h2>Расходы</h2>
    <div class="wide-scroll-wrap">
      <table>
        <thead><tr><th>Статья</th><th>Дата</th><th>Фонд</th><th>Сумма</th></tr></thead>
        <tbody>
        ${expRows}
        </tbody>
        <tfoot><tr>
          <td class="name-cell">Всего потрачено</td>
          <td data-label=""></td><td data-label=""></td>
          <td data-label="Сумма">${fmt(spentTotal)}</td>
        </tr></tfoot>
      </table>
    </div>
  </section>

  <div class="updated">Обновлено ${new Date().toLocaleDateString("ru-RU", { timeZone: "Europe/Moscow" })}</div>
</div>
</body>
</html>
`;

const outDir = path.join(__dirname, "..", "luch-fonds");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "index.html"), html);
console.log("luch-fonds/index.html:", fmt(freeTotal), "свободно;", months.length, "мес.;", expenses.length, "расходов");
