const state = {
  manifest: null,
  song: null,
  activeSectionId: null,
  chordFilter: "all", // "all" | "section"
  highlightedChordId: null,
  tabSize: 14,
  scrolling: false,
  scrollSpeed: 1.0,
  scrollCarry: 0,
  lastRafTime: 0,
  ytReady: false,
  ytPlayer: null,
  pendingCue: null,
  playbackRate: 1,
  loopRange: null, // { start, end, label }
  loopTimer: null,
};

const els = {
  picker: document.getElementById("song-picker"),
  downloadTxt: document.getElementById("download-txt"),
  title: document.getElementById("song-title"),
  subtitle: document.getElementById("song-subtitle"),
  facts: document.getElementById("song-facts"),
  notes: document.getElementById("song-notes"),
  sectionStrip: document.getElementById("section-strip"),
  chordRow: document.getElementById("chord-row"),
  chordTip: document.getElementById("chord-tip"),
  filterAll: document.getElementById("filter-all-chords"),
  filterSec: document.getElementById("filter-sec-chords"),
  clearHighlight: document.getElementById("clear-chord-highlight"),
  tabSheet: document.getElementById("tab-sheet"),
  sourceLink: document.getElementById("source-video-link"),
  btnScroll: document.getElementById("btn-scroll"),
  btnScrollLabel: document.getElementById("btn-scroll-label"),
  scrollSpeed: document.getElementById("scroll-speed"),
  scrollSpeedVal: document.getElementById("scroll-speed-val"),
  btnFontDown: document.getElementById("btn-font-down"),
  btnFontUp: document.getElementById("btn-font-up"),
  btnVideo: document.getElementById("btn-video"),
  btnTheme: document.getElementById("btn-theme"),
  popover: document.getElementById("chord-popover"),
  popoverName: document.getElementById("popover-name"),
  popoverSvg: document.getElementById("popover-svg"),
  popoverNote: document.getElementById("popover-note"),
  popoverClose: document.getElementById("popover-close"),
  videoDock: document.getElementById("video-dock"),
  dockStatus: document.getElementById("dock-status"),
  dockClose: document.getElementById("dock-close"),
  dockRewind: document.getElementById("dock-rewind"),
  dockLoopClear: document.getElementById("dock-loop-clear"),
};

