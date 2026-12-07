import { DEFAULT_PROFILE_PHOTO } from "./app-constants.js";

/** Estado compartido de la aplicación. Los módulos lo reciben por inyección. */
export const state = {
  schedule: [],
  currentDay: 0,
  currentMainView: "groups",
  uid: null,
  isAdmin: false,
  userGroups: [],
  selectedGroup: null,
  docRef: null,
  sharedDocRef: null,
  unsubscribeSchedule: null,
  unsubscribeShared: null,
  unsubscribeRecommendations: null,
  sharedMovies: [],
  userProfile: { displayName: "Usuario", photoURL: DEFAULT_PROFILE_PHOTO },
  adminUserIds: [],
  recommendations: []
};
