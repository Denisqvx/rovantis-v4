(() => {
  "use strict";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;
  if (!reduce) root.classList.add("js");

  const header = document.querySelector("[data-header]");
  const hero = document.querySelector(".hero");
  let ticking = false;
  const par = reduce ? [] : [...document.querySelectorAll("[data-parallax]")];
  const update = () => {
    ticking = false;
    const y = scrollY, vh = innerHeight;
    header.classList.toggle("is-solid", y > 40 || document.getElementById("site-nav").classList.contains("open"));
    root.classList.toggle("show-dock", (hero ? y > hero.offsetHeight * 0.7 : y > 520) && !document.activeElement?.closest("form"));
    for (const el of par) {
      const r = el.parentElement.getBoundingClientRect();
      if (r.bottom < -100 || r.top > vh + 100) continue;
      const f = parseFloat(el.dataset.parallax) || 0.1;
      const lim = r.height * 0.08;
      const off = Math.max(-lim, Math.min(lim, (r.top + r.height / 2 - vh / 2) * -f));
      el.style.transform = `translate3d(0,${off.toFixed(1)}px,0)`;
    }
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);
  update();
  document.addEventListener("focusin", onScroll);
  document.addEventListener("focusout", () => setTimeout(onScroll, 0));

  const btn = document.querySelector(".menu-btn");
  const nav = document.getElementById("site-nav");
  if (btn && nav) {
    const set = (open) => {
      nav.classList.toggle("open", open);
      btn.setAttribute("aria-expanded", String(open));
      document.body.style.overflow = open ? "hidden" : "";
      root.classList.toggle("menu-open", open);
      header.classList.toggle("is-solid", open || scrollY > 40);
    };
    btn.addEventListener("click", () => set(!nav.classList.contains("open")));
    nav.addEventListener("click", (e) => { if (e.target.closest("a")) set(false); });
    addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("open")) { set(false); btn.focus(); } });
    matchMedia("(min-width: 1121px)").addEventListener("change", (e) => { if (e.matches) set(false); });
  }

  /* Reveals. Clipped (.wipe) elements are watched through their parent,
     because a fully clipped box never reports an intersection. */
  const items = [...document.querySelectorAll(".reveal, .wipe")];
  if (!reduce && "IntersectionObserver" in window) {
    const targets = new Map();
    items.forEach((el) => {
      const t = el.classList.contains("wipe") ? el.parentElement : el;
      if (!targets.has(t)) targets.set(t, []);
      targets.get(t).push(el);
    });
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        targets.get(en.target).forEach((el) => el.classList.add("in"));
        io.unobserve(en.target);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    targets.forEach((_, t) => io.observe(t));
  } else items.forEach((el) => el.classList.add("in"));
  /* ---------- Ported from the original rovantis.pro script.js ---------- */
  const cfg = window.ROVANTIS_CONFIG || {};
  window.ROVANTIS_API_BASE = window.ROVANTIS_API_BASE || cfg.apiBase;

  /* WhatsApp prefill by context */
  const waContext = new URLSearchParams(location.search).get("service") || location.pathname;
  const waMessage = /used|listing|check/.test(waContext)
    ? "Γεια σας, βρήκα ένα αυτοκίνητο και θέλω να μάθω αν αξίζει. Η αγγελία είναι: "
    : "Γεια σας, ψάχνω αυτοκίνητο. Θα ήθελα κάτι σαν: ";
  document.querySelectorAll('a[href^="https://wa.me/"]').forEach((link) => {
    const url = new URL(link.href);
    if (!url.searchParams.has("text") || document.body.dataset.wa === "context") {
      url.searchParams.set("text", waMessage);
      link.href = url.toString();
    }
  });

  /* Forms */
  const formDataWithListing = (form) => {
    const data = new FormData(form);
    const listing = data.get("listingUrl");
    if (listing) data.set("notes", `${data.get("notes") || ""}\n\nΑγγελία: ${listing}`);
    return data;
  };
  const formToObject = (form) => {
    const payload = {};
    for (const [key, value] of formDataWithListing(form).entries()) {
      if (value instanceof File) continue;
      payload[key] = payload[key] ? `${payload[key]}, ${value}` : value;
    }
    return payload;
  };
  const formToRequestBody = (form) => {
    const hasFiles = [...form.querySelectorAll('input[type="file"]')].some((i) => i.files.length > 0);
    if (hasFiles) return { body: formDataWithListing(form) };
    return { headers: { "Content-Type": "application/json" }, body: JSON.stringify(formToObject(form)) };
  };
  const setStatus = (status, message, type, detail = "") => {
    if (!status) return;
    status.dataset.state = type;
    status.innerHTML = "";
    if (detail) {
      const t = document.createElement("strong"); t.textContent = message;
      const b = document.createElement("span"); b.textContent = detail;
      status.append(t, b);
      return;
    }
    status.textContent = message;
  };
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
    : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));
  const submissions = new WeakMap();
  async function submitForm(form, endpoint) {
    const previous = submissions.get(form);
    if (previous?.pending || !form.reportValidity()) return;
    const snapshot = JSON.stringify([...new FormData(form)]
      .filter(([, v]) => !(v instanceof File) || v.name)
      .map(([k, v]) => [k, v instanceof File ? [v.name, v.size, v.lastModified] : v]));
    const key = previous?.snapshot === snapshot ? previous.key : uuid();
    submissions.set(form, { pending: true, snapshot, key });
    const status = form.querySelector(".form-status");
    const button = form.querySelector('button[type="submit"]');
    const requestBody = formToRequestBody(form);
    const original = button ? [...button.childNodes].map((n) => n.cloneNode(true)) : [];
    const isLead = form.dataset.form === "lead";
    const controls = [...form.querySelectorAll("input, select, textarea, button")].map((c) => [c, c.disabled]);
    controls.forEach(([c]) => { c.disabled = true; });
    form.setAttribute("aria-busy", "true");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    form.classList.remove("is-submitted");
    setStatus(status, "Γίνεται αποστολή...", "loading");
    if (button) { button.disabled = true; button.textContent = "Αποστολή..."; }
    try {
      const response = await fetch(`${window.ROVANTIS_API_BASE}${endpoint}`, {
        method: "POST", ...requestBody,
        headers: { ...requestBody.headers, "Idempotency-Key": key, Accept: "application/json" },
        signal: controller.signal,
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.ok !== true) {
        const s = response.status;
        throw new Error(s === 429 ? "Έγιναν πολλές προσπάθειες. Περίμενε λίγα λεπτά ή επικοινώνησε τηλεφωνικά."
          : s === 413 ? "Τα αρχεία είναι πολύ μεγάλα. Έως 8 MB ανά αρχείο και 16 MB συνολικά."
          : s === 400 || s === 415 ? "Έλεγξε τα πεδία και τα αρχεία της φόρμας και δοκίμασε ξανά."
          : "Δεν επιβεβαιώθηκε η αποστολή. Τα στοιχεία σου παραμένουν στη φόρμα. Δοκίμασε ξανά ή επικοινώνησε τηλεφωνικά.");
      }
      form.reset();
      submissions.delete(form);
      form.classList.add("is-submitted");
      setStatus(status, isLead ? "Λάβαμε το αίτημά σου." : "Λάβαμε το μήνυμά σου.", "success",
        isLead ? "Θα εξετάσουμε τα στοιχεία και θα επικοινωνήσουμε μαζί σου για το επόμενο βήμα."
               : "Θα εξετάσουμε το μήνυμά σου και θα επικοινωνήσουμε μαζί σου για το επόμενο βήμα.");
      status.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
    } catch (error) {
      setStatus(status, error.name === "AbortError" || error instanceof TypeError
        ? "Δεν επιβεβαιώθηκε η αποστολή. Έλεγξε τη σύνδεσή σου και δοκίμασε ξανά. Τα στοιχεία σου παραμένουν στη φόρμα."
        : error.message, "error");
    } finally {
      clearTimeout(timeout);
      if (submissions.has(form)) submissions.get(form).pending = false;
      controls.forEach(([c, d]) => { c.disabled = d; });
      form.removeAttribute("aria-busy");
      if (button) { button.disabled = false; button.replaceChildren(...original); }
    }
  }
  document.querySelectorAll("form[data-form]").forEach((form) => {
    const phone = form.elements.phone;
    if (phone) phone.addEventListener("input", () => {
      const digits = phone.value.replace(/\D/g, "").length;
      phone.setCustomValidity(phone.value && (digits < 7 || digits > 15) ? "Συμπλήρωσε τηλέφωνο με 7–15 ψηφία." : "");
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      submitForm(form, form.dataset.form === "lead" ? "/api/find-my-car" : "/api/contact");
    });
  });

  /* Booking wizard */
  const booking = document.querySelector(".booking-form");
  if (booking) {
    const steps = [...booking.querySelectorAll(".booking-step")];
    const progress = [...booking.querySelectorAll(".booking-progress li")];
    const next = booking.querySelector("[data-wizard-next]");
    const back = booking.querySelector("[data-wizard-back]");
    const service = booking.elements.selectedPackage;
    const query = new URLSearchParams(location.search);
    const selected = {
      find: "Automotive Consulting", consulting: "Automotive Consulting",
      listing: "Online Αξιολόγηση Αγγελίας",
      used: "Ηλεκτρονικός Έλεγχος Μεταχειρισμένου", check: "Ηλεκτρονικός Έλεγχος Μεταχειρισμένου",
      diagnostics: "Ηλεκτρονικός Έλεγχος Μεταχειρισμένου", scan: "Ηλεκτρονικός Έλεγχος Μεταχειρισμένου",
    };
    const want = selected[query.get("service")];
    if (want && [...service.options].some((o) => o.value === want)) service.value = want;
    if (query.get("listing")) {
      try {
        const l = new URL(query.get("listing"));
        if (["https:", "http:"].includes(l.protocol)) booking.elements.listingUrl.value = l.href;
      } catch { /* invalid query values stay out of the request */ }
    }
    const summary = document.querySelector("[data-booking-summary]");
    const updateService = () => {
      if (summary && service.selectedIndex >= 0) summary.textContent = service.options[service.selectedIndex].text;
      const remote = ["Online Αξιολόγηση Αγγελίας", "Automotive Consulting"].includes(service.value);
      if (remote && !booking.elements.location.value) booking.elements.location.value = "Εξ αποστάσεως";
      if (!remote && booking.elements.location.value === "Εξ αποστάσεως") booking.elements.location.value = "";
    };
    service.addEventListener("change", updateService);
    updateService();
    let step = 0;
    const showStep = (index, focus = true) => {
      step = index;
      steps.forEach((s, i) => { s.hidden = i !== step; });
      progress.forEach((p, i) => {
        if (i === step) p.setAttribute("aria-current", "step"); else p.removeAttribute("aria-current");
        p.classList.toggle("done", i < step);
      });
      back.disabled = step === 0;
      next.hidden = step === steps.length - 1;
      if (focus) {
        const legend = steps[step].querySelector("legend");
        legend.tabIndex = -1;
        legend.focus({ preventScroll: true });
        booking.scrollIntoView({ block: "start", behavior: reduce ? "instant" : "smooth" });
      }
    };
    next.addEventListener("click", () => {
      const invalid = [...steps[step].querySelectorAll("input,select,textarea")].find((i) => !i.checkValidity());
      if (invalid) { invalid.reportValidity(); return; }
      showStep(step + 1);
    });
    back.addEventListener("click", () => showStep(Math.max(0, step - 1)));
    booking.addEventListener("invalid", (e) => {
      const i = steps.indexOf(e.target.closest(".booking-step"));
      if (i >= 0 && i !== step) showStep(i, false);
    }, true);
    booking.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target.tagName === "INPUT" && step < steps.length - 1) { e.preventDefault(); next.click(); }
    });
    const updateContact = () => {
      const req = booking.elements.contactPreference.value === "Email";
      booking.elements.email.required = req;
      booking.querySelector("[data-email-optional]").textContent = req ? "(υποχρεωτικό)" : "(προαιρετικά)";
    };
    booking.elements.contactPreference.addEventListener("change", updateContact);
    const att = booking.elements.attachments;
    att.addEventListener("change", () => {
      const files = [...att.files];
      let issue = "";
      if (files.length > 5) issue = "Επίλεξε έως 5 αρχεία.";
      else if (files.some((f) => f.size > 8 * 1024 * 1024)) issue = "Κάθε αρχείο μπορεί να είναι έως 8 MB.";
      else if (files.reduce((s, f) => s + f.size, 0) > 16 * 1024 * 1024) issue = "Τα αρχεία μπορούν να είναι έως 16 MB συνολικά.";
      else if (files.some((f) => !["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(f.type))) issue = "Επίλεξε αρχεία JPG, PNG, WebP ή PDF.";
      att.setCustomValidity(issue);
      const list = booking.querySelector(".attachment-list");
      list.textContent = issue || files.map((f) => f.name).join(", ");
      list.dataset.state = issue ? "error" : "";
    });
    booking.addEventListener("reset", () => {
      setTimeout(() => {
        updateContact(); updateService();
        att.setCustomValidity("");
        booking.querySelector(".attachment-list").textContent = "";
        showStep(0, false);
      }, 0);
    });
    booking.classList.add("wizard-ready");
    showStep(0, false);
  }
})();