function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function escapeHtml(str) {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/**
 * Render crisp SVG guitar fretboard diagram.
 * frets: 6-element array [E, A, D, G, B, e] where -1 = muted (x), 0 = open (o), >0 = fret number
 */
function renderChordSvg(chord, compact = true) {
  const w = compact ? 92 : 126;
  const h = compact ? 98 : 130;
  const left = compact ? 22 : 30;
  const top = compact ? 18 : 22;
  const gridW = compact ? 58 : 80;
  const gridH = compact ? 66 : 90;
  const numFrets = 4;
  const sx = gridW / 5;
  const sy = gridH / numFrets;
  const baseFret = chord.baseFret || 1;
  const r = compact ? 5.3 : 7.0;

  let parts = [];

  // Nut or base fret label
  if (baseFret === 1) {
    parts.push(`<line x1="${left}" y1="${top}" x2="${left + gridW}" y2="${top}" stroke="currentColor" stroke-width="2.6" />`);
  } else {
    parts.push(`<line x1="${left}" y1="${top}" x2="${left + gridW}" y2="${top}" stroke="currentColor" stroke-opacity="0.35" stroke-width="1.2" />`);
    parts.push(
      `<text x="${left - 5}" y="${top + sy * 0.68}" text-anchor="end" font-size="${compact ? 9 : 11}" font-family="var(--font-mono)" fill="currentColor" opacity="0.72">${baseFret}fr</text>`
    );
  }

  // Horizontal fret lines
  for (let f = 1; f <= numFrets; f++) {
    const y = top + f * sy;
    parts.push(`<line x1="${left}" y1="${y}" x2="${left + gridW}" y2="${y}" stroke="currentColor" stroke-opacity="0.22" stroke-width="1" />`);
  }

  // Vertical string lines (E A D G B e)
  for (let s = 0; s < 6; s++) {
    const x = left + s * sx;
    parts.push(`<line x1="${x}" y1="${top}" x2="${x}" y2="${top + gridH}" stroke="currentColor" stroke-opacity="0.34" stroke-width="1" />`);
  }

  // Barre bar if specified
  if (chord.barre) {
    const relFret = chord.barre.fret - baseFret + 1;
    if (relFret >= 1 && relFret <= numFrets) {
      const y = top + (relFret - 0.5) * sy;
      const x1 = left + (chord.barre.fromString - 1) * sx;
      const x2 = left + (chord.barre.toString - 1) * sx;
      parts.push(
        `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="var(--accent)" stroke-width="${r * 1.65}" stroke-linecap="round" opacity="0.28" />`
      );
    }
  }

  // Open / muted markers and fretted dots
  const fingers = chord.fingers || [0, 0, 0, 0, 0, 0];
  chord.frets.forEach((fret, s) => {
    const x = left + s * sx;
    if (fret === -1) {
      parts.push(
        `<text x="${x}" y="${top - 5}" text-anchor="middle" font-size="${compact ? 9 : 11}" font-family="var(--font-sans)" fill="currentColor" opacity="0.55">×</text>`
      );
    } else if (fret === 0) {
      parts.push(
        `<circle cx="${x}" cy="${top - 8}" r="${compact ? 3.1 : 3.8}" fill="none" stroke="currentColor" stroke-width="1.2" opacity="0.72" />`
      );
    } else {
      const rel = fret - baseFret + 1;
      if (rel >= 1 && rel <= numFrets) {
        const y = top + (rel - 0.5) * sy;
        parts.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="var(--ink)" />`);
        const fnum = fingers[s];
        if (fnum) {
          parts.push(
            `<text x="${x}" y="${y + (compact ? 2.8 : 3.6)}" text-anchor="middle" font-size="${compact ? 7.8 : 9.8}" font-weight="600" font-family="var(--font-sans)" fill="var(--paper)">${fnum}</text>`
          );
        }
      }
    }
  });

  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${parts.join("")}</svg>`;
}

/**
 * Syntax-color one ASCII tab line so fret numbers pop cleanly against muted dashes.
 */
function formatTabLine(line) {
  const stringName = line.slice(0, 1);
  const rest = line.slice(1);
  const tokens = rest.match(/\|+|\-+|[^|\-]+/g) || [];
  const rendered = tokens
    .map((tok) => {
      if (tok[0] === "-") return `<span class="t-dash">${tok}</span>`;
      if (tok[0] === "|") return `<span class="t-bar">${tok}</span>`;
      return `<span class="t-note">${escapeHtml(tok)}</span>`;
    })
    .join("");
  return `<span class="t-str">${escapeHtml(stringName)}</span>${rendered}`;
}

function buildDownloadTxt(song) {
  const out = [];
  out.push(`${song.title} — ${song.subtitle || song.artist}`);
  out.push(`Composer: ${song.artist} | Arrangement: ${song.arranger} | Tuning: ${song.tuning} | Capo: ${song.capo}`);
  if (song.youtubeUrl) out.push(`Video: ${song.youtubeUrl}`);
  out.push("");
  song.sections.forEach((sec) => {
    out.push("===============================================================================");
    out.push(`${sec.title} (${sec.key}) [${fmtTime(sec.startSec)} - ${fmtTime(sec.endSec)}]`);
    out.push(sec.goal);
    out.push("===============================================================================");
    out.push("");
    sec.blocks.forEach((blk) => {
      const chordsLine = (blk.chordTags || []).map((t) => t.label).join("  |  ");
      out.push(`[Page ${String(blk.page).padStart(2, "0")} | ${blk.ts}]  ${chordsLine}`);
      blk.lines.forEach((l) => out.push(l));
      out.push("");
    });
  });
  return out.join("\n");
}

function renderChordDeck() {
  const song = state.song;
  if (!song) return;
  let ids = Object.keys(song.chords);
  if (state.chordFilter === "section" && state.activeSectionId) {
    const sec = song.sections.find((s) => s.id === state.activeSectionId);
    if (sec && sec.chordsUsed && sec.chordsUsed.length) {
      ids = sec.chordsUsed.filter((id) => song.chords[id]);
    }
  }

  els.chordRow.innerHTML = ids
    .map((id) => {
      const c = song.chords[id];
      const active = state.highlightedChordId === id ? " active" : "";
      return `
        <button type="button" class="chord-item${active}" data-chord-id="${id}" title="${escapeHtml(c.subtitle || c.name)}">
          <span class="chord-item-name">${escapeHtml(c.name)}</span>
          ${renderChordSvg(c, true)}
        </button>
      `;
    })
    .join("");

  els.chordRow.querySelectorAll(".chord-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const cid = btn.dataset.chordId;
      toggleChordHighlight(cid);
    });
  });
}

function toggleChordHighlight(chordId) {
  if (state.highlightedChordId === chordId) {
    state.highlightedChordId = null;
  } else {
    state.highlightedChordId = chordId;
  }
  applyChordHighlight();
}

function applyChordHighlight() {
  const cid = state.highlightedChordId;
  els.clearHighlight.classList.toggle("hidden", !cid);

  if (cid && state.song.chords[cid]) {
    const c = state.song.chords[cid];
    els.chordTip.innerHTML = `<strong>${escapeHtml(c.name)}</strong> — ${escapeHtml(c.note || c.subtitle || "")}`;
  } else {
    els.chordTip.textContent = "Click any grip diagram or chord label above a bar to inspect fingerings and highlight where it appears.";
  }

  els.chordRow.querySelectorAll(".chord-item").forEach((el) => {
    el.classList.toggle("active", el.dataset.chordId === cid);
  });

  els.tabSheet.querySelectorAll(".staff-block").forEach((blk) => {
    const ids = (blk.dataset.chords || "").split(",");
    blk.classList.toggle("chord-match", Boolean(cid && ids.includes(cid)));
  });

  els.tabSheet.querySelectorAll(".chord-tag").forEach((tag) => {
    tag.classList.toggle("active", Boolean(cid && tag.dataset.chordId === cid));
  });
}

function showChordPopover(chordId, anchorEl) {
  const chord = state.song?.chords?.[chordId];
  if (!chord) return;
  els.popoverName.textContent = `${chord.name}${chord.subtitle ? ` · ${chord.subtitle}` : ""}`;
  els.popoverSvg.innerHTML = renderChordSvg(chord, false);
  els.popoverNote.textContent = chord.note || "";
  els.popover.classList.remove("hidden");

  const rect = anchorEl.getBoundingClientRect();
  const popW = 224;
  const popH = els.popover.offsetHeight || 220;
  let left = Math.min(window.innerWidth - popW - 12, Math.max(12, rect.left));
  let top = rect.bottom + 8;
  if (top + popH > window.innerHeight - 12) {
    top = Math.max(12, rect.top - popH - 8);
  }
  els.popover.style.left = `${left}px`;
  els.popover.style.top = `${top}px`;
}

function hideChordPopover() {
  els.popover.classList.add("hidden");
}

function renderSong(song) {
  state.song = song;
  state.activeSectionId = song.sections[0]?.id || null;
  state.highlightedChordId = null;

  document.title = `${song.title} · Tabs · Ryan Foo`;
  els.title.textContent = song.title;
  els.subtitle.textContent = `${song.subtitle || ""} · ${song.artist}${song.arranger ? ` · Arr. ${song.arranger}` : ""}`;
  els.facts.innerHTML = `
    <span>Tuning <strong>${escapeHtml(song.tuning)}</strong></span>
    <span>Capo <strong>${escapeHtml(song.capo || "None")}</strong></span>
    <span>Length <strong>${escapeHtml(song.duration || "")}</strong></span>
  `;
  els.notes.textContent = song.notes || "";
  els.notes.classList.toggle("hidden", !song.notes);
  els.sourceLink.href = song.youtubeUrl || `https://www.youtube.com/watch?v=${song.youtubeId}`;

  // Build downloadable .txt blob
  const txtBlob = new Blob([buildDownloadTxt(song)], { type: "text/plain;charset=utf-8" });
  els.downloadTxt.href = URL.createObjectURL(txtBlob);
  els.downloadTxt.download = `${song.slug}-practice-tab.txt`;

  // Section pills
  els.sectionStrip.innerHTML = song.sections
    .map(
      (sec, i) => `
      <button type="button" class="sec-pill${i === 0 ? " active" : ""}" data-sec-id="${sec.id}">
        <span>${escapeHtml(sec.shortTitle || sec.title)}</span>
        <span class="sec-pill-ts">${fmtTime(sec.startSec)}</span>
      </button>
    `
    )
    .join("");

  els.sectionStrip.querySelectorAll(".sec-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      const id = pill.dataset.secId;
      const target = document.getElementById(id);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      setActiveSection(id);
    });
  });

  // Tab sections
  els.tabSheet.innerHTML = song.sections
    .map((sec) => {
      const blocksHtml = sec.blocks
        .map((blk, bIdx) => {
          const chordIds = [...new Set((blk.chordTags || []).map((t) => t.chordId).filter(Boolean))];
          const tagsHtml = (blk.chordTags || [])
            .map((t, idx) => {
              const sep = idx > 0 ? `<span class="bar-sep" aria-hidden="true">|</span>` : "";
              return `${sep}<button type="button" class="chord-tag" data-chord-id="${t.chordId || ""}">${escapeHtml(t.label)}</button>`;
            })
            .join("");

          const tabHtml = blk.lines.map(formatTabLine).join("\n");
          const srcBtn = blk.sourceImage
            ? `<button type="button" class="source-toggle" data-src="${escapeHtml(blk.sourceImage)}" data-page="${blk.page}">Source</button>`
            : "";

          return `
            <div class="staff-block" data-chords="${chordIds.join(",")}" data-block-key="${sec.id}-${bIdx}">
              <div class="staff-meta">
                <div class="staff-chords">${tagsHtml}</div>
                <div class="staff-tools">
                  <button type="button" class="ts-btn" data-seek="${blk.sec}" title="Jump video to ${blk.ts}">p.${String(blk.page).padStart(2, "0")} · ${escapeHtml(blk.ts)}</button>
                  ${srcBtn}
                </div>
              </div>
              <div class="tab-scroll">
                <pre class="tab-pre">${tabHtml}</pre>
              </div>
              <div class="source-frame-box hidden"></div>
            </div>
          `;
        })
        .join("");

      return `
        <section class="tab-section" id="${sec.id}" data-start="${sec.startSec}" data-end="${sec.endSec}">
          <div class="section-header">
            <div class="section-title-group">
              <h2>${escapeHtml(sec.title)}</h2>
              <span class="section-key">${escapeHtml(sec.key)} · ${fmtTime(sec.startSec)}–${fmtTime(sec.endSec)}</span>
            </div>
            <div class="section-actions">
              <button type="button" class="ctrl-btn btn-play-sec" data-start="${sec.startSec}" data-title="${escapeHtml(sec.shortTitle || sec.title)}">Play ${fmtTime(sec.startSec)}</button>
              <button type="button" class="ctrl-btn btn-loop-sec" data-start="${sec.startSec}" data-end="${sec.endSec}" data-title="${escapeHtml(sec.shortTitle || sec.title)}">Loop</button>
            </div>
          </div>
          <p class="section-goal">${escapeHtml(sec.goal)}</p>
          ${blocksHtml}
        </section>
      `;
    })
    .join("");

  // Wire section buttons, chord tags, timestamps, and inline source toggles
  els.tabSheet.querySelectorAll(".btn-play-sec").forEach((btn) => {
    btn.addEventListener("click", () => {
      clearLoop();
      cueVideo(Number(btn.dataset.start), btn.dataset.title);
    });
  });

  els.tabSheet.querySelectorAll(".btn-loop-sec").forEach((btn) => {
    btn.addEventListener("click", () => {
      const start = Number(btn.dataset.start);
      const end = Number(btn.dataset.end);
      const label = btn.dataset.title;
      if (state.loopRange && state.loopRange.start === start && state.loopRange.end === end) {
        clearLoop();
      } else {
        setLoop(start, end, label);
      }
    });
  });

  els.tabSheet.querySelectorAll(".ts-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      clearLoop();
      cueVideo(Number(btn.dataset.seek), `Page cue ${btn.textContent}`);
    });
  });

  els.tabSheet.querySelectorAll(".chord-tag").forEach((btn) => {
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const cid = btn.dataset.chordId;
      if (!cid) return;
      state.highlightedChordId = cid;
      applyChordHighlight();
      showChordPopover(cid, btn);
    });
  });

  els.tabSheet.querySelectorAll(".source-toggle").forEach((btn) => {
    btn.addEventListener("click", () => {
      const block = btn.closest(".staff-block");
      const box = block.querySelector(".source-frame-box");
      const isOpen = !box.classList.contains("hidden");
      if (isOpen) {
        box.classList.add("hidden");
        btn.classList.remove("open");
        btn.textContent = "Source";
      } else {
        if (!box.querySelector("img")) {
          const img = document.createElement("img");
          img.src = `./${btn.dataset.src}`;
          img.alt = `Original video frame for page ${btn.dataset.page}`;
          img.loading = "lazy";
          box.appendChild(img);
        }
        box.classList.remove("hidden");
        btn.classList.add("open");
        btn.textContent = "Hide source";
      }
    });
  });

  renderChordDeck();
  applyChordHighlight();
  setupSectionObserver();
}

