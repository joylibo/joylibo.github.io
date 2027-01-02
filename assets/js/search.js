(() => {
  "use strict";
  const MAX_RESULTS = 20;
  const clean = (value) => String(value ?? "").replace(/\s+/gu, " ").trim();
  const normalize = (value) => clean(value).normalize("NFKC").toLocaleLowerCase("zh-CN");

  function parseQuery(value) {
    let phrase = normalize(value);
    // Support course numbers copied from URLs or typed without the space.
    const number = phrase.match(/^(?:模块\s*)?(\d+)[.-](\d+)$/u);
    if (number) phrase = number[1] + "." + number[2];
    return { phrase, terms: [...new Set(phrase.split(" ").filter(Boolean))] };
  }

  function preparePages(index) {
    return index.map((page, order) => {
      const chunks = String(page.content ?? "").split("\n\n");
      const structured = Array.isArray(page.headings) && page.headings.length === chunks.length;
      const sections = (structured ? chunks : [String(page.content ?? "")]).map((chunk, i) => {
        const heading = structured ? page.headings[i] : {};
        const text = clean(chunk);
        return {
          text,
          title: clean(heading.title),
          anchor: String(heading.anchor ?? ""),
          normalized: normalize(text),
          normalizedTitle: normalize(heading.title),
        };
      });
      const keywords = [...(Array.isArray(page.tags) ? page.tags : []), ...(Array.isArray(page.categories) ? page.categories : [])].map(clean).filter(Boolean);
      return {
        page,
        order,
        sections,
        title: normalize(page.title),
        description: normalize(page.description),
        keywords,
        keywordText: normalize(keywords.join(" ")),
        body: normalize(page.content),
      };
    });
  }

  const hits = (text, terms) => terms.filter((term) => text.includes(term)).length;
  const frequency = (text, terms) => {
    let count = 0;
    for (const term of terms) {
      let cursor = 0;
      for (let n = 0; n < 4; n++) {
        const at = text.indexOf(term, cursor);
        if (at === -1) break;
        count++;
        cursor = at + term.length;
      }
    }
    return Math.min(count, 12);
  };

  function findResults(prepared, query) {
    const { phrase, terms } = query;
    if (!terms.length) return { total: 0, results: [] };
    const matches = [];
    for (const entry of prepared) {
      const { page, sections, title, description, keywordText, body } = entry;
      if (!terms.every((term) => title.includes(term) || description.includes(term) || keywordText.includes(term) || body.includes(term))) continue;
      const titleHits = hits(title, terms);
      const descHits = hits(description, terms);
      const keywordHits = hits(keywordText, terms);
      let best = null;
      let bestHeadingHits = 0;
      for (const section of sections) {
        const bodyHits = hits(section.normalized, terms);
        const headingHits = hits(section.normalizedTitle, terms);
        bestHeadingHits = Math.max(bestHeadingHits, headingHits);
        if (!bodyHits && !headingHits) continue;
        // Prefer a section that contains all query terms, then a contiguous
        // phrase or explicit heading match. A frequency cap avoids long
        // articles dominating purely because they repeat a word many times.
        const score = Math.max(bodyHits, headingHits) * 100 +
          (section.normalized.includes(phrase) ? 30 : 0) +
          headingHits * 14 + frequency(section.normalized, terms);
        if (!best || score > best.score) best = { section, score, bodyHits, headingHits };
      }
      const all = terms.length;
      const tier = titleHits === all ? 500
        : bestHeadingHits === all ? 400
        : descHits === all ? 300
        : keywordHits === all ? 220
        : best?.bodyHits === all ? 140
        : 60;
      const score = tier +
        (title.includes(phrase) ? 18 : 0) +
        Math.min(20, titleHits * 5 + descHits * 3 + keywordHits * 2 + bestHeadingHits * 3) +
        Math.min(30, best ? best.bodyHits * 3 + best.headingHits * 3 + frequency(best.section.normalized, terms) * 2 : 0);
      // A title match generally describes the whole lesson. Otherwise use
      // the best actual heading anchor, not an invented or guessed link.
      const section = best?.section || null;
      const anchor = titleHits === all ? "" : section?.anchor || "";
      const keywordMatches = entry.keywords.filter((word) => terms.some((term) => normalize(word).includes(term)));
      matches.push({ page, section, anchor, heading: anchor ? section.title : "", keywordMatches, titleHits, descHits, score, order: entry.order });
    }
    matches.sort((a, b) => b.score - a.score || a.order - b.order);
    return { total: matches.length, results: matches.slice(0, MAX_RESULTS) };
  }

  // Map normalized matching positions back to the original text. This also
  // handles full-width Latin characters without inserting unchecked HTML.
  function matchRanges(value, terms) {
    const source = String(value ?? "");
    let folded = "";
    let offset = 0;
    const positions = [];
    const ends = [];
    for (const character of source) {
      const part = character.normalize("NFKC").toLocaleLowerCase("zh-CN");
      folded += part;
      for (let i = 0; i < part.length; i++) {
        positions.push(offset);
        ends.push(offset + character.length);
      }
      offset += character.length;
    }
    const matches = [];
    for (const term of terms) {
      if (!term) continue;
      let cursor = 0;
      while (cursor < folded.length) {
        const index = folded.indexOf(term, cursor);
        if (index === -1) break;
        matches.push({ start: positions[index], end: ends[index + term.length - 1], term });
        cursor = index + term.length;
      }
    }
    return matches.sort((a, b) => a.start - b.start || b.end - a.end);
  }

  function highlightParts(value, terms) {
    const text = String(value ?? "");
    const merged = [];
    for (const range of matchRanges(text, terms)) {
      const prior = merged[merged.length - 1];
      if (prior && range.start <= prior.end) prior.end = Math.max(prior.end, range.end);
      else merged.push({ start: range.start, end: range.end });
    }
    const parts = [];
    let cursor = 0;
    for (const { start, end } of merged) {
      if (start > cursor) parts.push({ text: text.slice(cursor, start), match: false });
      parts.push({ text: text.slice(start, end), match: true });
      cursor = end;
    }
    if (cursor < text.length) parts.push({ text: text.slice(cursor), match: false });
    return parts;
  }

  function contextExcerpt(value, query, length = 132) {
    const source = clean(value);
    if (!source) return "";
    const candidates = matchRanges(source, query.terms);
    const exact = matchRanges(source, [query.phrase]);
    let focus = 0;
    if (exact.length) focus = exact[0].start;
    else if (candidates.length) {
      // Pick a compact window containing the most distinct search terms.
      let best = -1;
      for (let i = 0; i < Math.min(candidates.length, 100); i++) {
        const position = candidates[i].start;
        const distinct = new Set();
        for (let j = i; j < candidates.length && candidates[j].start < position + length - 26; j++) distinct.add(candidates[j].term);
        if (distinct.size > best) { best = distinct.size; focus = position; }
      }
    }
    let start = Math.max(0, focus - 26);
    let end = Math.min(source.length, start + Math.max(length, query.phrase.length + 30));
    // Don't split a UTF-16 surrogate pair at a truncation boundary.
    if (start && /[\uDC00-\uDFFF]/u.test(source[start])) start--;
    if (end < source.length && /[\uDC00-\uDFFF]/u.test(source[end])) end++;
    return (start > 0 ? "…" : "") + source.slice(start, end).trim() + (end < source.length ? "…" : "");
  }

  function resultExcerpt(result, query) {
    const description = clean(result.page.description);
    let body = result.section?.text || "";
    const heading = result.section?.title || "";
    // If the title of the section is already shown separately in the result,
    // use the following body text where possible instead of repeating it.
    if (result.heading && heading && body.startsWith(heading)) {
      const rest = body.slice(heading.length).trim();
      if (rest && (hits(normalize(rest), query.terms) || hits(normalize(heading), query.terms))) body = rest;
    }
    const bodyHits = hits(normalize(body), query.terms);
    const descHits = hits(normalize(description), query.terms);
    const useDescription = description && (
      (!result.anchor && descHits >= bodyHits && descHits > 0) ||
      (!body && !result.heading)
    );
    return contextExcerpt(useDescription ? description : body || description, query);
  }

  // The same search engine is exercised by the Node build-time checks.
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { parseQuery, preparePages, findResults, contextExcerpt, resultExcerpt, highlightParts };
    return;
  }

  const modal = document.querySelector(".lb-search-modal");
  const indexSource = document.getElementById("lb-search-index-source");
  if (!modal || !indexSource) return;
  const input = modal.querySelector("#lb-search-input");
  const results = modal.querySelector(".lb-search-results");
  const status = modal.querySelector(".lb-search-status");
  const clearButton = modal.querySelector("[data-search-clear]");
  const openButtons = document.querySelectorAll('[data-target="search-modal"]');
  const closeButtons = modal.querySelectorAll('[data-target="close-search-modal"]');
  let pages = null;
  let indexPromise = null;
  let selectedIndex = -1;
  let previousFocus = null;

  const resolvePageURL = (slug, anchor) => {
    const relativeSlug = String(slug || "").replace(/^\/+/, "");
    const url = new URL(relativeSlug, indexSource.href);
    if (anchor) url.hash = encodeURIComponent(anchor);
    return url.href;
  };

  const loadIndex = async () => {
    if (pages) return pages;
    if (!indexPromise) {
      status.textContent = "正在载入索引…";
      indexPromise = fetch(indexSource.href)
        .then((response) => {
          if (!response.ok) throw new Error("Search index request failed: " + response.status);
          return response.json();
        })
        .then((index) => (pages = preparePages(index)))
        .catch((error) => { indexPromise = null; throw error; });
    }
    return indexPromise;
  };

  const appendHighlighted = (element, text, terms) => {
    for (const part of highlightParts(text, terms)) {
      if (part.match) {
        const mark = document.createElement("mark");
        mark.textContent = part.text;
        element.append(mark);
      } else {
        element.append(document.createTextNode(part.text));
      }
    }
  };

  const updateSelection = (direction) => {
    const links = [...results.querySelectorAll("a")];
    if (links.length === 0) { selectedIndex = -1; return; }
    selectedIndex = selectedIndex === -1
      ? (direction > 0 ? 0 : links.length - 1)
      : (selectedIndex + direction + links.length) % links.length;
    links.forEach((link, index) => link.classList.toggle("is-selected", index === selectedIndex));
    links[selectedIndex].scrollIntoView({ block: "nearest" });
  };

  const render = (queryValue) => {
    const query = parseQuery(queryValue);
    results.replaceChildren();
    selectedIndex = -1;
    status.classList.toggle("is-hint", !query.terms.length);
    if (!query.terms.length) {
      status.textContent = "输入关键词，查找课程与文章";
      return;
    }
    if (!pages) {
      status.textContent = indexPromise ? "正在载入索引…" : "搜索索引暂时没有加载成功";
      return;
    }
    const found = findResults(pages, query);
    status.textContent = found.total
      ? "找到 " + found.total + " 条结果" + (found.total > MAX_RESULTS ? " · 显示前 " + MAX_RESULTS + " 条" : "")
      : "没有找到“" + queryValue.trim() + "”";
    found.results.forEach((result) => {
      const { page, anchor, heading } = result;
      const link = document.createElement("a");
      link.className = "lb-search-result";
      link.href = resolvePageURL(page.slug, anchor);
      const meta = document.createElement("span");
      meta.className = "lb-search-result__meta";
      meta.textContent = (page.section === "blog" ? "文章" : "课程") + " · " + page.date;
      const title = document.createElement("strong");
      appendHighlighted(title, page.title, query.terms);
      link.append(meta, title);
      if (heading || (!result.section && result.keywordMatches.length && !result.titleHits && !result.descHits)) {
        const section = document.createElement("span");
        section.className = "lb-search-result__section";
        section.append(document.createTextNode(heading ? "章节 · " : "关键词 · "));
        appendHighlighted(section, heading || result.keywordMatches.join("、"), query.terms);
        link.append(section);
      }
      const summary = document.createElement("span");
      summary.className = "lb-search-result__summary";
      appendHighlighted(summary, resultExcerpt(result, query), query.terms);
      link.append(summary);
      results.append(link);
    });
  };

  const syncClearButton = () => { clearButton.hidden = input.value.length === 0; };
  const viewport = window.visualViewport;
  const syncViewport = () => {
    if (!viewport) return;
    modal.style.setProperty("--search-top", viewport.offsetTop + "px");
    modal.style.setProperty("--search-height", viewport.height + "px");
  };

  const open = async () => {
    if (!modal.classList.contains("is-open")) previousFocus = document.activeElement;
    syncViewport();
    viewport?.addEventListener("resize", syncViewport);
    viewport?.addEventListener("scroll", syncViewport);
    modal.classList.add("is-open");
    modal.inert = false;
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("lb-search-is-open");
    input.focus();
    try {
      await loadIndex();
      render(input.value);
    } catch (error) {
      console.error(error);
      status.classList.remove("is-hint");
      status.textContent = "搜索索引暂时没有加载成功";
    }
  };

  const close = () => {
    viewport?.removeEventListener("resize", syncViewport);
    viewport?.removeEventListener("scroll", syncViewport);
    if (modal.contains(document.activeElement)) document.activeElement.blur();
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    modal.inert = true;
    document.body.classList.remove("lb-search-is-open");
    previousFocus?.focus?.();
    previousFocus = null;
  };

  openButtons.forEach((button) => button.addEventListener("click", open));
  closeButtons.forEach((button) => button.addEventListener("click", close));
  const onInput = () => { syncClearButton(); render(input.value); };
  input.addEventListener("input", (event) => { if (!event.isComposing) onInput(); });
  input.addEventListener("compositionend", onInput);
  clearButton.addEventListener("click", () => { input.value = ""; onInput(); input.focus(); });
  input.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      updateSelection(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Enter") {
      const link = results.querySelectorAll("a")[Math.max(selectedIndex, 0)];
      if (link) { event.preventDefault(); link.click(); }
    }
  });
  const focusables = () => [...modal.querySelectorAll(
    'a[href], button:not([disabled]), input:not([disabled]), [tabindex]'
  )].filter((element) => element.tabIndex >= 0 && element.getClientRects().length > 0);
  document.addEventListener("focusin", (event) => {
    if (modal.classList.contains("is-open") && !modal.contains(event.target)) input.focus();
  });
  document.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    const isOpen = modal.classList.contains("is-open");
    if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      close();
      return;
    }
    if (isOpen && event.key === "Tab") {
      const elements = focusables();
      const first = elements[0], last = elements[elements.length - 1];
      if (first && event.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) {
        event.preventDefault(); last.focus();
      } else if (first && !event.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) {
        event.preventDefault(); first.focus();
      }
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      // Do not open another modal behind an already open mobile TOC or image dialog.
      if (document.body.classList.contains("lb-toc-is-open") || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      open();
    }
  });
})();
