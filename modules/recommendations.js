import { addDoc, collection, db, onSnapshot } from "../firebase-config.js";
import { escapeHtml, runWithDisabledButton, sanitizeHttpUrl, showToast, truncateClean } from "../utils.js";
import { FALLBACK_POSTER, MAX_MOVIE_TITLE_LENGTH, MAX_RECOMMENDATION_NOTE_LENGTH } from "./app-constants.js";

export function normalizeRecommendationData(data, fallbackId = "") {
  if (!data || typeof data !== "object") return null;

  const fromUid = typeof data.fromUid === "string" ? data.fromUid : fallbackId;
  const title = truncateClean(data.title, MAX_MOVIE_TITLE_LENGTH);
  const note = truncateClean(data.note, MAX_RECOMMENDATION_NOTE_LENGTH);
  if (!fromUid || !title) return null;

  return {
    fromUid,
    title,
    note,
    createdAt: Number(data.createdAt) || 0,
    displayName: typeof data.displayName === "string" ? data.displayName.slice(0, 40) : "",
    photoURL: sanitizeHttpUrl(data.photoURL || "", "")
  };
}

export function createRecommendations({
  state,
  getProfileForUser,
  fetchMovieData,
  fetchProfilesToCache,
  normalizePhotoURL
}) {
  const posterCache = new Map();
  let viewMode = "carousel";

  function renderRecipientOptions(select) {
    const recipients = state.adminUserIds.filter((userId) => userId !== state.uid);
    select.innerHTML = recipients.length
      ? recipients.map((userId) => {
          const profile = getProfileForUser(userId);
          const label = profile?.displayName || ("Usuario " + userId.slice(0, 6));
          return '<option value="' + escapeHtml(userId) + '">' + escapeHtml(label) + "</option>";
        }).join("")
      : '<option value="">No hay otros usuarios</option>';
  }

  function formatDate(value) {
    const date = new Date(value || Date.now());
    return date.toLocaleDateString("es-ES", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    });
  }

  function cardHtml(recommendation) {
    const profile = getProfileForUser(recommendation.fromUid);
    const displayName = recommendation.displayName
      || profile?.displayName
      || ("Usuario " + String(recommendation.fromUid).slice(0, 6));
    const photoURL = normalizePhotoURL(recommendation.photoURL || profile?.photoURL, displayName);
    const poster = posterCache.get(recommendation.title);
    const posterSource = poster && poster !== "loading" ? poster : FALLBACK_POSTER;
    const safeTitle = escapeHtml(recommendation.title);
    const safePoster = escapeHtml(posterSource);
    const safePhoto = escapeHtml(photoURL);
    const safeNote = recommendation.note
      ? escapeHtml(recommendation.note)
      : '<span class="text-slate-500 italic">Sin notas adicionales.</span>';
    const imdbUrl = escapeHtml("https://www.imdb.com/find?q=" + encodeURIComponent(recommendation.title));
    const image = '<img src="' + safePoster + '" data-rec-poster alt="' + safeTitle
      + '" onerror="this.onerror=null;this.src=\'' + FALLBACK_POSTER + '\'">';

    if (viewMode === "carousel") {
      return '<div class="rec-mobile-card"><div class="rec-card-poster-space">' + image
        + '<div class="rec-poster-scrim"></div>'
        + '<div class="absolute top-3 left-3 right-3 flex items-center gap-2 bg-slate-950/80 backdrop-blur-md px-2.5 py-1.5 rounded-xl border border-slate-800/60 max-w-fit shadow-lg">'
        + '<img src="' + safePhoto + '" alt="Avatar" class="rounded-full object-cover border border-slate-600 bg-slate-700" style="width:20px!important;height:20px!important;min-width:20px!important;max-width:20px!important;border-radius:9999px;">'
        + '<span class="text-[11px] font-semibold text-slate-200 truncate max-w-[110px]">' + escapeHtml(displayName) + "</span></div></div>"
        + '<div class="p-4 flex-1 flex flex-col justify-between bg-slate-900/90 border-t border-slate-800/40"><div class="space-y-1.5">'
        + '<h4 class="text-base font-black text-yellow-400 tracking-tight leading-snug truncate" title="' + safeTitle + '">' + safeTitle + "</h4>"
        + '<p class="rec-clamp-motivation text-xs text-slate-300 leading-relaxed">' + safeNote + "</p></div>"
        + '<div class="mt-4 pt-2.5 border-t border-slate-800/80 flex items-center justify-between text-[10px] text-slate-500 font-medium">'
        + '<span><i class="far fa-clock mr-1"></i> ' + formatDate(recommendation.createdAt) + "</span>"
        + '<a href="' + imdbUrl + '" target="_blank" rel="noopener noreferrer" class="text-yellow-500/90 hover:text-yellow-400 font-bold flex items-center gap-0.5 transition-colors">IMDb <i class="fas fa-chevron-right text-[8px]"></i></a>'
        + "</div></div></div>";
    }

    return '<div class="bg-slate-900 border border-slate-800/80 rounded-2xl overflow-hidden shadow-lg flex flex-col sm:flex-row h-auto">'
      + '<div class="relative w-full sm:w-28 aspect-video sm:aspect-auto sm:min-h-[120px] bg-slate-950 flex-shrink-0">' + image
      + '<div class="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-transparent sm:hidden"></div></div>'
      + '<div class="p-4 flex-1 flex flex-col justify-between space-y-2"><div>'
      + '<div class="flex items-center justify-between gap-2 mb-1"><h4 class="text-base font-bold text-yellow-400 tracking-tight">' + safeTitle + "</h4>"
      + '<div class="flex items-center gap-1.5 bg-slate-800/60 px-2 py-0.5 rounded-lg border border-slate-700/50 max-w-fit">'
      + '<img src="' + safePhoto + '" alt="Avatar" class="rounded-full object-cover" style="width:14px!important;height:14px!important;min-width:14px!important;max-width:14px!important;border-radius:9999px;">'
      + '<span class="text-[9px] text-slate-300 font-medium truncate max-w-[70px]">' + escapeHtml(displayName) + "</span></div></div>"
      + '<p class="text-xs text-slate-300 leading-relaxed">' + safeNote + "</p></div>"
      + '<div class="pt-2 border-t border-slate-800/60 flex items-center justify-between text-[10px] text-slate-500">'
      + '<span><i class="far fa-clock mr-1"></i> ' + formatDate(recommendation.createdAt) + "</span>"
      + '<a href="' + imdbUrl + '" target="_blank" rel="noopener noreferrer" class="text-yellow-500 font-bold flex items-center gap-0.5">Ver en IMDb <i class="fas fa-chevron-right text-[8px]"></i></a>'
      + "</div></div></div>";
  }

  function loadPosters(recommendations) {
    recommendations.forEach((recommendation) => {
      if (!recommendation.title || posterCache.has(recommendation.title)) return;

      posterCache.set(recommendation.title, "loading");
      void fetchMovieData(recommendation.title)
        .then((data) => posterCache.set(recommendation.title, data?.img || FALLBACK_POSTER))
        .catch(() => posterCache.set(recommendation.title, FALLBACK_POSTER))
        .finally(render);
    });
  }

  function render() {
    const recipientSelect = document.getElementById("recommendation-recipient-select");
    const dynamicArea = document.getElementById("recommendations-dynamic-area");
    if (!recipientSelect || !dynamicArea) return;

    renderRecipientOptions(recipientSelect);
    if (!state.recommendations.length) {
      dynamicArea.innerHTML = '<div class="flex flex-col items-center justify-center p-8 text-center bg-slate-900/60 border border-slate-800 rounded-2xl">'
        + '<i class="fas fa-comment-slash text-slate-600 text-3xl mb-3"></i>'
        + '<p class="text-slate-400 text-sm font-medium">Nadie te ha recomendado ninguna película todavía.</p></div>';
      return;
    }

    const sorted = [...state.recommendations].sort((first, second) => second.createdAt - first.createdAt);
    const unknownUsers = sorted.map((item) => item.fromUid).filter((id) => !getProfileForUser(id));
    if (unknownUsers.length) void fetchProfilesToCache(unknownUsers);
    loadPosters(sorted);

    const cards = sorted.map(cardHtml).join("");
    dynamicArea.innerHTML = viewMode === "carousel"
      ? '<div class="rec-carousel-flow">' + cards + '</div><div class="text-center text-[10px] text-slate-500 font-semibold animate-pulse tracking-wide mt-1"><i class="fas fa-hand-pointer mr-1"></i> Desliza hacia los lados para explorar</div>'
      : '<div class="grid grid-cols-1 md:grid-cols-2 gap-4">' + cards + "</div>";
  }

  function setViewMode(mode) {
    viewMode = mode === "grid" ? "grid" : "carousel";
    const carousel = document.getElementById("rec-view-carousel-btn");
    const grid = document.getElementById("rec-view-grid-btn");
    const active = "px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 bg-yellow-500 text-black shadow";
    const inactive = "px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 text-slate-400 hover:text-slate-200";
    if (carousel) carousel.className = viewMode === "carousel" ? active : inactive;
    if (grid) grid.className = viewMode === "grid" ? active : inactive;
    render();
  }

  function start() {
    if (!state.uid) return;
    if (state.unsubscribeRecommendations) state.unsubscribeRecommendations();
    state.unsubscribeRecommendations = onSnapshot(
      collection(db, "recommendations", state.uid, "items"),
      (snapshot) => {
        state.recommendations = snapshot.docs
          .map((item) => normalizeRecommendationData(item.data(), item.id))
          .filter(Boolean);
        render();
      },
      (error) => {
        console.error("No se pudieron cargar las recomendaciones:", error);
        state.recommendations = [];
        render();
      }
    );
  }

  function stop() {
    if (state.unsubscribeRecommendations) state.unsubscribeRecommendations();
    state.unsubscribeRecommendations = null;
    state.recommendations = [];
  }

  function init() {
    document.getElementById("rec-view-carousel-btn")?.addEventListener("click", () => setViewMode("carousel"));
    document.getElementById("rec-view-grid-btn")?.addEventListener("click", () => setViewMode("grid"));
    document.getElementById("save-recommendation-btn")?.addEventListener("click", async () => {
      if (!state.isAdmin || !state.uid) return;
      const recipientId = document.getElementById("recommendation-recipient-select")?.value;
      const title = truncateClean(document.getElementById("recommendation-title-input")?.value, MAX_MOVIE_TITLE_LENGTH);
      const note = truncateClean(document.getElementById("recommendation-note-input")?.value, MAX_RECOMMENDATION_NOTE_LENGTH);

      if (!recipientId || recipientId === state.uid || !state.adminUserIds.includes(recipientId)) {
        showToast("Elige una persona válida.", "info");
        return;
      }
      if (!title) {
        showToast("Escribe el título de la película.", "info");
        return;
      }

      await runWithDisabledButton("save-recommendation-btn", async () => {
        try {
          await addDoc(collection(db, "recommendations", recipientId, "items"), {
            fromUid: state.uid,
            title,
            note,
            createdAt: Date.now(),
            displayName: state.userProfile.displayName || "Usuario",
            photoURL: state.userProfile.photoURL || ""
          });
          document.getElementById("recommendation-title-input").value = "";
          document.getElementById("recommendation-note-input").value = "";
          showToast("Recomendación enviada.", "success");
        } catch (error) {
          console.error("Error al enviar la recomendación:", error);
          showToast("No se pudo enviar la recomendación. Inténtalo de nuevo.", "error");
        }
      });
    });
  }

  return { init, render, setViewMode, start, stop };
}