let sectionObserver = null;
function setupSectionObserver() {
  if (sectionObserver) sectionObserver.disconnect();
  sectionObserver = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((e) => e.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible.length) {
        setActiveSection(visible[0].target.id);
      }
    },
    { rootMargin: "-120px 0px -60% 0px", threshold: 0 }
  );
  els.tabSheet.querySelectorAll(".tab-section").forEach((sec) => sectionObserver.observe(sec));
}

function setActiveSection(id) {
  if (state.activeSectionId === id) return;
  state.activeSectionId = id;
  els.sectionStrip.querySelectorAll(".sec-pill").forEach((p) => {
    p.classList.toggle("active", p.dataset.secId === id);
  });
  if (state.chordFilter === "section") {
    renderChordDeck();
  }
}

/* Auto-scroll engine */
function toggleAutoScroll(forceState) {
  state.scrolling = typeof forceState === "boolean" ? forceState : !state.scrolling;
  els.btnScroll.classList.toggle("active", state.scrolling);
  els.btnScrollLabel.textContent = state.scrolling ? "Scrolling" : "Scroll";
  if (state.scrolling) {
    state.lastRafTime = performance.now();
    state.scrollCarry = 0;
    requestAnimationFrame(stepAutoScroll);
  }
}

function stepAutoScroll(now) {
  if (!state.scrolling) return;
  const dt = Math.min(0.1, (now - state.lastRafTime) / 1000);
  state.lastRafTime = now;
  // Base 26 px/sec at 1.0x feels natural for acoustic fingerstyle
  state.scrollCarry += dt * 26 * state.scrollSpeed;
  if (state.scrollCarry >= 1) {
    const px = Math.floor(state.scrollCarry);
    state.scrollCarry -= px;
    window.scrollBy(0, px);
  }
  const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
  if (atBottom) {
    toggleAutoScroll(false);
    return;
  }
  requestAnimationFrame(stepAutoScroll);
}

