import { db, doc, onSnapshot, runTransaction, setDoc } from "../firebase-config.js";
import {
  escapeHtml,
  normalizeLabel,
  runWithDisabledButton,
  sanitizeHttpUrl,
  showToast,
  truncateClean
} from "../utils.js";
import {
  FALLBACK_POSTER,
  MAX_CATEGORY_LABEL_LENGTH,
  MAX_MOVIE_DETAILS_LENGTH,
  MAX_MOVIE_TITLE_LENGTH,
  SHARED_CATEGORY_LABEL
} from "./app-constants.js";

export function createSchedule({
  state,
  fetchMovieData
}) {
  const dropdown = document.getElementById("dropdown-menu");
  const dropdownList = document.getElementById("dropdown-list");
  const moviesGrid = document.getElementById("movies-grid");
  const webMoviesGrid = document.getElementById("web-movies-grid");

  function isSharedCategory(label) {
    return normalizeLabel(label) === normalizeLabel(SHARED_CATEGORY_LABEL);
  }

  function ensureSharedCategory(list) {
    return Array.isArray(list)
      ? list.filter((day) => !isSharedCategory(day?.label))
      : [];
  }

  function sortMovies(movies) {
    return [...movies].sort((first, second) => {
      const firstVotes = Object.keys(first.votes || {}).length;
      const secondVotes = Object.keys(second.votes || {}).length;
      if (firstVotes !== secondVotes) return secondVotes - firstVotes;
      return (Number.parseFloat(second.rating) || 0) - (Number.parseFloat(first.rating) || 0);
    });
  }

  function movieCardHtml(movie, index, { compact = false, shared = false } = {}) {
    const votes = Object.keys(movie.votes || {}).length;
    const voted = Boolean(state.uid && movie.votes?.[state.uid]);
    const time = escapeHtml(movie.time || "");
    const title = escapeHtml(movie.title || "");
    const image = escapeHtml(sanitizeHttpUrl(movie.img, FALLBACK_POSTER));
    const imdbUrl = escapeHtml("https://www.imdb.com/find?q=" + encodeURIComponent(movie.title || ""));
    const rating = Number.parseFloat(movie.rating);
    const ratingHtml = Number.isFinite(rating)
      ? '<div class="text-yellow-400 font-bold mt-1 flex items-center gap-1 text-sm"><i class="fas fa-star"></i> IMDb ' + rating.toFixed(1) + "/10</div>"
      : "";
    const deleteButton = state.isAdmin
      ? '<button data-action="delete-movie" data-index="' + index + '" data-shared="' + shared + '" class="absolute top-2 right-2 z-20 text-slate-500 hover:text-red-500 p-1" aria-label="Eliminar película"><i class="fas fa-times"></i></button>'
      : "";
    const voteButton = '<button data-action="toggle-vote" data-index="' + index + '" data-shared="' + shared
      + '" class="mt-4 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg font-bold transition-all '
      + (voted ? "bg-green-600" : "bg-slate-700 hover:bg-slate-600") + '"><i class="fas fa-thumbs-up"></i><span>' + votes + "</span></button>";
    const poster = compact || shared
      ? ""
      : '<img src="' + image + '" alt="" class="w-28 h-40 ml-4 mt-4 mb-4 rounded-lg md:m-0 md:rounded-none md:w-full md:aspect-[2/3] object-cover bg-black">';

    return '<div class="movie-card relative rounded-xl overflow-hidden flex flex-row md:flex-col items-center md:items-stretch '
      + (compact || shared ? "py-2 md:py-0" : "") + '">' + deleteButton + poster
      + '<div class="p-4 flex-1 w-full"><span class="time-badge ' + (/^[\d:.]+$/.test(movie.time) ? "" : "text-custom")
      + ' bg-yellow-500 text-black uppercase">' + time + "</span>"
      + '<h3 class="text-xl font-bold mt-2 leading-tight"><a href="' + imdbUrl
      + '" target="_blank" rel="noopener noreferrer" class="hover:text-yellow-400 transition-colors">' + title + "</a></h3>"
      + ratingHtml + voteButton + "</div></div>";
  }

  function webMovieCardHtml(movie, index) {
    const votes = Object.keys(movie.votes || {}).length;
    const voted = Boolean(state.uid && movie.votes?.[state.uid]);
    const title = escapeHtml(movie.title || "");
    const time = escapeHtml(movie.time || "");
    const imdbUrl = escapeHtml("https://www.imdb.com/find?q=" + encodeURIComponent(movie.title || ""));
    const rating = Number.parseFloat(movie.rating);
    const ratingHtml = Number.isFinite(rating)
      ? '<div class="text-yellow-400 font-bold mt-1 flex items-center gap-1 text-sm"><i class="fas fa-star"></i> IMDb ' + rating.toFixed(1) + "/10</div>"
      : "";
    const deleteButton = state.isAdmin
      ? '<button data-action="delete-web-movie" data-index="' + index + '" class="absolute top-2 right-2 z-20 text-slate-500 hover:text-red-500 p-1" aria-label="Eliminar película"><i class="fas fa-times"></i></button>'
      : "";

    return '<div class="relative bg-slate-800 rounded-xl overflow-hidden border border-slate-700 flex flex-row md:flex-col items-center md:items-stretch shadow-xl transition-transform hover:scale-[1.01]">'
      + deleteButton + '<div class="p-4 flex-1 w-full">'
      + '<span class="time-badge ' + (/^[\d:.]+$/.test(movie.time) ? "" : "text-custom") + ' bg-yellow-500 text-black rounded uppercase">' + time + "</span>"
      + '<h3 class="text-xl font-bold mt-2 leading-tight"><a href="' + imdbUrl + '" target="_blank" rel="noopener noreferrer" class="hover:text-yellow-400 transition-colors">' + title + "</a></h3>"
      + ratingHtml
      + '<button data-action="toggle-web-vote" data-index="' + index + '" class="mt-4 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg font-bold transition-all '
      + (voted ? "bg-green-600" : "bg-slate-700 hover:bg-slate-600") + '"><i class="fas fa-thumbs-up"></i><span>' + votes + "</span></button>"
      + "</div></div>";
  }

  function renderWebImprovements() {
    if (!webMoviesGrid) return;
    webMoviesGrid.innerHTML = sortMovies(state.sharedMovies)
      .map((movie) => webMovieCardHtml(movie, state.sharedMovies.indexOf(movie)))
      .join("");
  }

  function render() {
    const dayTitle = document.getElementById("current-day-label");
    const daySelect = document.getElementById("movie-day-select");
    if (!dayTitle || !dropdownList || !daySelect || !moviesGrid) return;

    const day = state.schedule[state.currentDay];
    const isShared = isSharedCategory(day?.label);
    const activeMovies = isShared ? state.sharedMovies : (day?.movies || []);
    dayTitle.textContent = day?.label || state.selectedGroup || "";

    const groups = state.userGroups.filter((group) => group !== "__shared_mejoras_web");
    const groupControls = groups.length > 1
      ? '<div class="bg-slate-800 px-4 py-1 text-[10px] uppercase font-bold text-slate-500 tracking-widest">Cambiar grupo</div>'
        + groups.map((group) => '<button data-action="change-group" data-group="' + escapeHtml(group)
          + '" class="px-4 py-2 text-left hover:bg-slate-700 text-sm ' + (group === state.selectedGroup ? "text-yellow-500" : "text-slate-300") + '"><i class="fas fa-users mr-2 opacity-50"></i>' + escapeHtml(group) + "</button>").join("")
        + '<div class="border-t border-slate-700 my-1"></div>'
      : "";

    dropdownList.innerHTML = groupControls
      + '<div class="bg-slate-800 px-4 py-1 text-[10px] uppercase font-bold text-slate-500 tracking-widest">Días / cartelera</div>'
      + state.schedule.map((item, index) => {
          const shared = isSharedCategory(item.label);
          const removeButton = state.isAdmin && !shared
            ? '<button data-action="delete-category" data-index="' + index + '" class="px-4 text-slate-500 hover:text-red-500" aria-label="Eliminar categoría"><i class="fas fa-times"></i></button>'
            : "";
          return '<div class="flex items-center hover:bg-slate-800 border-b border-slate-800 last:border-0">'
            + '<button data-action="change-day" data-index="' + index + '" class="flex-1 px-4 py-3 text-left ' + (index === state.currentDay ? "text-yellow-400 font-bold" : "text-white") + '"><i class="fas fa-calendar-day mr-2 opacity-50"></i>' + escapeHtml(item.label || "") + "</button>"
            + removeButton + "</div>";
        }).join("");

    daySelect.innerHTML = state.schedule.map((item, index) => '<option value="' + index + '">' + escapeHtml(item.label || "") + "</option>").join("");
    moviesGrid.innerHTML = day ? sortMovies(activeMovies)
      .map((movie) => movieCardHtml(movie, activeMovies.indexOf(movie), { shared: isShared }))
      .join("")
      : "";

  }

  function getActiveMovies() {
    const day = state.schedule[state.currentDay];
    const isShared = isSharedCategory(day?.label);
    return { movies: isShared ? state.sharedMovies : (day?.movies || []), isShared };
  }

  function toggleDropdown() {
    dropdown?.classList.toggle("hidden");
  }

  function closeDropdown() {
    dropdown?.classList.add("hidden");
  }

  function changeDay(index) {
    if (!Number.isInteger(index) || !state.schedule[index]) return;
    state.currentDay = index;
    closeDropdown();
    render();
  }

  function changeGroup(groupName) {
    if (!groupName || !state.userGroups.includes(groupName)) return;
    state.selectedGroup = groupName;
    state.docRef = doc(db, "cine-verano", groupName);
    state.currentDay = 0;
    closeDropdown();
    startScheduleListener();
  }

  function startScheduleListener() {
    if (!state.docRef) return;
    if (state.unsubscribeSchedule) state.unsubscribeSchedule();
    state.unsubscribeSchedule = onSnapshot(state.docRef, (snapshot) => {
      const data = snapshot.exists() ? snapshot.data() : {};
      state.schedule = ensureSharedCategory(data.list || [{ label: "Día 1", movies: [] }]);
      render();
    }, (error) => {
      console.error("Error al escuchar la cartelera:", error);
      showToast("No se pudo sincronizar la cartelera.", "error");
    });
  }

  function startSharedListener() {
    if (!state.sharedDocRef) return;
    if (state.unsubscribeShared) state.unsubscribeShared();
    state.unsubscribeShared = onSnapshot(state.sharedDocRef, (snapshot) => {
      const data = snapshot.exists() ? snapshot.data() : {};
      state.sharedMovies = Array.isArray(data.movies) ? data.movies : [];
      if (!snapshot.exists()) {
        void setDoc(state.sharedDocRef, { movies: [] }, { merge: true });
      }
      renderWebImprovements();
      render();
    }, (error) => {
      console.error("Error al escuchar los datos compartidos:", error);
      showToast("No se pudieron sincronizar los datos compartidos.", "error");
    });
  }

  function stop() {
    if (state.unsubscribeSchedule) state.unsubscribeSchedule();
    if (state.unsubscribeShared) state.unsubscribeShared();
    state.unsubscribeSchedule = null;
    state.unsubscribeShared = null;
  }

  async function deleteCategory(index) {
    if (!state.isAdmin || isSharedCategory(state.schedule[index]?.label)) return;
    if (!window.confirm("¿Eliminar esta categoría y todas sus películas?")) return;

    const previous = state.schedule;
    state.schedule = state.schedule.filter((_, itemIndex) => itemIndex !== index);
    if (state.currentDay >= state.schedule.length) state.currentDay = Math.max(0, state.schedule.length - 1);

    try {
      await setDoc(state.docRef, { list: state.schedule }, { merge: true });
    } catch (error) {
      console.error("Error al eliminar la categoría:", error);
      state.schedule = previous;
      render();
      showToast("No se pudo eliminar la categoría. Inténtalo de nuevo.", "error");
    }
  }

  async function deleteMovie(index, shared) {
    if (!state.isAdmin || !window.confirm("¿Eliminar esta película?")) return;
    try {
      if (shared) {
        state.sharedMovies = state.sharedMovies.filter((_, itemIndex) => itemIndex !== index);
        await setDoc(state.sharedDocRef, { movies: state.sharedMovies }, { merge: true });
      } else {
        const day = state.schedule[state.currentDay];
        if (!day) return;
        const movies = day.movies.filter((_, itemIndex) => itemIndex !== index);
        state.schedule = state.schedule.map((item, itemIndex) => itemIndex === state.currentDay ? { ...item, movies } : item);
        await setDoc(state.docRef, { list: state.schedule }, { merge: true });
      }
    } catch (error) {
      console.error("Error al eliminar la película:", error);
      showToast("No se pudo eliminar la película. Inténtalo de nuevo.", "error");
    }
  }

  async function toggleVote(index, shared) {
    if (!state.isAdmin || !state.uid) {
      showToast("Solo los administradores pueden votar.", "info");
      return;
    }
    const target = shared ? state.sharedDocRef : state.docRef;
    if (!target) return;

    try {
      await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(target);
        const data = snapshot.exists() ? snapshot.data() : {};
        if (shared) {
          const movies = Array.isArray(data.movies)
            ? data.movies.map((movie) => ({ ...movie, votes: { ...(movie.votes || {}) } }))
            : [];
          const movie = movies[index];
          if (!movie) return;
          if (movie.votes[state.uid]) delete movie.votes[state.uid];
          else movie.votes[state.uid] = true;
          transaction.set(target, { movies }, { merge: true });
          return;
        }

        const list = Array.isArray(data.list)
          ? data.list.map((day) => ({ ...day, movies: Array.isArray(day.movies) ? day.movies.map((movie) => ({ ...movie, votes: { ...(movie.votes || {}) } })) : [] }))
          : [];
        const movie = list[state.currentDay]?.movies[index];
        if (!movie) return;
        if (movie.votes[state.uid]) delete movie.votes[state.uid];
        else movie.votes[state.uid] = true;
        transaction.set(target, { list }, { merge: true });
      });
    } catch (error) {
      console.error("Error al votar:", error);
      showToast("No se pudo registrar tu voto. Inténtalo de nuevo.", "error");
    }
  }

  async function addCategory() {
    if (!state.isAdmin) return;
    const input = document.getElementById("new-category-label");
    const label = truncateClean(input?.value, MAX_CATEGORY_LABEL_LENGTH);
    if (!label) return;
    if (isSharedCategory(label)) {
      showToast("Esa categoría ya está reservada para las mejoras web.", "info");
      return;
    }

    const previous = state.schedule;
    state.schedule = [...state.schedule, { label, movies: [] }];
    try {
      await setDoc(state.docRef, { list: state.schedule }, { merge: true });
      if (input) input.value = "";
      showToast("Categoría añadida.", "success");
    } catch (error) {
      console.error("Error al añadir la categoría:", error);
      state.schedule = previous;
      render();
      showToast("No se pudo añadir la categoría. Inténtalo de nuevo.", "error");
    }
  }

  async function addMovie() {
    if (!state.isAdmin) return;
    const dayIndex = Number.parseInt(document.getElementById("movie-day-select")?.value, 10);
    const title = truncateClean(document.getElementById("new-movie-title")?.value, MAX_MOVIE_TITLE_LENGTH);
    const details = truncateClean(document.getElementById("new-movie-details")?.value, MAX_MOVIE_DETAILS_LENGTH);
    if (!title || !details || !Number.isInteger(dayIndex) || !state.schedule[dayIndex]) return;

    await runWithDisabledButton("add-movie-btn", async () => {
      try {
        const data = await fetchMovieData(title);
        const day = state.schedule[dayIndex];
        const newMovie = { title, time: details, img: data.img, rating: data.rating, votes: {} };
        if (isSharedCategory(day.label)) {
          state.sharedMovies = [...state.sharedMovies, newMovie];
          await setDoc(state.sharedDocRef, { movies: state.sharedMovies }, { merge: true });
        } else {
          state.schedule = state.schedule.map((item, index) => index === dayIndex
            ? { ...item, movies: [...(item.movies || []), newMovie] }
            : item);
          await setDoc(state.docRef, { list: state.schedule }, { merge: true });
        }
        document.getElementById("new-movie-title").value = "";
        document.getElementById("new-movie-details").value = "";
        showToast("Película añadida.", "success");
      } catch (error) {
        console.error("Error al añadir la película:", error);
        showToast("No se pudo añadir la película. Inténtalo de nuevo.", "error");
      }
    });
  }

  function init() {
    document.getElementById("current-day-title")?.addEventListener("click", toggleDropdown);
    document.getElementById("add-category-btn")?.addEventListener("click", () => void addCategory());
    document.getElementById("add-movie-btn")?.addEventListener("click", () => void addMovie());

    dropdownList?.addEventListener("click", (event) => {
      const button = event.target.closest("[data-action]");
      if (!button) return;
      const index = Number.parseInt(button.dataset.index, 10);
      if (button.dataset.action === "change-day") changeDay(index);
      if (button.dataset.action === "change-group") changeGroup(button.dataset.group);
      if (button.dataset.action === "delete-category") void deleteCategory(index);
    });

    moviesGrid?.addEventListener("click", (event) => {
      const button = event.target.closest("[data-action]");
      if (!button) return;
      const index = Number.parseInt(button.dataset.index, 10);
      const shared = button.dataset.shared === "true";
      if (button.dataset.action === "delete-movie") void deleteMovie(index, shared);
      if (button.dataset.action === "toggle-vote") void toggleVote(index, shared);
    });

    webMoviesGrid?.addEventListener("click", (event) => {
      const button = event.target.closest("[data-action]");
      if (!button) return;
      const index = Number.parseInt(button.dataset.index, 10);
      if (button.dataset.action === "delete-web-movie") void deleteMovie(index, true);
      if (button.dataset.action === "toggle-web-vote") void toggleVote(index, true);
    });

    window.addEventListener("click", (event) => {
      const title = document.getElementById("current-day-title");
      if (title && !title.contains(event.target)) closeDropdown();
    });
  }

  return {
    changeGroup,
    getActiveMovies,
    init,
    render,
    renderWebImprovements,
    startScheduleListener,
    startSharedListener,
    stop
  };
}
