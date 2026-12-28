(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ===== Loader =====
  const loader = $("#loader");
  if (loader) {
    document.body.classList.add("loading");
    const shownAt = Date.now();
    let closed = false;

    const closeLoader = () => {
      if (closed) return;
      closed = true;
      // Show it for at least 1.2s so it doesn't flash, then fade out
      const wait = Math.max(0, 1200 - (Date.now() - shownAt));
      setTimeout(() => {
        loader.classList.add("hide");
        document.body.classList.remove("loading");
        setTimeout(() => loader.remove(), 600);
      }, wait);
    };

    if (document.readyState === "complete") closeLoader();
    else window.addEventListener("load", closeLoader);
    setTimeout(closeLoader, 4000); // failsafe: slow or missing images never trap the visitor
  }

  // ===== Theme (light / dark) =====
  const root = document.documentElement;
  const themeBtn = $("#theme-toggle");
  const themeMedia = matchMedia("(prefers-color-scheme: dark)");
  const savedTheme = () => { try { return localStorage.getItem("theme"); } catch { return null; } };

  const applyTheme = (theme) => {
    const dark = theme === "dark";
    root.setAttribute("data-theme", theme);
    themeBtn.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
    themeBtn.firstElementChild.className = dark ? "fa-solid fa-sun" : "fa-solid fa-moon";
    const themeMeta = $("#theme-color");
    if (themeMeta) themeMeta.content = dark ? "#231b14" : "#f4e8d8";
  };

  applyTheme(root.getAttribute("data-theme") || (themeMedia.matches ? "dark" : "light"));

  themeBtn.addEventListener("click", () => {
    const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    if (!reduceMotion) {
      root.classList.add("theme-switching");
      setTimeout(() => root.classList.remove("theme-switching"), 400);
    }
    applyTheme(next);
    try { localStorage.setItem("theme", next); } catch { /* storage blocked: theme still switches */ }
  });

  // Follow the device setting until the visitor picks a theme themselves
  themeMedia.addEventListener("change", (e) => {
    if (!savedTheme()) applyTheme(e.matches ? "dark" : "light");
  });

  // ===== Navigation =====
  const navbar = $(".navbar");
  const toggle = $("#menu-toggle");
  const links = $("#nav-links");

  const setMenu = (open) => {
    links.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    toggle.firstElementChild.className = open ? "fa-solid fa-xmark" : "fa-solid fa-bars";
  };

  toggle.addEventListener("click", () => setMenu(!links.classList.contains("open")));
  links.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") setMenu(false); });
  document.addEventListener("click", (e) => { if (!e.target.closest(".navbar")) setMenu(false); });

  window.addEventListener("scroll", () => {
    navbar.classList.toggle("scrolled", window.scrollY > 50);
  }, { passive: true });

  // Highlight the link of the section in view
  const navItems = [...document.querySelectorAll(".nav-item[href^='#']")];
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      navItems.forEach((a) => a.classList.toggle("current", a.getAttribute("href") === "#" + entry.target.id));
    });
  }, { rootMargin: "-40% 0px -55% 0px" });
  navItems.forEach((a) => {
    const target = document.getElementById(a.getAttribute("href").slice(1));
    if (target) observer.observe(target);
  });

  // ===== Gallery =====
  const gallery = $("#gallery");
  const stage = $("#gallery-slider");
  const dotsBox = $("#dots");
  let slides = [...stage.querySelectorAll(".slide")];
  let index = 0;
  let timer = null;

  function buildDots() {
    dotsBox.innerHTML = "";
    slides.forEach((_, i) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.setAttribute("aria-label", `Show photo ${i + 1}`);
      dot.addEventListener("click", () => { show(i); restart(); });
      dotsBox.appendChild(dot);
    });
  }

  function show(i) {
    if (!slides.length) return;
    index = (i + slides.length) % slides.length;
    slides.forEach((s, n) => s.classList.toggle("active", n === index));
    [...dotsBox.children].forEach((d, n) => {
      if (n === index) d.setAttribute("aria-current", "true");
      else d.removeAttribute("aria-current");
    });
  }

  function stop() { clearInterval(timer); timer = null; }
  function start() {
    stop();
    if (reduceMotion || slides.length < 2) return;
    timer = setInterval(() => show(index + 1), 5000);
  }
  function restart() { start(); }

  function removeSlide(slide) {
    if (!slide.isConnected) return;
    slide.remove();
    slides = slides.filter((s) => s !== slide);
    if (!slides.length) {
      gallery.hidden = true;
      $("#gallery-link").parentElement.hidden = true;
      stop();
      return;
    }
    buildDots();
    show(Math.min(index, slides.length - 1));
    start();
  }

  // Drop photos that fail to load instead of showing broken images
  slides.forEach((slide) => {
    const img = slide.querySelector("img");
    img.addEventListener("error", () => removeSlide(slide));
    if (img.complete && img.naturalWidth === 0) removeSlide(slide);
  });

  if (slides.length) {
    buildDots();
    show(0);
    start();
  }

  $("#prev").addEventListener("click", () => { show(index - 1); restart(); });
  $("#next").addEventListener("click", () => { show(index + 1); restart(); });

  // Arrow keys only work while the gallery itself has focus
  stage.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") { show(index + 1); restart(); }
    if (e.key === "ArrowLeft") { show(index - 1); restart(); }
  });

  // Pause while hovering or focusing
  gallery.addEventListener("mouseenter", stop);
  gallery.addEventListener("mouseleave", start);
  gallery.addEventListener("focusin", stop);
  gallery.addEventListener("focusout", start);

  // Swipe
  let startX = 0;
  stage.addEventListener("touchstart", (e) => { startX = e.touches[0].clientX; }, { passive: true });
  stage.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - startX;
    if (Math.abs(dx) > 50) { show(index + (dx < 0 ? 1 : -1)); restart(); }
  });

  // ===== Contact form =====