/* YouTube IFrame API (lazy loaded on first video action) */
let ytScriptRequested = false;
function ensureYouTubeApi() {
  if (state.ytReady) return;
  if (!ytScriptRequested) {
    ytScriptRequested = true;
    window.onYouTubeIframeAPIReady = () => {
      state.ytReady = true;
      initOrCuePlayer();
    };
    const tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(tag);
  }
}

function initOrCuePlayer() {
  if (!state.ytReady || !state.song) return;
  if (!state.ytPlayer) {
    state.ytPlayer = new window.YT.Player("yt-player", {
      videoId: state.song.youtubeId,
      playerVars: { rel: 0, modestbranding: 1, playsinline: 1 },
      events: {
        onReady: () => {
          state.ytPlayer.setPlaybackRate(state.playbackRate);
          if (state.pendingCue !== null) {
            state.ytPlayer.seekTo(state.pendingCue, true);
            state.ytPlayer.playVideo();
            state.pendingCue = null;
          }
        },
      },
    });
  } else if (state.pendingCue !== null) {
    state.ytPlayer.seekTo(state.pendingCue, true);
    state.ytPlayer.setPlaybackRate(state.playbackRate);
    state.ytPlayer.playVideo();
    state.pendingCue = null;
  }
}

function openVideoDock() {
  els.videoDock.classList.remove("hidden");
  els.btnVideo.classList.add("active");
  ensureYouTubeApi();
  if (state.ytReady) initOrCuePlayer();
}

