const VIEW_NAMES = ["groups", "profile", "recommendations", "web", "photography", "shelf"];

export function createNavigation({ state, onViewShown = () => {} }) {
  const panel = document.getElementById("navbar-menu-panel");
  const drawer = document.getElementById("navbar-menu-drawer");
  const trigger = document.getElementById("navbar-menu-btn");

  const viewByButton = [
    ["nav-groups-btn", "groups"],
    ["nav-profile-btn", "profile"],
    ["nav-recommendations-btn", "recommendations"],
    ["nav-web-btn", "web"],
    ["nav-photography-btn", "photography"],
    ["nav-shelf-btn", "shelf"]
  ];

  function closeMenu() {
    panel?.classList.add("hidden");
    document.body.style.overflow = "";
  }

  function openMenu() {
    panel?.classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function updateActiveButton() {
    viewByButton.forEach(([buttonId, viewName]) => {
      document.getElementById(buttonId)?.classList.toggle("nav-active", state.currentMainView === viewName);
    });
  }

  function show(viewName) {
    state.currentMainView = VIEW_NAMES.includes(viewName) ? viewName : "groups";

    VIEW_NAMES.forEach((name) => {
      document.getElementById(name + "-view")?.classList.toggle("hidden", name !== state.currentMainView);
    });

    updateActiveButton();
    onViewShown(state.currentMainView);
  }

  function init() {
    trigger?.addEventListener("click", (event) => {
      event.stopPropagation();
      if (panel?.classList.contains("hidden")) openMenu();
      else closeMenu();
    });

    drawer?.addEventListener("click", (event) => event.stopPropagation());
    document.getElementById("navbar-menu-overlay")?.addEventListener("click", closeMenu);
    document.getElementById("navbar-menu-close-btn")?.addEventListener("click", closeMenu);

    viewByButton.forEach(([buttonId, viewName]) => {
      document.getElementById(buttonId)?.addEventListener("click", () => {
        show(viewName);
        closeMenu();
      });
    });

    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeMenu();
    });
  }

  return { closeMenu, init, show };
}