const form = $("#contact-form");
const status = $("#form-status");
const sendBtn = $("#send-btn");

const mobileInput = $("#mobile");
const thankYou = $("#thank-you");

// Accept common Indian mobile number formats
const cleanMobile = (v) => {
  let d = String(v || "").replace(/\D/g, "");

  if (d.startsWith("00")) {
    d = d.slice(2);
  }

  if (d.length === 12 && d.startsWith("91")) {
    d = d.slice(2);
  } else if (d.length === 11 && d.startsWith("0")) {
    d = d.slice(1);
  }

  return d;
};

// Clean mobile number
const tidyMobile = () => {
  const d = cleanMobile(mobileInput.value);

  if (/^\d{10}$/.test(d)) {
    mobileInput.value = d;
  }
};

mobileInput.addEventListener("change", tidyMobile);
mobileInput.addEventListener("blur", tidyMobile);

// Chrome autofill can happen after page load.
// Give the browser a moment to populate the fields.
window.addEventListener("load", () => {
  setTimeout(tidyMobile, 500);
  setTimeout(tidyMobile, 1500);
});

const showThanks = () => {
  form.reset();
  form.hidden = true;
  thankYou.hidden = false;
};

form.addEventListener("input", () => {
  status.textContent = "";
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  // Hidden spam-trap checkbox: only a bot ticks it, and browser autofill never does
  if (form.elements._gotcha.checked) {
    showThanks();
    return;
  }

  const mobile = cleanMobile(mobileInput.value);

  if (!/^\d{10}$/.test(mobile)) {
    status.textContent = "Please enter a valid 10-digit mobile number.";
    mobileInput.focus();
    return;
  }

  status.textContent = "";
  sendBtn.disabled = true;
  sendBtn.textContent = "Sending...";

  try {
    const data = new FormData(form);

    // Always send the cleaned mobile number
    data.set("mobile", mobile);

    // Don't send spam trap
    data.delete("_gotcha");

    const res = await fetch(form.action, {
      method: "POST",
      body: data,
      headers: {
        Accept: "application/json"
      }
    });

    if (!res.ok) {
      let detail = "";

      try {
        const j = await res.json();
        detail =
          (j.errors &&
            j.errors.map((x) => x.message).join(", ")) ||
          j.error ||
          "";
      } catch {}

      console.error("Form submit failed:", res.status, detail);

      throw Object.assign(new Error("server"), {
        reason: detail || `server error ${res.status}`
      });
    }

    showThanks();

  } catch (err) {
    const reason = err.reason || "connection problem";

    status.textContent =
      `Your message was not sent (${reason}). Please try again or email me directly.`;

    sendBtn.disabled = false;
    sendBtn.textContent = "Send message";
  }
});

  // ===== Language (Google Translate) =====
  const select = $("#language");
  const saved = document.cookie.match(/(?:^|;\s*)googtrans=\/en\/([\w-]+)/);

  if (saved) {
    select.value = saved[1];
    window.googleTranslateElementInit = () => {
      new google.translate.TranslateElement(
        { pageLanguage: "en", autoDisplay: false },
        "google_translate_element"
      );
    };
    const s = document.createElement("script");
    s.src = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
    document.head.appendChild(s);
  }

  select.addEventListener("change", () => {
    const lang = select.value;
    const expire = "expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
    document.cookie = `googtrans=; ${expire}`;
    document.cookie = `googtrans=; ${expire}; domain=${location.hostname}`;
    if (lang !== "en") document.cookie = `googtrans=/en/${lang}; path=/`;
    location.reload();
  });

  // ===== Scroll progress + reveal animations =====
  const progress = $("#scroll-progress");
  const updateProgress = () => {
    if (!progress) return;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.transform = `scaleX(${max > 0 ? window.scrollY / max : 0})`;
  };
  window.addEventListener("scroll", updateProgress, { passive: true });
  updateProgress();

  const revealItems = [...document.querySelectorAll(".reveal")];
  if (reduceMotion) revealItems.forEach((el) => el.classList.add("revealed"));
  else {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("revealed");
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12 });
    revealItems.forEach((el) => revealObserver.observe(el));
  }

  // ===== Role typing effect =====
  const typing = $("#typing-role");
  if (typing && !reduceMotion && !saved) { // skip while translated, so Google Translate keeps its text
  const roles = ["Aspiring Java Full Stack Developer","Java Developer","Backend Developer","Problem Solver"];
    let ri = 0, ci = roles[0].length, deleting = true;
    const tick = () => {
      const word = roles[ri];
      typing.textContent = word.slice(0, ci);
      if (deleting) ci--; else ci++;
      let delay = deleting ? 45 : 80;
      if (!deleting && ci > word.length) { deleting = true; delay = 1400; }
      if (deleting && ci < 0) { deleting = false; ri = (ri + 1) % roles.length; ci = 0; delay = 300; }
      setTimeout(tick, delay);
    };
    setTimeout(tick, 1800);
  }

  // ===== Authentication / logout =====
  const logoutLink = $("#logout-link");
  if (logoutLink) {
    logoutLink.addEventListener("click", (e) => {
      e.preventDefault();
      try { localStorage.removeItem("authToken"); } catch {}
      window.location.replace("index.html");
    });
  }

  // ===== Footer year =====
  $("#year").textContent = new Date().getFullYear();
})();
