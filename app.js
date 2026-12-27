// Rangers Fixtures -- vanilla JS, no build step, no dependencies.
// Renders data/fixtures.json and data/league.json into the page. All content is inserted via
// textContent (never innerHTML) so scraped team/competition names can't
// inject markup.

function $(sel, root = document) {
  return root.querySelector(sel);
}

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function formatUpdatedAt(iso) {
  const d = new Date(iso);
  const diffMin = Math.round((Date.now() - d.getTime()) / 60000);
  if (diffMin < 1) return "Updated just now";
  if (diffMin < 60) return `Updated ${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `Updated ${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  return `Updated ${diffDay}d ago`;
}

function localTime(fixture) {
  if (fixture.time_tbc) return "TBC";
  const d = new Date(fixture.kickoff_utc);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function monthKey(fixture) {
  const d = new Date(fixture.kickoff_utc);
  return `${d.getFullYear()}-${d.getMonth()}`;
}

function monthLabel(fixture) {
  const d = new Date(fixture.kickoff_utc);
  return d.toLocaleDateString([], { month: "long", year: "numeric" });
}

function isPast(fixture) {
  return new Date(fixture.kickoff_utc).getTime() < Date.now();
}

function isCancelledOrPostponed(fixture) {
  return fixture.status === "Postponed" || fixture.status === "Cancelled";
}

function findNextFixture(fixtures) {
  const now = Date.now();
  return fixtures.find(
    (f) => new Date(f.kickoff_utc).getTime() >= now && !isCancelledOrPostponed(f)
  );
}

function countdownText(fixture) {
  const diffMs = new Date(fixture.kickoff_utc).getTime() - Date.now();
  if (diffMs <= 0) return "Kicking off now";
  const days = Math.floor(diffMs / 86400000);
  const hours = Math.floor((diffMs % 86400000) / 3600000);
  if (days > 0) return `In ${days}d ${hours}h`;
  const mins = Math.floor((diffMs % 3600000) / 60000);
  return `In ${hours}h ${mins}m`;
}

function buildStatusChip(fixture) {
  if (fixture.status === "Postponed") return chip("Postponed", "postponed");
  if (fixture.status === "Cancelled") return chip("Cancelled", "cancelled");
  return null;
}

function chip(text, extraClass) {
  return el("span", `chip ${extraClass || ""}`.trim(), text);
}

function buildChannelChips(fixture) {
  const row = el("div", "chip-row");
  const statusChip = buildStatusChip(fixture);
  if (statusChip) {
    row.appendChild(statusChip);
    return row;
  }
  if (fixture.channels && fixture.channels.length) {
    for (const ch of fixture.channels) {
      row.appendChild(chip(ch, "channel"));
    }
  } else if (!isPast(fixture)) {
    row.appendChild(chip("Not televised / TBC", "tbc"));
  }
  return row;
}

function matchupText(fixture) {
  return fixture.is_home ? `Rangers vs ${fixture.opponent}` : `${fixture.opponent} vs Rangers`;
}

function buildFixtureCard(fixture) {
  const past = isPast(fixture);
  const finished = fixture.status === "PostEvent" && Boolean(fixture.score);
  const card = el("div", "fixture-card" + (past ? " past" : ""));

  // Finished games are buttons that open the goals; the rest are plain rows.
  const row = el(finished ? "button" : "div", "fixture-row");
  card.appendChild(row);

  const d = new Date(fixture.kickoff_utc);
  const dateCol = el("span", "fixture-date-col");
  dateCol.appendChild(el("span", "day", String(d.getDate())));
  dateCol.appendChild(el("span", "dow", d.toLocaleDateString([], { weekday: "short" })));
  row.appendChild(dateCol);

  const main = el("span", "fixture-main");
  main.appendChild(el("span", "matchup", matchupText(fixture)));
  const sub = el("span", "sub");
  sub.appendChild(el("span", null, fixture.competition));
  if (fixture.stage) sub.appendChild(el("span", null, `· ${fixture.stage}`));
  main.appendChild(sub);
  row.appendChild(main);

  const right = el("span", "fixture-right");
  if (fixture.score && past) {
    right.appendChild(el("span", "score", fixture.score));
  } else {
    right.appendChild(el("span", "kickoff-time", localTime(fixture)));
  }
  const chips = buildChannelChips(fixture);
  if (chips.childElementCount) right.appendChild(chips);
  row.appendChild(right);

  if (finished) {
    const details = buildGoalDetails(fixture);
    details.id = `goals-${fixture.id}`;
    row.type = "button";
    row.id = `game-${fixture.id}`;
    row.setAttribute("aria-controls", details.id);
    row.appendChild(el("span", "chevron"));

    const setOpen = (open) => {
      row.setAttribute("aria-expanded", String(open));
      card.classList.toggle("open", open);
      details.hidden = !open;
      if (open) openGames.add(fixture.id);
      else openGames.delete(fixture.id);
    };
    setOpen(openGames.has(fixture.id));
    row.addEventListener("click", () => setOpen(details.hidden));
    card.appendChild(details);
  }

  return card;
}

function goalLabel(goal) {
  if (goal.type === "Own Goal") return `${goal.player} (own goal)`;
  if (goal.type === "Penalty") return `${goal.player} (pen)`;
  return goal.player;
}

function buildGoalDetails(fixture) {
  const details = el("div", "goal-details");
  const goals = fixture.goals || { home: [], away: [] };

  if (!goals.home.length && !goals.away.length) {
    const goalless = fixture.score === "0-0";
    details.appendChild(
      el("p", "goal-note", goalless ? "No goals." : "BBC Sport doesn't list the scorers for this game.")
    );
    return details;
  }

  const teams = el("div", "goal-teams");
  for (const side of ["home", "away"]) {
    const team = el("div", "goal-team");
    team.appendChild(el("h3", null, fixture[side]));
    if (!goals[side].length) {
      team.appendChild(el("p", "goal-note", "No goals"));
    } else {
      const list = el("ul");
      for (const goal of goals[side]) {
        const item = el("li");
        item.appendChild(el("span", "goal-minute", goal.minute));
        const who = el("span", "goal-who");
        who.appendChild(el("span", "goal-scorer", goalLabel(goal)));
        if (goal.assist) who.appendChild(el("span", "goal-assist", `Assist: ${goal.assist}`));
        item.appendChild(who);
        list.appendChild(item);
      }
      team.appendChild(list);
    }
    teams.appendChild(team);
  }
  details.appendChild(teams);
  if (!fixture.assists_known) {
    details.appendChild(el("p", "goal-note", "Assists aren't available for this game yet."));
  }
  return details;
}

function buildHero(fixture) {
  const hero = el("div", "next-game");
  hero.appendChild(el("p", "label", "Next Game"));
  hero.appendChild(el("p", "matchup", matchupText(fixture)));

  const meta = el("div", "meta");
  const d = new Date(fixture.kickoff_utc);
  meta.appendChild(
    el("span", null, d.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" }))
  );
  meta.appendChild(el("span", null, "·"));
  meta.appendChild(el("span", null, localTime(fixture)));
  meta.appendChild(el("span", null, `· ${fixture.competition}`));
  hero.appendChild(meta);

  hero.appendChild(buildChannelChips(fixture));
  hero.appendChild(el("p", "countdown", countdownText(fixture)));

  return hero;
}

function renderFixtures(data) {
  const app = $("#app");
  app.textContent = "";

  if (!data.fixtures || data.fixtures.length === 0) {
    app.appendChild(el("p", "empty", "No fixtures available."));
    return;
  }

  const fixtures = [...data.fixtures].sort(
    (a, b) => new Date(a.kickoff_utc) - new Date(b.kickoff_utc)
  );

  const next = findNextFixture(fixtures);
  const latest = fixtures.filter((f) => isPast(f) && !isCancelledOrPostponed(f)).pop();

  const fragment = document.createDocumentFragment();
  let currentMonth = null;
  let list = null;

  for (const fixture of fixtures) {
    const key = monthKey(fixture);
    if (key !== currentMonth) {
      currentMonth = key;
      const section = el("section", "month-section");
      section.appendChild(el("h2", "month-heading", monthLabel(fixture)));
      list = el("div", "fixture-list");
      section.appendChild(list);
      fragment.appendChild(section);
    }
    // The next game sits in date order, as the big card.
    const card = fixture === next ? buildHero(fixture) : buildFixtureCard(fixture);
    if (fixture === (next || latest)) card.id = "current-game";
    list.appendChild(card);
  }

  app.appendChild(fragment);
}

// Puts the next game at the top of the screen, with earlier games above it
// (or the last result, once the season is over).
function scrollToCurrentGame() {
  const card = $("#current-game");
  if (!card) return;
  // Late in the season there's little below the card, so make sure the page is
  // long enough for it to reach the top.
  const app = $("#app");
  const offset = card.getBoundingClientRect().top - app.getBoundingClientRect().top;
  app.style.minHeight = `${offset + window.innerHeight}px`;
  card.scrollIntoView({ block: "start" });
}

// columns: [{ label, title, value(row), className }]
function buildTable(caption, columns, rows) {
  const table = el("table", "stats-table");
  table.appendChild(el("caption", "visually-hidden", caption));

  const headRow = el("tr");
  for (const col of columns) {
    const th = el("th", col.className);
    th.scope = "col";
    if (col.title) {
      const abbr = el("abbr", null, col.label);
      abbr.title = col.title;
      th.appendChild(abbr);
    } else {
      th.textContent = col.label;
    }
    headRow.appendChild(th);
  }
  const thead = el("thead");
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = el("tbody");
  for (const row of rows) {
    const tr = el("tr", row.team === "Rangers" ? "rangers" : null);
    for (const col of columns) {
      const value = col.value(row);
      const td = el("td", col.className);
      if (value instanceof Node) td.appendChild(value);
      else td.textContent = value;
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  return table;
}

const LEAGUE_COLUMNS = [
  { label: "#", title: "Position", value: (r) => r.rank, className: "rank" },
  { label: "Team", value: (r) => r.team, className: "name" },
  { label: "P", title: "Played", value: (r) => r.played },
  { label: "W", title: "Won", value: (r) => r.won },
  { label: "D", title: "Drawn", value: (r) => r.drawn },
  { label: "L", title: "Lost", value: (r) => r.lost },
  { label: "F", title: "Goals for", value: (r) => r.goals_for, className: "wide-only" },
  { label: "A", title: "Goals against", value: (r) => r.goals_against, className: "wide-only" },
  {
    label: "GD",
    title: "Goal difference",
    value: (r) => (r.goal_difference > 0 ? `+${r.goal_difference}` : r.goal_difference),
  },
  { label: "Pts", title: "Points", value: (r) => r.points, className: "main-stat" },
];

const SCORER_COLUMNS = [
  { label: "#", title: "Position", value: (r) => r.rank, className: "rank" },
  {
    label: "Player",
    value: (r) => {
      const cell = el("span", "player");
      cell.appendChild(el("span", null, r.player));
      cell.appendChild(el("span", "player-team", r.team));
      return cell;
    },
    className: "name",
  },
  { label: "Played", value: (r) => r.played },
  { label: "Assists", value: (r) => r.assists },
  { label: "Goals", value: (r) => r.goals, className: "main-stat" },
];

function renderTable(data) {
  const app = $("#app");
  app.textContent = "";
  if (!data.table.length) {
    app.appendChild(el("p", "empty", "No league table available."));
    return;
  }
  for (const group of data.table) {
    // The league only has more than one group after the split.
    if (data.table.length > 1) app.appendChild(el("h2", "table-heading", group.name));
    app.appendChild(buildTable("Scottish Premiership table", LEAGUE_COLUMNS, group.rows));
  }
}

function renderScorers(data) {
  const app = $("#app");
  app.textContent = "";
  if (!data.scorers.length) {
    app.appendChild(el("p", "empty", "No scorers yet this season."));
    return;
  }
  app.appendChild(buildTable("Scottish Premiership top scorers", SCORER_COLUMNS, data.scorers));
}

const VIEWS = {
  fixtures: { title: "Rangers Fixtures", url: "data/fixtures.json", render: renderFixtures },
  table: { title: "Premiership Table", url: "data/league.json", render: renderTable },
  scorers: { title: "Premiership Scorers", url: "data/league.json", render: renderScorers },
};

// Ids of finished games whose goals are showing, kept across re-renders.
const openGames = new Set();

function currentView() {
  const name = location.hash.slice(1);
  return Object.hasOwn(VIEWS, name) ? name : "fixtures";
}

// moveTo: true when the view has just been opened (go to its starting point),
// false for a background refresh (leave the reader where they are).
async function show(moveTo) {
  const name = currentView();
  const view = VIEWS[name];

  $("#view-title").textContent = view.title;
  document.title = view.title;
  for (const link of document.querySelectorAll("#menu a")) {
    if (link.hash === `#${name}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }

  try {
    const res = await fetch(view.url, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (currentView() !== name) return; // moved to another view meanwhile

    const scrollY = window.scrollY;
    const focusedId = document.activeElement && document.activeElement.id;
    if (name !== "fixtures") $("#app").style.minHeight = "";
    view.render(data);
    $("#updated-at").textContent = formatUpdatedAt(data.generated_at);

    if (!moveTo) {
      window.scrollTo(0, scrollY);
      const focused = focusedId && document.getElementById(focusedId);
      if (focused) focused.focus({ preventScroll: true });
    } else if (name === "fixtures") {
      scrollToCurrentGame();
    } else {
      window.scrollTo(0, 0);
    }
  } catch (err) {
    console.error(`Failed to load ${view.url}:`, err);
    if (currentView() !== name) return;
    if (!moveTo) return; // keep showing what's already there
    const app = $("#app");
    app.textContent = "";
    $("#updated-at").textContent = "";
    app.appendChild(
      el("p", "error", "Couldn't load this page. Check your connection and try again.")
    );
  }
}

// --- menu ---

const menu = $("#menu");
const menuButton = $("#menu-button");

function setMenuOpen(open) {
  menu.hidden = !open;
  menuButton.setAttribute("aria-expanded", String(open));
}

menuButton.addEventListener("click", () => setMenuOpen(menu.hidden));
document.addEventListener("click", (event) => {
  if (!menu.hidden && !menu.contains(event.target) && !menuButton.contains(event.target)) {
    setMenuOpen(false);
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !menu.hidden) {
    setMenuOpen(false);
    menuButton.focus();
  }
});
menu.addEventListener("click", (event) => {
  const link = event.target.closest("a");
  if (!link) return;
  setMenuOpen(false);
  // Choosing the page you're already on goes back to its starting point.
  if (link.hash === `#${currentView()}`) {
    event.preventDefault();
    show(true);
  }
});
window.addEventListener("hashchange", () => show(true));

// --- start-up ---

// The header's height varies (iPhone notch, text size), and the month headings
// and scroll position both sit directly beneath it.
new ResizeObserver(([entry]) => {
  const height = entry.target.getBoundingClientRect().height;
  document.documentElement.style.setProperty("--header-height", `${height}px`);
}).observe($(".app-header"));

// Always open at the current game rather than where the page was last left.
history.scrollRestoration = "manual";
show(true);

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch((e) => console.error("SW register failed:", e));
}

// Periodically re-fetch and re-render so "updated X ago", the countdown,
// and past/future styling stay correct if the app is left open. It's a
// tiny JSON file, so a plain refetch every minute is cheap and simple.
setInterval(() => show(false), 60000);

// Phones resume an installed app instead of reloading it, so coming back after
// a while counts as opening it again.
const REOPEN_AFTER_MS = 10 * 60000;
let hiddenAt = null;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    hiddenAt = Date.now();
  } else if (hiddenAt !== null) {
    show(Date.now() - hiddenAt > REOPEN_AFTER_MS);
  }
});
