import {
  auth,
  collection,
  createUserWithEmailAndPassword,
  db,
  doc,
  getDocs,
  onAuthStateChanged,
  query,
  signInWithEmailAndPassword,
  signOut,
  where
} from "../firebase-config.js";
import {
  isValidEmail,
  isValidPassword,
  normalizeEmail,
  runWithDisabledButton,
  setInlineError,
  showToast
} from "../utils.js";
import { DEFAULT_PROFILE_PHOTO, SHARED_DOC_ID } from "./app-constants.js";

export function createAuthController({
  state,
  navigation,
  profileStore,
  recommendations,
  schedule,
  shelf
}) {
  const guard = { failures: 0, lockedUntil: 0 };

  function remainingLockSeconds() {
    const milliseconds = guard.lockedUntil - Date.now();
    return milliseconds > 0 ? Math.ceil(milliseconds / 1000) : 0;
  }

  function isLocked() {
    return remainingLockSeconds() > 0;
  }

  function registerFailure() {
    guard.failures += 1;
    if (guard.failures >= 5) {
      guard.failures = 0;
      guard.lockedUntil = Date.now() + 60_000;
    }
  }

  function clearFailures() {
    guard.failures = 0;
    guard.lockedUntil = 0;
  }

  async function getUserGroups(userId) {
    const groups = await getDocs(
      query(collection(db, "groups"), where("members", "array-contains", userId))
    );
    return groups.docs.map((group) => group.id);
  }

  async function loadAdminUsers() {
    try {
      const snapshot = await getDocs(collection(db, "admins"));
      state.adminUserIds = snapshot.docs.map((admin) => admin.id).filter(Boolean);
      await profileStore.fetchProfilesToCache(state.adminUserIds);
      recommendations.render();
    } catch (error) {
      console.error("No se pudieron cargar los usuarios para recomendaciones:", error);
      state.adminUserIds = [];
      recommendations.render();
    }
  }

  function setVisibility({
    login = false,
    register = false,
    noGroup = false,
    content = false,
    controls = false,
    loggedIn = false,
    showHero = true,
    showNavbar = false
  }) {
    document.getElementById("admin-login-panel")?.classList.toggle("hidden", !login);
    document.getElementById("register-panel")?.classList.toggle("hidden", !register);
    document.getElementById("no-group-panel")?.classList.toggle("hidden", !noGroup);
    document.getElementById("main-content")?.classList.toggle("hidden", !content);
    document.getElementById("control-panel")?.classList.toggle("hidden", !controls);
    document.getElementById("main-header")?.classList.toggle("is-logged-in", loggedIn);
    document.getElementById("hero-content")?.classList.toggle("hidden", !showHero);
    document.getElementById("navbar-content")?.classList.toggle("hidden", !showNavbar);
  }

  function clearSession() {
    schedule.stop();
    recommendations.stop();
    shelf.clear();
    state.uid = null;
    state.isAdmin = false;
    state.userGroups = [];
    state.selectedGroup = null;
    state.docRef = null;
    state.sharedDocRef = null;
    state.sharedMovies = [];
    state.adminUserIds = [];
    state.recommendations = [];
    state.userProfile = { displayName: "Usuario", photoURL: DEFAULT_PROFILE_PHOTO };
  }

  async function handleAuthState(user) {
    if (!user) {
      clearSession();
      setVisibility({ login: true, showHero: true });
      navigation.closeMenu();
      navigation.show("groups");
      profileStore.updateProfileUI();
      return;
    }

    schedule.stop();
    recommendations.stop();
    shelf.clear();
    state.uid = user.uid;
    try {
      await profileStore.loadOrCreateProfile(user);
      state.userGroups = await getUserGroups(state.uid);
    } catch (error) {
      console.error("No se pudo inicializar la sesión:", error);
      state.userGroups = [];
      showToast("No se pudo preparar tu sesión. Inténtalo de nuevo.", "error");
    }

    state.isAdmin = state.userGroups.length > 0;
    if (!state.isAdmin) {
      state.adminUserIds = [];
      state.recommendations = [];
      setVisibility({ noGroup: true, showHero: false, showNavbar: true });
      navigation.closeMenu();
      navigation.show("groups");
      return;
    }

    state.selectedGroup = state.userGroups[0];
    state.docRef = doc(db, "cine-verano", state.selectedGroup);
    state.sharedDocRef = doc(db, "cine-verano", SHARED_DOC_ID);
    setVisibility({
      content: true,
      controls: true,
      loggedIn: true,
      showHero: false,
      showNavbar: true
    });
    navigation.closeMenu();
    navigation.show("groups");
    schedule.startScheduleListener();
    schedule.startSharedListener();
    shelf.setSession({ uid: state.uid, editable: true });
    void loadAdminUsers();
    recommendations.start();
  }

  async function logout() {
    try {
      await signOut(auth);
      showToast("Sesión cerrada.", "success");
    } catch (error) {
      console.error("Error al cerrar sesión:", error);
      showToast("No se pudo cerrar la sesión. Inténtalo de nuevo.", "error");
    }
  }

  function init() {
    document.getElementById("admin-login-btn")?.addEventListener("click", async () => {
      setInlineError("login-error", "");
      if (isLocked()) {
        setInlineError("login-error", "Demasiados intentos. Espera " + remainingLockSeconds() + " segundos.");
        return;
      }
      const email = normalizeEmail(document.getElementById("admin-email")?.value);
      const password = document.getElementById("admin-password")?.value || "";
      if (!isValidEmail(email) || !isValidPassword(password)) {
        setInlineError("login-error", "Revisa el formato del email y la contraseña (mínimo 8 caracteres).");
        return;
      }

      await runWithDisabledButton("admin-login-btn", async () => {
        try {
          await signInWithEmailAndPassword(auth, email, password);
          clearFailures();
        } catch (error) {
          console.error("Error de inicio de sesión:", error?.code || error);
          registerFailure();
          setInlineError("login-error", "No se pudo iniciar sesión. Revisa tus credenciales.");
        }
      });
    });

    document.getElementById("register-btn")?.addEventListener("click", async () => {
      setInlineError("register-error", "");
      if (isLocked()) {
        setInlineError("register-error", "Demasiados intentos. Espera " + remainingLockSeconds() + " segundos.");
        return;
      }
      const email = normalizeEmail(document.getElementById("register-email")?.value);
      const password = document.getElementById("register-password")?.value || "";
      if (!isValidEmail(email)) {
        setInlineError("register-error", "El email no tiene un formato válido.");
        return;
      }
      if (!isValidPassword(password)) {
        setInlineError("register-error", "La contraseña debe tener entre 8 y 128 caracteres.");
        return;
      }

      await runWithDisabledButton("register-btn", async () => {
        try {
          await createUserWithEmailAndPassword(auth, email, password);
          clearFailures();
        } catch (error) {
          console.error("Error de registro:", error?.code || error);
          registerFailure();
          setInlineError("register-error", "No se pudo registrar en este momento. Puede que el email ya esté en uso.");
        }
      });
    });

    document.getElementById("show-register-btn")?.addEventListener("click", () => {
      setInlineError("login-error", "");
      document.getElementById("admin-login-panel")?.classList.add("hidden");
      document.getElementById("register-panel")?.classList.remove("hidden");
    });
    document.getElementById("show-login-btn")?.addEventListener("click", () => {
      setInlineError("register-error", "");
      document.getElementById("register-panel")?.classList.add("hidden");
      document.getElementById("admin-login-panel")?.classList.remove("hidden");
    });
    document.getElementById("nav-logout-btn")?.addEventListener("click", () => void logout());
    document.getElementById("logout-no-group-btn")?.addEventListener("click", () => void logout());

    onAuthStateChanged(auth, (user) => {
      void handleAuthState(user);
    });
  }

  return { init, loadAdminUsers };
}
