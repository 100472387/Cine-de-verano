import { escapeHtml, sanitizeHttpUrl, showToast } from "../utils.js";
import { FALLBACK_POSTER } from "./app-constants.js";

export function createRandomizer({ getScheduleMovies, getSharedMovies }) {
  const modal = document.getElementById("randomizer-modal");
  const grid = document.getElementById("randomizer-grid");
  const resultBox = document.getElementById("randomizer-result-box");
  const result = document.getElementById("randomizer-result");
  let isRunning = false;
  let activeMovies = [];

  function openWithMovies(movies, textOnly) {
    if (!Array.isArray(movies) || movies.length < 2) {
      showToast("Añade al menos 2 películas para poder aleatorizar.", "info");
      return;
    }

    activeMovies = movies;
    grid.innerHTML = movies.map((movie, index) => {
      const title = escapeHtml(movie.title || "");
      const image = escapeHtml(sanitizeHttpUrl(movie.img, FALLBACK_POSTER));
      return '<div class="randomizer-item ' + (textOnly ? "no-poster" : "") + '" data-index="' + index + '">'
        + (textOnly ? "<span>" + title + "</span>" : '<img src="' + image + '" alt="">')
        + "</div>";
    }).join("");
    resultBox?.classList.add("hidden");
    modal?.classList.add("show");
    document.body.style.overflow = "hidden";
  }

  function close() {
    modal?.classList.remove("show");
    document.body.style.overflow = "";
  }

  function spin() {
    if (isRunning || !activeMovies.length) return;
    const items = grid.querySelectorAll(".randomizer-item");
    if (!items.length) return;

    isRunning = true;
    let step = 0;
    const totalSteps = 40 + Math.floor(Math.random() * 20);
    let speed = 50;

    const next = () => {
      items.forEach((item) => item.classList.remove("highlight"));
      const index = step % items.length;
      items[index].classList.add("highlight");

      if (step < totalSteps) {
        step += 1;
        if (step > totalSteps * 0.7) speed += 15;
        window.setTimeout(next, speed);
        return;
      }

      items[index].classList.add("winner");
      if (result) result.textContent = activeMovies[index]?.title || "---";
      resultBox?.classList.remove("hidden");
      isRunning = false;
    };

    items.forEach((item) => item.classList.remove("winner", "highlight"));
    resultBox?.classList.add("hidden");
    next();
  }

  function reset() {
    grid.querySelectorAll(".randomizer-item").forEach((item) => item.classList.remove("winner", "highlight"));
    resultBox?.classList.add("hidden");
  }

  function init() {
    document.getElementById("close-randomizer")?.addEventListener("click", close);
    document.getElementById("mobile-randomizer-btn")?.addEventListener("click", (event) => {
      event.stopPropagation();
      const { movies, isShared } = getScheduleMovies();
      openWithMovies(movies, isShared);
    });
    document.getElementById("web-randomizer-btn")?.addEventListener("click", (event) => {
      event.stopPropagation();
      openWithMovies(getSharedMovies(), true);
    });
    document.getElementById("run-randomizer")?.addEventListener("click", spin);
    document.getElementById("reset-randomizer")?.addEventListener("click", reset);
  }

  return { close, init, openWithMovies };
}