function closeVideoDock() {
  els.videoDock.classList.add("hidden");
  els.btnVideo.classList.remove("active");
  if (state.ytPlayer && typeof state.ytPlayer.pauseVideo === "function") {
    state.ytPlayer.pauseVideo();
  }
}

function cueVideo(sec, label) {
  els.dockStatus.textContent = label ? `${label} · ${fmtTime(sec)}` : `At ${fmtTime(sec)}`;
  state.pendingCue = sec;
  openVideoDock();
  if (state.ytPlayer && typeof state.ytPlayer.seekTo === "function") {
    state.ytPlayer.seekTo(sec, true);
    state.ytPlayer.setPlaybackRate(state.playbackRate);
    state.ytPlayer.playVideo();
    state.pendingCue = null;
  }
}

function setLoop(start, end, label) {
  state.loopRange = { start, end, label };
  els.dockLoopClear.classList.remove("hidden");
  els.tabSheet.querySelectorAll(".btn-loop-sec").forEach((b) => {
    const match = Number(b.dataset.start) === start && Number(b.dataset.end) === end;
    b.classList.toggle("active", match);
    b.textContent = match ? "Looping" : "Loop";
  });
  cueVideo(start, `Loop: ${label} (${fmtTime(start)}–${fmtTime(end)})`);
  if (state.loopTimer) clearInterval(state.loopTimer);
  state.loopTimer = setInterval(() => {
    if (!state.loopRange || !state.ytPlayer || typeof state.ytPlayer.getCurrentTime !== "function") return;
    const t = state.ytPlayer.getCurrentTime();
    if (t >= state.loopRange.end || t < state.loopRange.start - 1) {
      state.ytPlayer.seekTo(state.loopRange.start, true);
    }
  }, 300);
}

