/* ============================================================
   MCU TIMELINE — Application Logic
   Vanilla JS • localStorage • No dependencies
   ============================================================ */
(() => {
  "use strict";

  const TIMELINE = window.MCU_TIMELINE || [];
  const CHARACTERS = window.MCU_CHARACTERS || [];
  const STONES = window.MCU_STONES || [];
  const EVENTS = window.MCU_EVENTS || [];
  const GUIDES = window.MCU_GUIDES || [];
  const THEORIES = window.MCU_THEORIES || [];
  const COMICS = window.MCU_COMICS || [];
  const QUESTIONS = window.MCU_QUESTIONS || [];

  const BY_ID = new Map(TIMELINE.map((item, index) => [item.id, { ...item, order: index + 1 }]));
  const STORAGE_KEY = "mcuTimelineProgressV1";
  const TYPE_LABEL = { film: "Film", series: "Series", special: "Special" };

  /* ----------------------------------------------------------
     State & persistence
     ---------------------------------------------------------- */
  const defaultState = () => ({ watched: {}, episodes: {}, bestQuiz: null });
  let state = defaultState();

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        state = {
          watched: parsed.watched && typeof parsed.watched === "object" ? parsed.watched : {},
          episodes: parsed.episodes && typeof parsed.episodes === "object" ? parsed.episodes : {},
          bestQuiz: Number.isFinite(parsed.bestQuiz) ? parsed.bestQuiz : null
        };
      }
    } catch (_) {
      state = defaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      showToast("Browser storage is unavailable — progress will last only for this session.");
    }
  }

  const filters = { query: "", type: "all", phase: "all", sort: "chronological", guide: null };
  const expanded = new Set();
  let expandAllOn = false;
  let quiz = { active: false, index: 0, score: 0, selected: null, done: false };
  let toastTimer = null;

  /* ----------------------------------------------------------
     Helpers
     ---------------------------------------------------------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));

  function formatDuration(min) {
    if (min == null || !Number.isFinite(min)) return "TBA";
    if (min <= 0) return "0m";
    const h = Math.floor(min / 60);
    const m = min % 60;
    return h ? `${h}h ${m ? m + "m" : ""}`.trim() : `${m}m`;
  }

  function titleMinutes(item) {
    if (item.type === "series") {
      return (item.episodes || 0) * (item.epLen || 0) || null;
    }
    return item.runtime || null;
  }

  function titleLengthLabel(item) {
    if (item.status === "Upcoming") {
      if (item.type === "series") return `${item.episodes || "?"} eps • TBA`;
      return "Runtime TBA";
    }
    if (item.type === "series") return `${item.episodes} Episodes`;
    return formatDuration(item.runtime);
  }

  function formatRelease(iso) {
    if (!iso) return "TBA";
    const d = new Date(iso + "T12:00:00");
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  }

  function isUpcoming(item) { return item.status === "Upcoming"; }
  function isReleased(item) { return !isUpcoming(item); }

  function episodeTotal(item) { return item.episodes || 0; }

  function episodeDone(item, i) {
    if (state.watched[item.id]) return true;
    const list = state.episodes[item.id];
    return Array.isArray(list) && list[i] === true;
  }

  function episodesCompleted(item) {
    const total = episodeTotal(item);
    if (!total) return 0;
    if (state.watched[item.id]) return total;
    const list = state.episodes[item.id];
    if (!Array.isArray(list)) return 0;
    return list.slice(0, total).filter(Boolean).length;
  }

  function isWatched(item) {
    if (state.watched[item.id]) return true;
    const total = episodeTotal(item);
    return item.type === "series" && total > 0 && episodesCompleted(item) >= total;
  }

  function toggleWatched(id) {
    const item = BY_ID.get(id);
    if (!item || isUpcoming(item)) return;
    if (isWatched(item)) {
      delete state.watched[id];
      if (item.type === "series") {
        state.episodes[id] = Array(episodeTotal(item)).fill(false);
      }
      showToast(`Marked "${item.title}" as unwatched`);
    } else {
      state.watched[id] = true;
      if (item.type === "series") {
        state.episodes[id] = Array(episodeTotal(item)).fill(true);
      }
      showToast(`Marked "${item.title}" as watched`);
    }
    saveState();
    renderHome();
    renderTimeline();
  }

  function setEpisode(id, index, checked) {
    const item = BY_ID.get(id);
    if (!item || item.type !== "series") return;
    const total = episodeTotal(item);
    const list = Array.isArray(state.episodes[id])
      ? state.episodes[id].slice(0, total)
      : Array(total).fill(false);
    while (list.length < total) list.push(false);
    list[index] = !!checked;
    state.episodes[id] = list;

    const allDone = list.every(Boolean);
    if (allDone) {
      state.watched[id] = true;
      showToast(`Series complete: "${item.title}"!`);
    } else if (state.watched[id]) {
      delete state.watched[id];
    }
    saveState();
    renderHome();
    renderTimeline();
    const again = $(`#ep-${id}-${index}`);
    if (again) again.focus();
  }

  function setAllEpisodes(id, checked) {
    const item = BY_ID.get(id);
    if (!item || item.type !== "series") return;
    if (checked) {
      state.watched[id] = true;
      state.episodes[id] = Array(episodeTotal(item)).fill(true);
      showToast(`Marked all episodes of "${item.title}" watched`);
    } else {
      delete state.watched[id];
      state.episodes[id] = Array(episodeTotal(item)).fill(false);
      showToast(`Cleared episode checklist for "${item.title}"`);
    }
    saveState();
    renderHome();
    renderTimeline();
  }

  function showToast(message) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-visible"), 2800);
  }

  /* ----------------------------------------------------------
     Original vector artwork generators (locally rendered SVG)
     ---------------------------------------------------------- */
  const MOTIFS = {
    shield: '<path d="M50 10 82 24v28c0 20-14 33-32 40C32 85 18 72 18 52V24z"/><path d="M35 40v22m0-11 17-13m-17 13 17 13m13-22v22"/>',
    arc: '<circle cx="50" cy="50" r="32"/><circle cx="50" cy="50" r="20"/><path d="M50 18v64M18 50h64"/><path d="M50 40 60 50 50 60 40 50z"/>',
    star: '<path d="m50 12 10 26 27 2-21 17 7 26-23-15-23 15 7-26-21-17 27-2z"/>',
    hammer: '<path d="M30 20h40v18H30z"/><path d="M44 38h12v48H44z"/>',
    fist: '<path d="M28 46V28a6 6 0 0 1 12 0v14m0-16a6 6 0 0 1 12 0v16m0-12a6 6 0 0 1 12 0v20m0-8a6 6 0 0 1 12 0v18c0 16-11 26-28 26H42c-12 0-20-8-22-20l-4-20a6 6 0 0 1 10-5l4 5"/>',
    orbit: '<circle cx="50" cy="50" r="12"/><ellipse cx="50" cy="50" rx="38" ry="16" transform="rotate(-28 50 50)"/><ellipse cx="50" cy="50" rx="38" ry="16" transform="rotate(32 50 50)"/>',
    leaf: '<path d="M50 88V40m0 0C22 40 16 22 22 12c18-4 32 8 28 28zm0 12c28 0 34-18 28-28-18-4-32 8-28 28z"/>',
    horns: '<path d="M30 24c-8 12-8 32 0 44l8-12 12 32 12-32 8 12c8-12 8-32 0-44-6 10-14 14-20 14s-14-4-20-14z"/><path d="M42 52h16"/>',
    atom: '<circle cx="50" cy="50" r="10"/><ellipse cx="50" cy="50" rx="38" ry="15" transform="rotate(0 50 50)"/><ellipse cx="50" cy="50" rx="38" ry="15" transform="rotate(60 50 50)"/><ellipse cx="50" cy="50" rx="38" ry="15" transform="rotate(120 50 50)"/>',
    gauntlet: '<path d="M32 86V48c0-5 7-5 7 0V30a6 6 0 0 1 12 0v14V24a6 6 0 0 1 12 0v22V30a6 6 0 0 1 12 0v26l5-8a6 6 0 0 1 10 6L76 78c-4 8-12 12-22 12H40c-5 0-8-2-8-4z"/>',
    crown: '<path d="M18 72 24 30l16 18 10-26 10 26 16-18 6 42z"/><path d="M18 80h64"/>',
    web: '<circle cx="50" cy="50" r="36"/><circle cx="50" cy="50" r="24"/><circle cx="50" cy="50" r="12"/><path d="M50 14v72M17 32l66 36M83 32 17 68"/>',
    hourglass: '<path d="M28 16h44v12c0 12-11 18-22 22 11 4 22 10 22 22v12H28V72c0-12 11-18 22-22-11-4-22-10-22-22z"/>',
    panther: '<path d="M22 42 30 22l14 10 12-10 8 20 14 8-8 16-12 14H40L28 66z"/><path d="M38 54l8 4 8-4M44 68l6 6 6-6"/>',
    bolt: '<path d="M58 10 26 54h20l-6 36 34-46H52z"/>',
    eye: '<path d="M10 50c12-20 26-30 40-30s28 10 40 30c-12 20-26 30-40 30S22 70 10 50z"/><circle cx="50" cy="50" r="14"/><circle cx="50" cy="50" r="5"/>',
    bow: '<path d="M32 14C12 34 12 66 32 86"/><path d="M32 14 70 50 32 86"/><path d="M22 50h58"/>',
    moon: '<path d="M64 16a36 36 0 1 0 20 64A30 30 0 0 1 64 16z"/>',
    rings: '<circle cx="50" cy="34" r="14"/><circle cx="36" cy="56" r="14"/><circle cx="64" cy="56" r="14"/><circle cx="50" cy="74" r="14"/>',
    four: '<path d="M28 34 50 16l22 18-8 10-8-7v38H44V37l-8 7z"/><path d="M20 78h60"/>',
    katanas: '<path d="M18 82 74 26m-6-2 8 8M82 82 26 26m6-2-8 8"/>',
    hex: '<path d="M50 14 80 32v36L50 86 20 68V32z"/><path d="M50 32 66 41v18L50 68 34 59V41z"/>',
    skull: '<path d="M28 44c0-18 10-30 22-30s22 12 22 30v14l-8 8v12H36V66l-8-8z"/><circle cx="41" cy="50" r="6"/><circle cx="59" cy="50" r="6"/><path d="M50 60l-4 8h8z"/>'
  };

  function motifGlyph(motif, stroke = "#ffffff") {
    const body = MOTIFS[motif] || MOTIFS.shield;
    return `<g fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" opacity="0.9">${body}</g>`;
  }

  function wrapLines(text, maxChars = 20, maxLines = 4) {
    const words = String(text).split(/\s+/);
    const lines = [];
    let current = "";
    for (const word of words) {
      if ((current + " " + word).trim().length <= maxChars) {
        current = (current + " " + word).trim();
      } else {
        if (current) lines.push(current);
        current = word;
        if (lines.length === maxLines - 1) break;
      }
    }
    if (current && lines.length < maxLines) lines.push(current);
    return lines;
  }

  function svgToUri(svg) {
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  function posterUri(item) {
    const lines = wrapLines(item.title, 18, 4);
    const titleY = 340 - (lines.length - 1) * 16;
    const ts = lines.map((line, i) =>
      `<tspan x="24" y="${titleY + i * 30}">${esc(line)}</tspan>`).join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 450">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop stop-color="${esc(item.accent2 || "#1e2330")}"/>
          <stop offset="0.55" stop-color="#0b0d13"/>
          <stop offset="1" stop-color="${esc(item.accent || "#e62429")}" stop-opacity="0.55"/>
        </linearGradient>
        <radialGradient id="glow" cx="50%" cy="34%" r="55%">
          <stop stop-color="${esc(item.accent || "#e62429")}" stop-opacity="0.48"/>
          <stop offset="1" stop-color="${esc(item.accent || "#e62429")}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="300" height="450" fill="url(#bg)"/>
      <rect width="300" height="450" fill="url(#glow)"/>
      <g stroke="#ffffff" stroke-opacity="0.07" stroke-width="1">
        <path d="M0 50h300M0 100h300M0 150h300M0 200h300M0 250h300M0 300h300M0 350h300M0 400h300"/>
        <path d="M50 0v450M100 0v450M150 0v450M200 0v450M250 0v450"/>
      </g>
      <circle cx="150" cy="148" r="92" fill="none" stroke="${esc(item.accent || "#e62429")}" stroke-opacity="0.35" stroke-width="2"/>
      <g transform="translate(100 98) scale(1)">${motifGlyph(item.motif, item.accent || "#ffffff")}</g>
      <rect x="0" y="255" width="300" height="195" fill="#07080b" fill-opacity="0.72"/>
      <rect x="0" y="255" width="300" height="3" fill="${esc(item.accent || "#e62429")}"/>
      <text x="24" y="290" fill="${esc(item.accent || "#e62429")}" font-family="Arial, sans-serif" font-size="15" font-weight="700" letter-spacing="3">PHASE ${esc(item.phase)}  •  ${esc(TYPE_LABEL[item.type] || "TITLE").toUpperCase()}</text>
      <text x="24" y="322" fill="#f4f5f7" font-family="Arial Narrow, Arial, sans-serif" font-size="28" font-weight="700">${esc(item.storyYear.slice(0, 32))}</text>
      <g fill="#ffffff" font-family="Arial Narrow, Arial, sans-serif" font-size="27" font-weight="800">${ts}</g>
      <text x="24" y="432" fill="#9aa3b4" font-family="Arial, sans-serif" font-size="11" letter-spacing="2">MCU TIMELINE  •  #${String(item.order).padStart(2, "0")}</text>
    </svg>`;
    return svgToUri(svg);
  }

  function portraitUri(char) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop stop-color="${esc(char.accent2)}"/><stop offset="1" stop-color="#090b10"/>
        </linearGradient>
        <radialGradient id="glow"><stop stop-color="${esc(char.accent)}" stop-opacity="0.5"/><stop offset="1" stop-color="${esc(char.accent)}" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="400" height="300" fill="url(#bg)"/>
      <circle cx="200" cy="130" r="160" fill="url(#glow)"/>
      <g stroke="#ffffff" stroke-opacity="0.08" stroke-width="1">
        <path d="M0 60h400M0 120h400M0 180h400M0 240h400M80 0v300M160 0v300M240 0v300M320 0v300"/>
      </g>
      <circle cx="200" cy="122" r="82" fill="none" stroke="${esc(char.accent)}" stroke-opacity="0.45" stroke-width="2"/>
      <g transform="translate(150 72)">${motifGlyph(char.motif, char.accent)}</g>
      <rect x="0" y="222" width="400" height="78" fill="#07080b" fill-opacity="0.82"/>
      <rect x="0" y="222" width="400" height="3" fill="${esc(char.accent)}"/>
      <text x="20" y="262" fill="#ffffff" font-family="Arial Narrow, Arial, sans-serif" font-size="30" font-weight="800">${esc(char.name.toUpperCase())}</text>
      <text x="20" y="284" fill="#9aa3b4" font-family="Arial, sans-serif" font-size="12" letter-spacing="1">${esc(char.alias)}</text>
    </svg>`;
    return svgToUri(svg);
  }

  function comicCoverUri(comic) {
    const lines = wrapLines(comic.title, 16, 3);
    const ts = lines.map((line, i) => `<tspan x="24" y="${290 + i * 30}">${esc(line.toUpperCase())}</tspan>`).join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 450">
      <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${esc(comic.accent2)}"/><stop offset="0.6" stop-color="#0b0d13"/><stop offset="1" stop-color="${esc(comic.accent)}" stop-opacity="0.75"/></linearGradient></defs>
      <rect width="300" height="450" fill="url(#bg)"/>
      <rect x="8" y="8" width="284" height="434" fill="none" stroke="#ffffff" stroke-opacity="0.25" stroke-width="2"/>
      <rect x="0" y="0" width="300" height="44" fill="${esc(comic.accent)}"/>
      <text x="20" y="30" fill="#ffffff" font-family="Arial, sans-serif" font-size="13" font-weight="800" letter-spacing="3">MARVEL COMICS</text>
      <g transform="translate(100 95) scale(1)">${motifGlyph("gauntlet", "#ffffff")}</g>
      <rect x="0" y="250" width="300" height="200" fill="#07080b" fill-opacity="0.72"/>
      <g fill="#ffffff" font-family="Arial Narrow, Arial, sans-serif" font-size="30" font-weight="800">${ts}</g>
      <text x="24" y="418" fill="${esc(comic.accent)}" font-family="Arial, sans-serif" font-size="13" font-weight="700" letter-spacing="2">${esc(comic.year)}</text>
    </svg>`;
    return svgToUri(svg);
  }

  function attachImageFallbacks(root = document) {
    $$("img[data-fallback]", root).forEach((img) => {
      if (img.dataset.boundFallback) return;
      img.dataset.boundFallback = "1";
      img.addEventListener("error", () => {
        if (img.dataset.fallbackUsed) {
          img.style.visibility = "hidden";
          return;
        }
        img.dataset.fallbackUsed = "1";
        img.src = "assets/poster-fallback.svg";
      });
    });
  }

  /* ----------------------------------------------------------
     Home stats, Continue Watching & Phase Progress
     ---------------------------------------------------------- */
  function renderHome() {
    const released = TIMELINE.filter(isReleased);
    const watchedList = released.filter(isWatched);
    const films = TIMELINE.filter((i) => i.type === "film").length;
    const series = TIMELINE.filter((i) => i.type === "series").length;
    const specials = TIMELINE.filter((i) => i.type === "special").length;
    const upcoming = TIMELINE.filter(isUpcoming).length;
    const pct = released.length ? Math.round((watchedList.length / released.length) * 100) : 0;

    let watchedMinutes = 0;
    let watchedEpisodes = 0;
    released.forEach((item) => {
      if (item.type === "series") {
        const done = episodesCompleted(item);
        watchedEpisodes += done;
        watchedMinutes += done * (item.epLen || 0);
      } else if (isWatched(item)) {
        watchedMinutes += item.runtime || 0;
      }
    });

    $("#stat-films").textContent = films;
    $("#stat-series").textContent = series;
    $("#stat-specials").textContent = specials;
    $("#stat-upcoming").textContent = upcoming;
    $("#stat-percent").textContent = pct + "%";
    $("#stat-runtime").textContent = formatDuration(watchedMinutes);
    $("#stat-episodes").textContent = watchedEpisodes;
    $("#stat-watched").textContent = watchedList.length;
    $("#progress-text").textContent = `${watchedList.length} of ${released.length} released titles`;
    $("#overall-progress-fill").style.width = pct + "%";
    $("#overall-progressbar").setAttribute("aria-valuenow", String(pct));

    // Phase progress
    const phaseHTML = [1, 2, 3, 4, 5, 6].map((phase) => {
      const items = released.filter((i) => i.phase === phase);
      const done = items.filter(isWatched).length;
      const p = items.length ? Math.round((done / items.length) * 100) : 0;
      return `<div class="phase-row">
        <div class="phase-row-top"><strong>Phase ${phase}</strong><span>${done} / ${items.length} (${p}%)</span></div>
        <div class="progress-track" role="progressbar" aria-label="Phase ${phase} progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p}">
          <div class="progress-fill" style="width:${p}%"></div>
        </div>
      </div>`;
    }).join("");
    $("#phase-progress").innerHTML = phaseHTML;

    // Continue Watching: in-progress series first, then next chronological unwatched titles
    const inProgress = released.filter((i) =>
      i.type === "series" && !isWatched(i) && episodesCompleted(i) > 0);
    const unwatched = released.filter((i) => !isWatched(i));
    const picks = [...inProgress, ...unwatched.filter((i) => !inProgress.includes(i))].slice(0, 3);
    $("#continue-kicker").textContent = picks.length ? "Up next in story order" : "All caught up";

    if (!picks.length) {
      $("#continue-watching").innerHTML = `<p class="continue-empty">You've watched every released title in the timeline. Impressive — the Sacred Timeline is safe.</p>`;
      return;
    }

    $("#continue-watching").innerHTML = picks.map((item) => {
      const doneEps = episodesCompleted(item);
      const sub = item.type === "series" && doneEps > 0
        ? `Series • ${doneEps}/${item.episodes} episodes watched`
        : `Phase ${item.phase} • ${TYPE_LABEL[item.type]} • ${titleLengthLabel(item)}`;
      const action = item.type === "series" && doneEps > 0 ? "Resume" : "View";
      return `<div class="continue-item">
        <img src="${posterUri(item)}" alt="Original themed poster for ${esc(item.title)}" loading="lazy" data-fallback>
        <div class="continue-meta"><strong>#${item.order} ${esc(item.title)}</strong><span>${esc(sub)}</span></div>
        <button class="btn btn-small btn-secondary" type="button" data-jump="${esc(item.id)}">${action}</button>
      </div>`;
    }).join("");
    attachImageFallbacks($("#continue-watching"));
  }

  /* ----------------------------------------------------------
     Timeline filtering, sorting & card rendering
     ---------------------------------------------------------- */
  function getFilteredTimeline() {
    const q = filters.query.trim().toLowerCase();
    const guide = filters.guide ? GUIDES.find((g) => g.id === filters.guide) : null;
    let list = TIMELINE.filter((item) => {
      if (q) {
        const haystack = [item.title, item.storyYear, item.desc, item.details, item.credit,
          item.saga, ...(item.tags || [])].join(" ").toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (filters.guide && guide) {
        if (guide.saga && item.saga !== guide.saga) return false;
        if (guide.ids && !guide.ids.includes(item.id)) return false;
      }
      if (filters.type === "watched" && !isWatched(item)) return false;
      if (filters.type === "unwatched" && isWatched(item)) return false;
      if (["film", "series", "special"].includes(filters.type) && item.type !== filters.type) return false;
      if (filters.phase !== "all" && String(item.phase) !== filters.phase) return false;
      return true;
    });

    if (filters.sort === "alphabetical") {
      list = list.slice().sort((a, b) => a.title.localeCompare(b.title));
    } else if (filters.sort === "year") {
      list = list.slice().sort((a, b) => a.yearSort - b.yearSort || TIMELINE.indexOf(a) - TIMELINE.indexOf(b));
    } else if (filters.sort === "rating") {
      list = list.slice().sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || TIMELINE.indexOf(a) - TIMELINE.indexOf(b));
    }
    return list;
  }

  function episodeChecklistHTML(item) {
    const total = episodeTotal(item);
    if (item.type !== "series" || !total) return "";
    const done = episodesCompleted(item);
    const rows = Array.from({ length: total }, (_, i) => {
      const checked = episodeDone(item, i);
      const name = item.epNames && item.epNames[i] ? item.epNames[i] : `Episode ${i + 1}`;
      return `<label class="episode-row${checked ? " is-done" : ""}">
        <input type="checkbox" id="ep-${esc(item.id)}-${i}" data-episode="${esc(item.id)}" data-index="${i}" ${checked ? "checked" : ""}>
        <span>${i + 1}. ${esc(name)}</span>
      </label>`;
    }).join("");
    return `<div class="detail-block">
      <div class="episode-head"><span class="detail-label">Episode Checklist</span><span class="episode-progress">${done} / ${total}</span></div>
      <div class="episode-list">${rows}</div>
      <div class="episode-tools">
        <button class="btn-inline" type="button" data-ep-all="${esc(item.id)}" data-checked="true">Check all</button>
        <button class="btn-inline" type="button" data-ep-all="${esc(item.id)}" data-checked="false">Uncheck all</button>
      </div>
    </div>`;
  }

  function cardHTML(item) {
    const watched = isWatched(item);
    const upcoming = isUpcoming(item);
    const open = expandAllOn || expanded.has(item.id);
    const searchQuery = encodeURIComponent(item.title + " Marvel");
    const trailerQuery = encodeURIComponent(item.title + " official trailer Marvel");
    const detailsId = `details-${item.id}`;
    const classes = ["title-card"];
    if (watched) classes.push("is-watched");
    if (upcoming) classes.push("is-upcoming");

    return `<article class="${classes.join(" ")}" id="title-${esc(item.id)}" data-id="${esc(item.id)}" tabindex="-1">
      <div class="poster-wrap">
        <img src="${posterUri(item)}" alt="Original themed poster for ${esc(item.title)}" loading="lazy" data-fallback>
        <span class="num-badge" aria-label="Timeline number ${item.order}">${item.order}</span>
        <span class="type-badge">${TYPE_LABEL[item.type]}</span>
        ${watched ? '<span class="watched-ribbon">✓ Watched</span>' : ""}
        ${upcoming ? '<span class="status-badge">Upcoming</span>' : ""}
      </div>
      <div class="card-body">
        <div class="card-tags">
          <span class="tag phase">Phase ${item.phase}</span>
          <span class="tag">${esc(item.storyYear)}</span>
          <span class="tag saga">${esc(item.saga)}</span>
        </div>
        <h3 class="card-title">${esc(item.title)}</h3>
        <div class="card-meta">
          <span>${esc(titleLengthLabel(item))}</span>
          <span>Released ${esc(formatRelease(item.release))}</span>
          ${item.rating != null ? `<span class="rating" title="Rotten Tomatoes Tomatometer">★ ${item.rating}%</span>` : `<span>${upcoming ? "Not yet rated" : "No critic score"}</span>`}
        </div>
        <p class="card-desc">${esc(item.desc)}</p>
        <div class="card-actions">
          <button class="btn btn-small ${watched ? "btn-secondary" : "btn-primary"}" type="button" data-watch="${esc(item.id)}" ${upcoming ? 'disabled title="Not yet released"' : ""}>
            ${upcoming ? "Upcoming" : watched ? "✓ Watched" : "Mark Watched"}
          </button>
          <button class="btn btn-small btn-ghost" type="button" data-details="${esc(item.id)}" aria-expanded="${open}" aria-controls="${detailsId}">
            ${open ? "Hide Details" : "Details"}
          </button>
        </div>
        <div class="card-links">
          <a href="https://www.disneyplus.com/search?q=${searchQuery}" target="_blank" rel="noopener noreferrer">Disney+ Search ↗</a>
          <a href="https://www.youtube.com/results?search_query=${trailerQuery}" target="_blank" rel="noopener noreferrer">YouTube Trailer ↗</a>
        </div>
      </div>
      <div class="card-details" id="${detailsId}" ${open ? "" : "hidden"}>
        <div class="detail-block"><span class="detail-label">Story Notes</span><p class="detail-text">${esc(item.details)}</p></div>
        <div class="detail-block">
          <span class="detail-label">Archive Facts</span>
          <div class="detail-facts">
            <span>${esc(item.credit)}</span>
            <span>Story setting: ${esc(item.storyYear)} • Saga: ${esc(item.saga)}</span>
            <span>Runtime / length: ${esc(titleLengthLabel(item))} • Status: ${esc(item.status)}</span>
          </div>
        </div>
        ${episodeChecklistHTML(item)}
      </div>
    </article>`;
  }

  function renderTimeline() {
    const list = getFilteredTimeline();
    const grid = $("#timeline-grid");
    grid.innerHTML = list.map(cardHTML).join("");
    attachImageFallbacks(grid);

    const guide = filters.guide ? GUIDES.find((g) => g.id === filters.guide) : null;
    const banner = $("#active-guide-banner");
    if (guide) {
      banner.hidden = false;
      $("#active-guide-name").textContent = guide.name;
    } else {
      banner.hidden = true;
    }

    const parts = [`${list.length} of ${TIMELINE.length} titles`];
    if (guide) parts.push(`Guide: ${guide.name}`);
    if (filters.phase !== "all") parts.push(`Phase ${filters.phase}`);
    if (filters.type !== "all") parts.push(TYPE_LABEL[filters.type] || filters.type);
    $("#results-count").textContent = parts.join(" • ");
    $("#empty-state").hidden = list.length > 0;
    $("#btn-expand-all").textContent = expandAllOn ? "Collapse All Details" : "Expand All Details";
    $("#btn-expand-all").setAttribute("aria-expanded", String(expandAllOn));
  }

  function applyFilters() {
    renderTimeline();
  }

  function clearFilters() {
    filters.query = "";
    filters.type = "all";
    filters.phase = "all";
    filters.sort = "chronological";
    filters.guide = null;
    $("#timeline-search").value = "";
    $("#phase-filter").value = "all";
    $("#sort-select").value = "chronological";
    $$(".chip").forEach((chip) => {
      const active = chip.dataset.type === "all";
      chip.classList.toggle("is-active", active);
      chip.setAttribute("aria-pressed", String(active));
    });
    $$(".guide-card").forEach((c) => c.classList.toggle("is-active", false));
    renderTimeline();
  }

  function jumpToTitle(id) {
    const item = BY_ID.get(id);
    if (!item) return;
    const visible = getFilteredTimeline().some((i) => i.id === id);
    if (!visible) {
      clearFilters();
    }
    expanded.add(id);
    renderTimeline();
    const card = document.getElementById(`title-${id}`);
    if (card) {
      card.scrollIntoView({ behavior: "smooth", block: "center" });
      card.classList.add("is-highlighted");
      card.focus({ preventScroll: true });
      setTimeout(() => card.classList.remove("is-highlighted"), 2600);
    }
  }

  /* ----------------------------------------------------------
     Characters, Stones, Events, Guides, Theories, Comics
     ---------------------------------------------------------- */
  function titleButton(id) {
    const item = BY_ID.get(id);
    if (!item) return "";
    return `<button class="title-link" type="button" data-jump="${esc(id)}">${esc(item.title)}</button>`;
  }

  function renderCharacters() {
    $("#characters-grid").innerHTML = CHARACTERS.map((c) => `<article class="character-card">
      <div class="character-portrait">
        <img src="${portraitUri(c)}" alt="Original themed portrait for ${esc(c.name)}" loading="lazy" data-fallback>
      </div>
      <div class="character-body">
        <div class="character-role">${esc(c.role)}</div>
        <h3>${esc(c.name)}</h3>
        <div class="character-alias">${esc(c.alias)}</div>
        <p class="character-desc">${esc(c.desc)}</p>
        <div class="character-titles">${c.titles.slice(0, 5).map(titleButton).join("")}</div>
      </div>
    </article>`).join("");
    attachImageFallbacks($("#characters-grid"));
  }

  function renderStones() {
    $("#stones-grid").innerHTML = STONES.map((s) => `<article class="stone-card" style="--stone-color:${esc(s.color)}">
      <div class="stone-top">
        <img src="${esc(s.icon)}" alt="${esc(s.name)} icon" width="62" height="62" loading="lazy" data-fallback>
        <div><h3>${esc(s.name)}</h3><div class="stone-sub">${esc(s.power)}</div></div>
      </div>
      <p>${esc(s.desc)}</p>
      <h4>Key Appearances</h4>
      <div class="character-titles">${s.appearances.map(titleButton).join("")}</div>
    </article>`).join("");
    attachImageFallbacks($("#stones-grid"));
  }

  function renderEvents() {
    $("#events-list").innerHTML = EVENTS.map((e) => `<li class="event-item">
      <div class="event-card">
        <span class="event-year">${esc(e.year)}</span>
        <h3>${esc(e.title)}</h3>
        <p>${esc(e.desc)}</p>
        <div class="event-links">${e.titles.map(titleButton).join("")}</div>
      </div>
    </li>`).join("");
  }

  function guideCount(guide) {
    if (guide.ids) return guide.ids.length;
    if (guide.saga) return TIMELINE.filter((i) => i.saga === guide.saga).length;
    return 0;
  }

  function renderGuides() {
    $("#guides-grid").innerHTML = GUIDES.map((g) => `<button class="guide-card${filters.guide === g.id ? " is-active" : ""}" type="button" data-guide="${esc(g.id)}">
      <span class="guide-num">GUIDE ${esc(g.number)}</span>
      <h3>${esc(g.name)}</h3>
      <p>${esc(g.desc)}</p>
      <span class="guide-foot"><span>${guideCount(g)} Titles</span><span>Apply Guide →</span></span>
    </button>`).join("");
  }

  function renderTheories() {
    $("#theories-grid").innerHTML = THEORIES.map((t) => `<details class="theory-card">
      <summary>
        <span class="status-badge-inline ${t.status === "Confirmed" ? "status-confirmed" : "status-speculative"}">${esc(t.status)}</span>
        <h3>${esc(t.title)}</h3>
      </summary>
      <div class="theory-body">
        <p>${esc(t.summary)}</p>
        <h4>Supporting Evidence</h4>
        <ul>${t.evidence.map((e) => `<li>${esc(e)}</li>`).join("")}</ul>
        <h4>Counterpoint</h4>
        <p>${esc(t.counterpoint)}</p>
        <div class="character-titles">${titleButton(t.related)}</div>
      </div>
    </details>`).join("");
  }

  function renderComics() {
    $("#comics-grid").innerHTML = COMICS.map((c) => `<article class="comic-card">
      <div class="comic-cover"><img src="${comicCoverUri(c)}" alt="Original graphic cover for ${esc(c.title)}" loading="lazy" data-fallback></div>
      <div class="comic-body">
        <div class="comic-year">${esc(c.year)} • ${esc(c.creators)}</div>
        <h3>${esc(c.title)}</h3>
        <p>${esc(c.desc)}</p>
        <div class="comic-links">
          <a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">Read on Marvel.com ↗</a>
          ${c.related.map(titleButton).join("")}
        </div>
      </div>
    </article>`).join("");
    attachImageFallbacks($("#comics-grid"));
  }

  /* ----------------------------------------------------------
     Character Quiz
     ---------------------------------------------------------- */
  function rankFor(score, total) {
    const p = score / total;
    if (p === 1) return "Sorcerer Supreme";
    if (p >= 0.8) return "Avenger";
    if (p >= 0.55) return "S.H.I.E.L.D. Agent";
    if (p >= 0.3) return "Wakandan Recruit";
    return "Skrull Impostor";
  }

  function renderQuiz() {
    const root = $("#quiz-app");
    if (!quiz.active && !quiz.done) {
      root.innerHTML = `<div class="quiz-result">
        <p class="eyebrow" style="justify-content:center">${QUESTIONS.length} QUESTIONS • CHARACTERS, STONES &amp; EVENTS</p>
        <h3>How Well Do You Know the Sacred Timeline?</h3>
        <p class="section-subtitle" style="margin:0 auto 20px;text-align:center">Every answer includes a timeline note so you can learn something new — even when you miss one.</p>
        ${state.bestQuiz != null ? `<p style="color:var(--gold);font-weight:700;margin-bottom:18px">Personal best: ${state.bestQuiz} / ${QUESTIONS.length}</p>` : ""}
        <button class="btn btn-primary" type="button" data-quiz-start>Start Quiz</button>
      </div>`;
      return;
    }

    if (quiz.done) {
      const rank = rankFor(quiz.score, QUESTIONS.length);
      root.innerHTML = `<div class="quiz-result">
        <p class="eyebrow" style="justify-content:center">QUIZ COMPLETE</p>
        <div class="quiz-score">${quiz.score} / ${QUESTIONS.length}</div>
        <div class="quiz-rank">${esc(rank)}</div>
        <p class="section-subtitle" style="margin:0 auto 20px;text-align:center">${state.bestQuiz != null ? `Personal best: ${state.bestQuiz} / ${QUESTIONS.length}` : ""}</p>
        <button class="btn btn-primary" type="button" data-quiz-start>Play Again</button>
      </div>`;
      return;
    }

    const q = QUESTIONS[quiz.index];
    const answered = quiz.selected !== null;
    const pct = Math.round(((quiz.index + (answered ? 1 : 0)) / QUESTIONS.length) * 100);
    const options = q.options.map((opt, i) => {
      let cls = "";
      if (answered) {
        if (i === q.answer) cls = " is-correct";
        else if (i === quiz.selected) cls = " is-wrong";
      }
      return `<button class="quiz-option${cls}" type="button" data-quiz-opt="${i}" ${answered ? "disabled" : ""}>
        <span class="opt-letter">${"ABCD"[i]}</span><span>${esc(opt)}</span>
      </button>`;
    }).join("");

    root.innerHTML = `<div class="quiz-progress">
        <span>Question ${quiz.index + 1} of ${QUESTIONS.length}</span>
        <span>Score: ${quiz.score}</span>
      </div>
      <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
      <h3>${esc(q.q)}</h3>
      <div class="quiz-options">${options}</div>
      ${answered ? `<div class="quiz-feedback ${quiz.selected === q.answer ? "ok" : ""}">
          <strong>${quiz.selected === q.answer ? "Correct!" : "Not quite"}</strong>
          <span>${esc(q.explain)}</span>
          <div style="margin-top:10px">${titleButton(q.related)}</div>
        </div>
        <div class="modal-actions">
          <button class="btn btn-primary" type="button" data-quiz-next>${quiz.index === QUESTIONS.length - 1 ? "See Results" : "Next Question →"}</button>
        </div>` : ""}`;
  }

  /* ----------------------------------------------------------
     Binge Planner
     ---------------------------------------------------------- */
  function openDialog(id) {
    const dlg = document.getElementById(id);
    if (!dlg) return;
    if (typeof dlg.showModal === "function") dlg.showModal();
    else dlg.setAttribute("open", "");
  }

  function closeDialog(id) {
    const dlg = document.getElementById(id);
    if (!dlg) return;
    if (typeof dlg.close === "function") dlg.close();
    else dlg.removeAttribute("open");
  }

  function parseLocalDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  }

  function addDays(date, n) {
    const d = new Date(date.getTime());
    d.setDate(d.getDate() + n);
    return d;
  }

  function isoLocal(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function buildBingeSchedule() {
    const start = parseLocalDate($("#binge-start").value);
    const hours = Math.max(0.5, Math.min(24, Number($("#binge-hours").value) || 3));
    const budget = Math.round(hours * 60);
    const onlyMovies = $("#binge-type").value === "movies";
    const saga = $("#binge-saga").value;
    const skipWatched = $("#binge-skip-watched").checked;

    const pool = TIMELINE.filter((item) => {
      if (!isReleased(item)) return false;
      if (onlyMovies && item.type !== "film") return false;
      if (saga !== "all" && item.saga !== saga) return false;
      if (skipWatched && isWatched(item)) return false;
      return true;
    });

    const results = $("#binge-results");
    if (!pool.length) {
      results.hidden = false;
      results.innerHTML = `<p class="modal-copy">No titles match these settings. Try including series/specials, choosing both sagas, or turning off "Skip titles I've already watched".</p>`;
      return;
    }

    const days = [];
    let current = { date: new Date(start.getTime()), items: [], minutes: 0 };
    pool.forEach((item) => {
      const mins = titleMinutes(item) || 0;
      if (current.items.length && current.minutes + mins > budget) {
        days.push(current);
        current = { date: addDays(current.date, 1), items: [], minutes: 0 };
      }
      current.items.push({ item, mins });
      current.minutes += mins;
    });
    if (current.items.length) days.push(current);

    const totalMin = days.reduce((sum, d) => sum + d.minutes, 0);
    const end = days[days.length - 1].date;
    const html = `<div class="binge-summary">
        <span><strong>${pool.length}</strong> titles</span>
        <span><strong>${formatDuration(totalMin)}</strong> total</span>
        <span><strong>${days.length}</strong> day${days.length === 1 ? "" : "s"}</span>
        <span>Estimated completion: <strong>${end.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}</strong></span>
      </div>
      ${days.map((d, i) => `<div class="binge-day">
        <h3>Day ${i + 1} — ${d.date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })} <span style="color:var(--muted);font-weight:400">(${formatDuration(d.minutes)})</span></h3>
        <ul>${d.items.map(({ item, mins }) => `<li><span>#${item.order} ${esc(item.title)}</span><span>${esc(formatDuration(mins))}</span></li>`).join("")}</ul>
      </div>`).join("")}`;
    results.hidden = false;
    results.innerHTML = html;
  }

  /* ----------------------------------------------------------
     Event wiring
     ---------------------------------------------------------- */
  function wireEvents() {
    // Hero actions
    $("#btn-start-watching").addEventListener("click", () => {
      showToast("Starting at #1 in story-chronological order");
    });
    $("#btn-continue-watching").addEventListener("click", () => {
      const next = TIMELINE.filter(isReleased).find((i) => !isWatched(i));
      if (!next) showToast("You've completed every released title — amazing!");
      else jumpToTitle(next.id);
    });
    $("#btn-open-binge").addEventListener("click", () => openDialog("binge-dialog"));
    $("#btn-open-quiz").addEventListener("click", () => {
      document.getElementById("quiz").scrollIntoView({ behavior: "smooth" });
      setTimeout(() => $("#quiz-app button")?.focus(), 450);
    });
    $("#btn-reset-progress").addEventListener("click", () => openDialog("reset-dialog"));

    // Timeline search / filters
    $("#timeline-search").addEventListener("input", (e) => {
      filters.query = e.target.value;
      applyFilters();
    });
    $$(".chip").forEach((chip) => chip.addEventListener("click", () => {
      filters.type = chip.dataset.type;
      $$(".chip").forEach((c) => {
        const active = c === chip;
        c.classList.toggle("is-active", active);
        c.setAttribute("aria-pressed", String(active));
      });
      applyFilters();
    }));
    $("#phase-filter").addEventListener("change", (e) => {
      filters.phase = e.target.value;
      applyFilters();
    });
    $("#sort-select").addEventListener("change", (e) => {
      filters.sort = e.target.value;
      applyFilters();
    });
    $("#btn-expand-all").addEventListener("click", () => {
      expandAllOn = !expandAllOn;
      expanded.clear();
      renderTimeline();
    });
    $("#btn-clear-filters").addEventListener("click", clearFilters);
    $("#btn-empty-clear").addEventListener("click", clearFilters);
    $("#btn-clear-guide").addEventListener("click", () => {
      filters.guide = null;
      renderGuides();
      renderTimeline();
    });

    // Delegated clicks for cards, cross-links, guides, quiz, dialogs
    document.addEventListener("click", (e) => {
      const closeBtn = e.target.closest("[data-close-dialog]");
      if (closeBtn) { closeDialog(closeBtn.dataset.closeDialog); return; }

      const jump = e.target.closest("[data-jump]");
      if (jump) { jumpToTitle(jump.dataset.jump); return; }

      const guide = e.target.closest("[data-guide]");
      if (guide) {
        filters.guide = guide.dataset.guide;
        filters.query = "";
        filters.type = "all";
        filters.phase = "all";
        $("#timeline-search").value = "";
        $("#phase-filter").value = "all";
        $$(".chip").forEach((c) => {
          const active = c.dataset.type === "all";
          c.classList.toggle("is-active", active);
          c.setAttribute("aria-pressed", String(active));
        });
        renderGuides();
        renderTimeline();
        document.getElementById("timeline").scrollIntoView({ behavior: "smooth" });
        const g = GUIDES.find((x) => x.id === guide.dataset.guide);
        showToast(`Guide applied: ${g ? g.name : ""}`);
        return;
      }

      const watch = e.target.closest("[data-watch]");
      if (watch && !watch.disabled) { toggleWatched(watch.dataset.watch); return; }

      const details = e.target.closest("[data-details]");
      if (details) {
        const id = details.dataset.details;
        const open = expandAllOn ? false : (expanded.has(id) ? false : true);
        if (expandAllOn) {
          expandAllOn = false;
          expanded.clear();
          getFilteredTimeline().forEach((i) => expanded.add(i.id));
        }
        if (open) expanded.add(id); else expanded.delete(id);
        renderTimeline();
        const btn = document.querySelector(`[data-details="${id}"]`);
        if (btn) btn.focus();
        return;
      }

      const epAll = e.target.closest("[data-ep-all]");
      if (epAll) { setAllEpisodes(epAll.dataset.epAll, epAll.dataset.checked === "true"); return; }

      if (e.target.closest("[data-quiz-start]")) {
        quiz = { active: true, index: 0, score: 0, selected: null, done: false };
        renderQuiz();
        return;
      }
      const opt = e.target.closest("[data-quiz-opt]");
      if (opt && quiz.active && quiz.selected === null) {
        const q = QUESTIONS[quiz.index];
        const pick = Number(opt.dataset.quizOpt);
        quiz.selected = pick;
        if (pick === q.answer) quiz.score++;
        renderQuiz();
        return;
      }
      if (e.target.closest("[data-quiz-next]")) {
        if (quiz.index < QUESTIONS.length - 1) {
          quiz.index++;
          quiz.selected = null;
        } else {
          quiz.active = false;
          quiz.done = true;
          if (state.bestQuiz == null || quiz.score > state.bestQuiz) {
            state.bestQuiz = quiz.score;
            saveState();
          }
        }
        renderQuiz();
        return;
      }
    });

    // Episode checklists (change event)
    document.addEventListener("change", (e) => {
      const box = e.target.closest("input[data-episode]");
      if (box) setEpisode(box.dataset.episode, Number(box.dataset.index), box.checked);
    });

    // Dialogs: backdrop click
    $$("dialog.modal").forEach((dlg) => dlg.addEventListener("click", (e) => {
      if (e.target === dlg) closeDialog(dlg.id);
    }));

    // Binge form
    $("#binge-form").addEventListener("submit", (e) => {
      e.preventDefault();
      buildBingeSchedule();
    });
    $("#binge-dialog").addEventListener("close", () => {
      $("#binge-results").hidden = true;
      $("#binge-results").innerHTML = "";
    });

    // Reset confirmation
    $("#btn-confirm-reset").addEventListener("click", () => {
      try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
      state = defaultState();
      expanded.clear();
      expandAllOn = false;
      quiz = { active: false, index: 0, score: 0, selected: null, done: false };
      clearFilters();
      renderHome();
      renderGuides();
      renderQuiz();
      closeDialog("reset-dialog");
      showToast("All watch progress has been reset");
    });

    // Sticky nav active section highlighting
    const navLinks = $$(".main-nav a");
    const sections = navLinks.map((a) => document.getElementById(a.getAttribute("href").slice(1))).filter(Boolean);
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            navLinks.forEach((a) => a.classList.toggle("is-current", a.getAttribute("href") === "#" + entry.target.id));
          }
        });
      }, { rootMargin: "-20% 0px -70% 0px" });
      sections.forEach((s) => io.observe(s));
    }

    // Drag-to-scroll navigation for mouse users (touch swipes work natively)
    const nav = $("#main-nav");
    let dragging = false, startX = 0, startScroll = 0;
    nav.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse") return;
      dragging = true; startX = e.clientX; startScroll = nav.scrollLeft;
    });
    window.addEventListener("pointermove", (e) => {
      if (dragging) nav.scrollLeft = startScroll - (e.clientX - startX);
    });
    window.addEventListener("pointerup", () => { dragging = false; });
  }

  /* ----------------------------------------------------------
     Init
     ---------------------------------------------------------- */
  function init() {
    loadState();
    // Enrich timeline objects with order (used by artwork & cards)
    TIMELINE.forEach((item, idx) => { item.order = idx + 1; });

    const today = new Date();
    $("#binge-start").value = isoLocal(today);
    $("#binge-start").min = isoLocal(today);

    renderHome();
    renderTimeline();
    renderCharacters();
    renderStones();
    renderEvents();
    renderGuides();
    renderTheories();
    renderComics();
    renderQuiz();
    wireEvents();
    attachImageFallbacks();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
