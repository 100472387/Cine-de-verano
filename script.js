import { generarComposicion3x2, runWithDisabledButton } from "./utils.js";
import { fetchMovieData } from "./services/movie-data.js";
import { createAuthController } from "./modules/auth-controller.js";
import { FALLBACK_POSTER } from "./modules/app-constants.js";
import { state } from "./modules/app-state.js";
import { createNavigation } from "./modules/navigation.js";
import { createProfileStore } from "./modules/profile-store.js";
import { createRandomizer } from "./modules/randomizer.js";
import { createRecommendations } from "./modules/recommendations.js";
import { createSchedule } from "./modules/schedule.js";
import { createShelf } from "./modules/shelf.js";

let recommendations;

const profileStore = createProfileStore({
  state,
  onProfilesUpdated: () => {
    recommendations?.render();
  }
});

recommendations = createRecommendations({
  state,
  getProfileForUser: profileStore.getProfileForUser,
  fetchMovieData,
  fetchProfilesToCache: profileStore.fetchProfilesToCache,
  normalizePhotoURL: profileStore.normalizePhotoURL
});

const schedule = createSchedule({
  state,
  fetchMovieData
});

const shelf = createShelf({
  fetchMovieData,
  fallbackPoster: FALLBACK_POSTER,
  isViewActive: () => state.currentMainView === "shelf"
});

const navigation = createNavigation({
  state,
  onViewShown: (viewName) => {
    if (viewName === "recommendations") recommendations.render();
    if (viewName === "web") schedule.renderWebImprovements();
    if (viewName === "shelf") shelf.render();
  }
});

const randomizer = createRandomizer({
  getScheduleMovies: schedule.getActiveMovies,
  getSharedMovies: () => state.sharedMovies
});

const auth = createAuthController({
  state,
  navigation,
  profileStore,
  recommendations,
  schedule,
  shelf
});

profileStore.initProfileForm({
  onSaved: () => {
    schedule.render();
    recommendations.render();
  }
});

document.getElementById("generate-collage-btn")?.addEventListener("click", async () => {
  await runWithDisabledButton("generate-collage-btn", generarComposicion3x2);
});

navigation.init();
recommendations.init();
schedule.init();
randomizer.init();
auth.init();