function clearLoop() {
  state.loopRange = null;
  if (state.loopTimer) {
    clearInterval(state.loopTimer);
    state.loopTimer = null;
  }
  els.dockLoopClear.classList.add("hidden");
  els.tabSheet.querySelectorAll(".btn-loop-sec").forEach((b) => {
    b.classList.remove("active");
    b.textContent = "Loop";
  });
}

/* Theme & font size */
function toggleTheme() {
  const isDark = document.documentElement.dataset.theme === "dark";
  document.documentElement.dataset.theme = isDark ? "light" : "dark";
  els.btnTheme.textContent = isDark ? "Night" : "Paper";
  els.btnTheme.classList.toggle("active", !isDark);
  try {
    localStorage.setItem("tabs-theme", document.documentElement.dataset.theme);
  } catch {}
}

function adjustTabSize(delta) {
  state.tabSize = Math.min(20, Math.max(10, state.tabSize + delta));
  document.documentElement.style.setProperty("--tab-size", `${state.tabSize}px`);
}

/* Wire global UI controls */
els.btnScroll.addEventListener("click", () => toggleAutoScroll());
els.scrollSpeed.addEventListener("input", () => {
  state.scrollSpeed = Number(els.scrollSpeed.value);
  els.scrollSpeedVal.textContent = `${state.scrollSpeed.toFixed(1)}×`;
});
els.btnFontDown.addEventListener("click", () => adjustTabSize(-1));
els.btnFontUp.addEventListener("click", () => adjustTabSize(1));
els.btnTheme.addEventListener("click", toggleTheme);
els.btnVideo.addEventListener("click", () => {
  if (els.videoDock.classList.contains("hidden")) openVideoDock();
  else closeVideoDock();
});
els.dockClose.addEventListener("click", closeVideoDock);
els.dockLoopClear.addEventListener("click", clearLoop);
els.dockRewind.addEventListener("click", () => {
  if (state.ytPlayer && typeof state.ytPlayer.getCurrentTime === "function") {
    const t = Math.max(0, state.ytPlayer.getCurrentTime() - 5);
    state.ytPlayer.seekTo(t, true);
  }
});

