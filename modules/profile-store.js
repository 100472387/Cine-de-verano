import { db, doc, getDoc, setDoc } from "../firebase-config.js";
import {
  runWithDisabledButton,
  sanitizeHttpUrl,
  showToast,
  truncateClean
} from "../utils.js";

export function createProfileStore({ state, onProfilesUpdated = () => {} }) {
  const profileCache = {};
  const loadingProfileIds = new Set();

  function getDefaultDisplayName(user) {
    const byEmail = user?.email ? user.email.split("@")[0] : "";
    return (byEmail || "Usuario").trim().slice(0, 40);
  }

  function normalizePhotoURL(url, fallbackName = "Usuario") {
    const fallback = "https://ui-avatars.com/api/?background=334155&color=f8fafc&size=128&name="
      + encodeURIComponent(fallbackName);
    return typeof url === "string" && url ? sanitizeHttpUrl(url, fallback) : fallback;
  }

  function normalizeProfileData(data, fallbackName = "Usuario") {
    const displayName = typeof data?.displayName === "string" && data.displayName.trim()
      ? data.displayName.trim().slice(0, 40)
      : fallbackName;
    return {
      displayName,
      photoURL: normalizePhotoURL(data?.photoURL, displayName)
    };
  }

  function updateProfileUI() {
    const nameInput = document.getElementById("profile-name-input");
    const photoInput = document.getElementById("profile-photo-input");
    const photoPreview = document.getElementById("profile-photo-preview");
    const userIdDisplay = document.getElementById("user-id-display");

    if (!state.uid) {
      if (userIdDisplay) userIdDisplay.textContent = "";
      return;
    }

    if (photoPreview) photoPreview.src = state.userProfile.photoURL;
    if (nameInput) nameInput.value = state.userProfile.displayName;
    if (photoInput) {
      photoInput.value = state.userProfile.photoURL.includes("ui-avatars.com")
        ? ""
        : state.userProfile.photoURL;
    }
    if (userIdDisplay) userIdDisplay.textContent = "UID: " + state.uid;
  }

  async function loadOrCreateProfile(user) {
    if (!user?.uid) return;

    const profileRef = doc(db, "profiles", user.uid);
    const fallbackName = getDefaultDisplayName(user);
    const snapshot = await getDoc(profileRef);

    if (snapshot.exists()) {
      state.userProfile = normalizeProfileData(snapshot.data(), fallbackName);
    } else {
      const initialProfile = { displayName: fallbackName, photoURL: "" };
      await setDoc(profileRef, initialProfile, { merge: true });
      state.userProfile = normalizeProfileData(initialProfile, fallbackName);
    }

    updateProfileUI();
  }

  async function fetchProfilesToCache(userIds) {
    const pendingIds = (Array.isArray(userIds) ? userIds : []).filter(
      (id) => id && !profileCache[id] && !loadingProfileIds.has(id)
    );
    if (!pendingIds.length) return;

    pendingIds.forEach((id) => loadingProfileIds.add(id));
    try {
      const snapshots = await Promise.all(
        pendingIds.map((id) => getDoc(doc(db, "profiles", id)))
      );
      snapshots.forEach((snapshot, index) => {
        const id = pendingIds[index];
        profileCache[id] = normalizeProfileData(
          snapshot.exists() ? snapshot.data() : {},
          "Usuario"
        );
        loadingProfileIds.delete(id);
      });
      onProfilesUpdated();
    } catch (error) {
      console.error("No se pudieron cargar los perfiles:", error);
      pendingIds.forEach((id) => loadingProfileIds.delete(id));
    }
  }

  function getProfileForUser(userId) {
    return userId === state.uid ? state.userProfile : (profileCache[userId] || null);
  }

  function initProfileForm({ onSaved = () => {} } = {}) {
    const photoInput = document.getElementById("profile-photo-input");
    const photoPreview = document.getElementById("profile-photo-preview");
    const saveButton = document.getElementById("save-profile-btn");

    photoInput?.addEventListener("input", (event) => {
      if (photoPreview) {
        photoPreview.src = normalizePhotoURL(
          event.target.value.trim(),
          state.userProfile.displayName || "Usuario"
        );
      }
    });

    saveButton?.addEventListener("click", async () => {
      if (!state.uid) return;

      const typedName = document.getElementById("profile-name-input")?.value.trim() || "";
      const typedPhoto = photoInput?.value.trim() || "";
      const displayName = truncateClean(typedName || "Usuario", 40);
      const photoURL = typedPhoto ? sanitizeHttpUrl(typedPhoto, "") : "";

      if (typedPhoto && !photoURL) {
        showToast("La foto debe ser una URL http o https válida.", "error");
        return;
      }

      await runWithDisabledButton("save-profile-btn", async () => {
        try {
          await setDoc(
            doc(db, "profiles", state.uid),
            { displayName, photoURL },
            { merge: true }
          );
          state.userProfile = normalizeProfileData({ displayName, photoURL }, displayName);
          updateProfileUI();
          onSaved();
          showToast("Perfil guardado.", "success");
        } catch (error) {
          console.error("Error al guardar el perfil:", error);
          showToast("No se pudo guardar el perfil. Inténtalo de nuevo.", "error");
        }
      });
    });
  }

  return {
    fetchProfilesToCache,
    getDefaultDisplayName,
    getProfileForUser,
    initProfileForm,
    loadOrCreateProfile,
    normalizePhotoURL,
    updateProfileUI
  };
}
