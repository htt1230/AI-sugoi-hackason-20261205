"use strict";

const storageKey = "ohako-cho.songs.v1";
const searchForm = document.querySelector("#search");
const queryInput = document.querySelector("#query");
const artistInput = document.querySelector("#artist");
const results = document.querySelector("#results");
const status = document.querySelector("#search-status");
const more = document.querySelector("#more");
const manualForm = document.querySelector("#manual-form");
const savedList = document.querySelector("#saved");
const empty = document.querySelector("#empty");
const count = document.querySelector("#count");
const feedback = document.querySelector("#feedback");
const searchButton = searchForm.querySelector("button");
const pageSize = 10;
let candidates = [];
let shown = pageSize;
let feedbackTimer;

function normalize(value) {
  return value.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
}

function readSongs() {
  try {
    const songs = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    return Array.isArray(songs) ? songs.filter(song =>
      typeof song?.title === "string" && typeof song?.artist === "string") : [];
  } catch {
    return [];
  }
}

let songs = readSongs();

function isSameSong(first, second) {
  if (normalize(first.title) !== normalize(second.title)) return false;
  if (first.artistId && second.artistId) return first.artistId === second.artistId;
  return normalize(first.artist) === normalize(second.artist);
}

function renderFeedback(message) {
  clearTimeout(feedbackTimer);
  feedback.textContent = message;
  feedbackTimer = setTimeout(() => { feedback.textContent = ""; }, 3600);
}

function updateSongs(next) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    renderFeedback("保存できませんでした。ブラウザの保存設定を確認してください。");
    return false;
  }
  songs = next;
  renderSaved();
  syncCandidateButtons();
  return true;
}

function addSong(song) {
  if (songs.some(saved => isSameSong(saved, song))) {
    renderFeedback("この曲は登録済みです。");
    return false;
  }
  if (!updateSongs([song, ...songs])) return false;
  renderFeedback("「" + song.title + "」をおはこに追加しました。");
  return true;
}

function songRow(song) {
  const row = document.createElement("li");
  const info = document.createElement("div");
  info.className = "song-info";
  const title = document.createElement("strong");
  title.textContent = song.title;
  const artist = document.createElement("span");
  artist.textContent = song.artist;
  info.append(title, artist);
  const action = document.createElement("button");
  action.className = "secondary";
  action.type = "button";
  row.append(info, action);
  return { row, action };
}

function renderSaved() {
  count.textContent = songs.length + " 曲";
  empty.hidden = songs.length > 0;
  savedList.replaceChildren(...songs.map((song, index) => {
    const { row, action } = songRow(song);
    action.textContent = "削除";
    action.setAttribute("aria-label", song.title + "（" + song.artist + "）を削除");
    action.addEventListener("click", () => {
      if (updateSongs(songs.filter(item => item !== song))) {
        renderFeedback("「" + song.title + "」をおはこから削除しました。");
        const buttons = savedList.querySelectorAll("button");
        (buttons[Math.min(index, buttons.length - 1)] ?? queryInput).focus();
      }
    });
    return row;
  }));
}

function syncCandidateButtons() {
  Array.from(results.querySelectorAll("button")).forEach((button, index) => {
    const song = candidates[index];
    const added = songs.some(saved => isSameSong(saved, song));
    button.textContent = added ? "登録済み" : "追加";
    button.setAttribute("aria-label", song.title + "（" + song.artist + "）を" +
      (added ? "登録済み" : "追加"));
    if (added) button.setAttribute("aria-disabled", "true");
    else button.removeAttribute("aria-disabled");
  });
}

function renderCandidates() {
  results.replaceChildren(...candidates.slice(0, shown).map(song => {
    const { row, action } = songRow(song);
    action.addEventListener("click", () => {
      if (action.getAttribute("aria-disabled") !== "true") addSong(song);
    });
    return row;
  }));
  syncCandidateButtons();
  more.hidden = shown >= candidates.length;
}

searchForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (searchButton.disabled) return;
  const query = queryInput.value.trim();
  const artist = artistInput.value.trim();
  if (!query) {
    status.textContent = "曲名または歌手名を入力してください。";
    queryInput.focus();
    return;
  }
  queryInput.value = query;
  searchButton.disabled = true;
  results.setAttribute("aria-busy", "true");
  candidates = [];
  shown = pageSize;
  renderCandidates();
  status.textContent = "曲を検索しています…";
  try {
    const params = new URLSearchParams({ q: query, artist });
    const response = await fetch("/api/songs?" + params);
    const data = await response.json();
    if (!response.ok) throw new Error("Search failed");
    candidates = data.songs;
    status.textContent = candidates.length
      ? "「" + query + "」の候補から選んでください。"
      : "候補が見つかりませんでした。別の表記で検索するか、手入力で追加できます。";
    renderCandidates();
  } catch {
    status.textContent = "曲を検索できませんでした。少し待ってもう一度検索するか、手入力で追加できます。";
  } finally {
    searchButton.disabled = false;
    results.removeAttribute("aria-busy");
  }
});

more.addEventListener("click", () => {
  const oldCount = shown;
  shown += pageSize;
  renderCandidates();
  results.children[oldCount]?.querySelector("button")?.focus();
});

manualForm.addEventListener("submit", event => {
  event.preventDefault();
  const data = new FormData(manualForm);
  const title = data.get("title").trim();
  const artist = data.get("artist").trim();
  if (!title || !artist) {
    renderFeedback("曲名と歌手名を入力してください。");
    return;
  }
  if (addSong({ title, artist })) manualForm.reset();
});

window.addEventListener("storage", event => {
  if (event.key !== storageKey && event.key !== null) return;
  songs = readSongs();
  renderSaved();
  syncCandidateButtons();
});

renderSaved();