document.querySelectorAll(".speed-pills .pill-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const rate = Number(btn.dataset.rate);
    state.playbackRate = rate;
    document.querySelectorAll(".speed-pills .pill-btn").forEach((b) => {
      b.classList.toggle("active", b === btn);
    });
    if (state.ytPlayer && typeof state.ytPlayer.setPlaybackRate === "function") {
      state.ytPlayer.setPlaybackRate(rate);
    }
  });
});

els.filterAll.addEventListener("click", () => {
  state.chordFilter = "all";
  els.filterAll.classList.add("active");
  els.filterSec.classList.remove("active");
  renderChordDeck();
});
els.filterSec.addEventListener("click", () => {
  state.chordFilter = "section";
  els.filterSec.classList.add("active");
  els.filterAll.classList.remove("active");
  renderChordDeck();
});
els.clearHighlight.addEventListener("click", () => {
  state.highlightedChordId = null;
  applyChordHighlight();
  hideChordPopover();
});
els.popoverClose.addEventListener("click", hideChordPopover);
document.addEventListener("click", (ev) => {
  if (!els.popover.contains(ev.target) && !ev.target.classList.contains("chord-tag")) {
    hideChordPopover();
  }
});

document.addEventListener("keydown", (ev) => {
  if (["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
  if (ev.code === "Space") {
    ev.preventDefault();
    toggleAutoScroll();
  } else if (ev.key === "]") {
    state.scrollSpeed = Math.min(2.6, +(state.scrollSpeed + 0.1).toFixed(1));
    els.scrollSpeed.value = String(state.scrollSpeed);
    els.scrollSpeedVal.textContent = `${state.scrollSpeed.toFixed(1)}×`;
  } else if (ev.key === "[") {
    state.scrollSpeed = Math.max(0.4, +(state.scrollSpeed - 0.1).toFixed(1));
    els.scrollSpeed.value = String(state.scrollSpeed);
    els.scrollSpeedVal.textContent = `${state.scrollSpeed.toFixed(1)}×`;
  } else if (ev.key === "v" || ev.key === "V") {
    if (els.videoDock.classList.contains("hidden")) openVideoDock();
    else closeVideoDock();
  } else if (ev.key === "d" || ev.key === "D") {
    toggleTheme();
  } else if (ev.key === "Escape") {
    hideChordPopover();
  }
});

/* Load library manifest & initial song */
async function loadSongBySlug(slug) {
  const entry = state.manifest.songs.find((s) => s.slug === slug) || state.manifest.songs[0];
  if (!entry) return;
  const res = await fetch(`./${entry.file}`);
  const song = await res.json();
  if (state.ytPlayer && typeof state.ytPlayer.cueVideoById === "function") {
    clearLoop();
    state.ytPlayer.cueVideoById(song.youtubeId);
  }
  const url = new URL(window.location.href);
  url.searchParams.set("song", entry.slug);
  window.history.replaceState({}, "", url);
  renderSong(song);
}

async function boot() {
  try {
    const savedTheme = localStorage.getItem("tabs-theme");
    if (savedTheme === "dark") {
      document.documentElement.dataset.theme = "dark";
      els.btnTheme.textContent = "Paper";
      els.btnTheme.classList.add("active");
    }
  } catch {}

  const res = await fetch("./songs/manifest.json");
  state.manifest = await res.json();

  els.picker.innerHTML = state.manifest.songs
    .map((s) => `<option value="${escapeHtml(s.slug)}">${escapeHtml(s.title)} — ${escapeHtml(s.arranger || s.artist)}</option>`)
    .join("");

  els.picker.addEventListener("change", () => loadSongBySlug(els.picker.value));

  const params = new URLSearchParams(window.location.search);
  const initialSlug = params.get("song") || state.manifest.songs[0]?.slug;
  if (initialSlug) {
    els.picker.value = initialSlug;
    await loadSongBySlug(initialSlug);
  }
}

boot().catch((err) => {
  els.title.textContent = "Could not load tab library";
  els.subtitle.textContent = String(err);
});
