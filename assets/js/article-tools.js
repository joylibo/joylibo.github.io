(() => {
  const toc = document.querySelector(".lb-article-toc-panel");
  const openButton = document.querySelector("[data-toc-open]");
  const closeButtons = document.querySelectorAll("[data-toc-close]");

  // Remember only one lesson and its current heading, on this browser.
  // No login, network request, analytics event, or inferred completion state.
  const readingKey = "joylibo:zero-to-fullstack:last-reading:v1";
  const readingArticle = document.querySelector("[data-course-reading]");
  const lessonId = readingArticle?.dataset.courseReading || "";
  const content = readingArticle?.querySelector(".content");
  const resume = document.querySelector("[data-course-resume]");

  const readPosition = () => {
    try {
      const record = JSON.parse(localStorage.getItem(readingKey) || "null");
      return record && typeof record.lesson === "string" &&
        typeof record.anchor === "string" && record.lesson.length <= 120 &&
        record.anchor.length <= 500 ? record : null;
    } catch {
      return null;
    }
  };

  const validHeading = (id) => {
    if (!id || id.length > 500) return "";
    const element = document.getElementById(id);
    return element && content?.contains(element) && /^H[1-6]$/.test(element.tagName) ? id : "";
  };
  let readingAnchor = "";
  try { readingAnchor = validHeading(decodeURIComponent(location.hash.slice(1))); } catch {}

  const rememberPosition = (claim = false) => {
    if (!lessonId || document.hidden) return;
    const previous = readPosition();
    // A hidden or previously open tab must not overwrite another lesson's
    // more recent reading position just because its scroll handler ran.
    if (!claim && previous?.lesson !== lessonId) return;
    if (previous?.lesson === lessonId && previous.anchor === readingAnchor) return;
    try {
      localStorage.setItem(readingKey, JSON.stringify({ lesson: lessonId, anchor: readingAnchor }));
    } catch {
      // Storage may be unavailable in private or sandboxed browsing.
    }
  };

  const renderResume = () => {
    if (!resume) return;
    const record = readPosition();
    const link = resume.querySelector("[data-course-resume-link]");
    const lesson = record && [...document.querySelectorAll("[data-course-lesson]")]
      .find((item) => item.dataset.courseLesson === record.lesson);
    if (!lesson || !link) {
      resume.hidden = true;
      return;
    }
    // The destination and displayed title always come from the current
    // generated directory, never from an untrusted string in localStorage.
    const url = new URL(lesson.href, location.href);
    if (record.anchor) url.hash = encodeURIComponent(record.anchor);
    link.href = url.href;
    const number = lesson.querySelector(".lb-roadmap-lesson__number")?.textContent.trim() || "";
    const title = lesson.querySelector(".lb-roadmap-lesson__title")?.textContent.trim() || "";
    link.textContent = [number, title].filter(Boolean).join(" ") + " →";
    resume.hidden = false;
  };

  if (lessonId) {
    rememberPosition(true);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) rememberPosition(true);
    });
    window.addEventListener("pageshow", () => rememberPosition(true));
    window.addEventListener("hashchange", () => {
      try {
        readingAnchor = validHeading(decodeURIComponent(location.hash.slice(1)));
        rememberPosition();
      } catch {}
    });
  }
  if (resume) {
    renderResume();
    window.addEventListener("pageshow", renderResume);
    window.addEventListener("storage", (event) => {
      if (event.key === readingKey || event.key === null) renderResume();
    });
    resume.querySelector("[data-course-resume-clear]")?.addEventListener("click", () => {
      try { localStorage.removeItem(readingKey); } catch {}
      resume.hidden = true;
    });
  }

  // Mobile TOC is a modal drawer; the desktop TOC is a normal sticky aside.
  const mobileToc = window.matchMedia("(max-width: 1023px)");
  const tocClose = toc?.querySelector(".lb-toc-close");
  let tocOpen = false;
  const tocFocusables = () => [...(toc?.querySelectorAll(
    'a[href], button:not([disabled]), [tabindex]'
  ) || [])].filter((el) => el.tabIndex >= 0 && el.getClientRects().length > 0);
  const syncTocAccessibility = () => {
    if (!toc || !openButton) return;
    const hidden = mobileToc.matches && !tocOpen;
    toc.inert = hidden;
    if (hidden) toc.setAttribute("aria-hidden", "true");
    else toc.removeAttribute("aria-hidden");
    if (mobileToc.matches && tocOpen) {
      toc.setAttribute("role", "dialog");
      toc.setAttribute("aria-modal", "true");
    } else {
      toc.removeAttribute("role");
      toc.removeAttribute("aria-modal");
    }
  };
  const setTocOpen = (open, { focusTarget = null, restoreFocus = true } = {}) => {
    if (!toc || !openButton) return;
    const wasOpen = tocOpen;
    tocOpen = !!open && mobileToc.matches;
    document.body.classList.toggle("lb-toc-is-open", tocOpen);
    toc.classList.toggle("is-open", tocOpen);
    openButton.setAttribute("aria-expanded", String(tocOpen));
    if (!tocOpen && wasOpen) {
      // Move focus out BEFORE the drawer becomes inert/hidden.
      const target = focusTarget || (restoreFocus && mobileToc.matches ? openButton : null);
      target?.focus({ preventScroll: true });
    }
    syncTocAccessibility();
    if (tocOpen && !wasOpen) tocClose?.focus({ preventScroll: true });
  };

  openButton?.addEventListener("click", () => setTocOpen(true));
  closeButtons.forEach((button) =>
    button.addEventListener("click", () => setTocOpen(false)),
  );
  toc?.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener("click", () => {
      if (!tocOpen) return;
      // Keep the native fragment navigation and reading-position bookkeeping.
      // Focus the chosen heading instead of returning a reader to the drawer.
      let heading = null;
      try { heading = document.getElementById(decodeURIComponent(link.hash.slice(1))); } catch {}
      if (heading) heading.setAttribute("tabindex", "-1");
      setTocOpen(false, { focusTarget: heading });
    });
  });

  mobileToc.addEventListener("change", () => {
    if (!toc || !openButton) return;
    if (mobileToc.matches && toc.contains(document.activeElement)) {
      openButton.focus({ preventScroll: true });
    } else if (!mobileToc.matches && document.activeElement === tocClose) {
      toc.querySelector("a.is-active, a[href]")?.focus({ preventScroll: true });
    }
    setTocOpen(false, { restoreFocus: false });
  });
  syncTocAccessibility();

  document.addEventListener("keydown", (event) => {
    if (!tocOpen) return;
    if (event.key === "Escape") {
      event.preventDefault();
      setTocOpen(false);
    } else if (event.key === "Tab") {
      const focusables = tocFocusables();
      const first = focusables[0], last = focusables[focusables.length - 1];
      if (!first) return;
      if (event.shiftKey && (document.activeElement === first || !toc.contains(document.activeElement))) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !toc.contains(document.activeElement))) {
        event.preventDefault(); first.focus();
      }
    }
  });
  document.addEventListener("focusin", (event) => {
    if (tocOpen && !toc.contains(event.target)) tocClose?.focus({ preventScroll: true });
  });

  const tocLinks = toc ? [...toc.querySelectorAll('a[href^="#"]')] : [];
  const headings = tocLinks
    .map((link) =>
      document.getElementById(decodeURIComponent(link.hash.slice(1))),
    )
    .filter(Boolean);

  if (headings.length > 0) {
    // 高亮哪一项，由「标题此刻的位置」决定，而不是由「标题刚刚进出某个区域」的事件决定：
    // 点目录是瞬间跳转，标题会直接越过任何观察区域，靠事件就会漏掉。
    const header = document.querySelector("header.header");
    const readingLine = () => (header ? header.offsetHeight : 0) + 40;
    let pinnedId = null; // 点了目录之后，先锁定在被点的那一项，直到读者自己滚动

    // 目录很长时，让高亮项始终留在目录面板的可视范围里（只滚面板，不动页面）
    const keepVisible = (link) => {
      if (!toc || toc.scrollHeight <= toc.clientHeight) return;
      const margin = 32;
      const panel = toc.getBoundingClientRect();
      const item = link.getBoundingClientRect();
      if (item.top < panel.top + margin) {
        toc.scrollBy({ top: item.top - panel.top - margin, behavior: "smooth" });
      } else if (item.bottom > panel.bottom - margin) {
        toc.scrollBy({ top: item.bottom - panel.bottom + margin, behavior: "smooth" });
      }
    };

    let activeId;
    const setActive = (id) => {
      if (id === activeId) return;
      activeId = id;
      if (lessonId) {
        readingAnchor = validHeading(id);
        rememberPosition();
      }
      let activeLink = null;
      tocLinks.forEach((link) => {
        const on = decodeURIComponent(link.hash.slice(1)) === id;
        link.classList.toggle("is-active", on);
        if (on) activeLink = link;
      });
      if (activeLink) keepVisible(activeLink);
    };

    const update = () => {
      if (pinnedId) {
        setActive(pinnedId);
        return;
      }
      const line = readingLine();
      let current = null;
      for (const heading of headings) {
        if (heading.getBoundingClientRect().top - line <= 1) current = heading;
        else break;
      }
      // 滚到页面最底部时，最后几节的标题可能到不了阅读线，直接算最后一项
      const atBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 2;
      if (atBottom) current = headings[headings.length - 1];
      setActive(current ? current.id : null);
    };

    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        update();
      });
    };

    tocLinks.forEach((link) => {
      link.addEventListener("click", () => {
        pinnedId = decodeURIComponent(link.hash.slice(1));
        setActive(pinnedId);
      });
    });
    // 读者自己动手滚动时，解除锁定，回到按位置计算
    ["wheel", "touchstart", "keydown", "mousedown"].forEach((type) =>
      window.addEventListener(
        type,
        (event) => {
          if (type === "mousedown" && toc && toc.contains(event.target)) return;
          if (pinnedId) {
            pinnedId = null;
            onScroll();
          }
        },
        { passive: true },
      ),
    );

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener("hashchange", onScroll);
    window.addEventListener("load", update);
    update();
  }

  document.querySelectorAll("[data-copy-share]").forEach((button) => {
    button.addEventListener("click", async () => {
      const original = button.textContent;
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(window.location.href);
        } else {
          const input = document.createElement("input");
          input.value = window.location.href;
          input.style.position = "fixed";
          input.style.left = "-9999px";
          document.body.append(input);
          input.select();
          document.execCommand("copy");
          input.remove();
        }
        button.textContent = "已复制";
      } catch {
        button.textContent = "复制失败";
      }
      window.setTimeout(() => {
        button.textContent = original;
      }, 1400);
    });
  });

  document.querySelectorAll("[data-native-share]").forEach((button) => {
    if (!navigator.share) {
      button.hidden = true;
      return;
    }
    button.addEventListener("click", () => {
      navigator
        .share({
          title: button.dataset.shareTitle || document.title,
          url: window.location.href,
        })
        .catch(() => {});
    });
  });
})();
