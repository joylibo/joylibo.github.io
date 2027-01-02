(() => {
  const button = document.getElementById("lb-nav-toggle");
  const menu = document.getElementById("nav-menu");
  const theme = document.getElementById("theme-switcher");
  theme?.setAttribute("aria-label", "深色模式");
  if (!button || !menu) return;

  const mobile = window.matchMedia("(max-width: 1023px)");
  const isOpen = () => button.getAttribute("aria-expanded") === "true";
  const setOpen = (open, { focus = false } = {}) => {
    const expanded = !!open && mobile.matches;
    menu.classList.toggle("is-open", expanded);
    menu.inert = mobile.matches && !expanded;
    button.setAttribute("aria-expanded", String(expanded));
    button.setAttribute("aria-label", expanded ? "关闭导航菜单" : "打开导航菜单");
    if (focus && expanded) {
      menu.querySelector("a[href]")?.focus({ preventScroll: true });
    } else if (focus && mobile.matches) {
      button.focus({ preventScroll: true });
    }
  };

  button.addEventListener("click", () => setOpen(!isOpen(), { focus: true }));
  menu.addEventListener("click", (event) => {
    const link = event.target.closest("a[href]");
    if (!mobile.matches || !isOpen() || !link) return;
    const destination = new URL(link.href, location.href);
    const sameDocument = destination.origin === location.origin &&
      destination.pathname === location.pathname &&
      destination.search === location.search && !!destination.hash;
    const separateContext = (link.target && link.target !== "_self") ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
      event.button !== 0 || link.hasAttribute("download");
    // Leave the overlay in place until the new document arrives. Closing it
    // earlier exposes the old content in a distracting flash on slow navigation.
    if (sameDocument || separateContext) setOpen(false, { focus: true });
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && isOpen()) {
      event.preventDefault();
      setOpen(false, { focus: true });
    }
  });
  document.addEventListener("focusin", (event) => {
    if (isOpen() && !menu.contains(event.target) && !button.contains(event.target)) setOpen(false);
  });
  document.addEventListener("pointerdown", (event) => {
    if (isOpen() && !menu.contains(event.target) && !button.contains(event.target)) setOpen(false);
  });

  const syncViewport = () => {
    const active = document.activeElement;
    if (mobile.matches && menu.contains(active)) button.focus({ preventScroll: true });
    if (!mobile.matches && active === button) menu.querySelector("a[href]")?.focus({ preventScroll: true });
    setOpen(false);
  };
  mobile.addEventListener("change", syncViewport);
  // Returning through browser history (including Safari's back-forward cache)
  // should restore a closed menu, not the overlay from the previous tap.
  window.addEventListener("pageshow", (event) => {
    if (event.persisted && isOpen()) setOpen(false, { focus: menu.contains(document.activeElement) });
  });
  syncViewport();
})();
