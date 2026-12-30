javascript
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;


  // =========================================================
  // LOADER
  // =========================================================

  const loader = $("#loader");

  if (loader) {
    document.body.classList.add("loading");

    const shownAt = Date.now();
    let closed = false;

    const closeLoader = () => {
      if (closed) return;

      closed = true;

      // Show it for at least 1.2s so it doesn't flash
      const wait = Math.max(
        0,
        1200 - (Date.now() - shownAt)
      );

      setTimeout(() => {
        loader.classList.add("hide");
        document.body.classList.remove("loading");

        setTimeout(() => loader.remove(), 600);
      }, wait);
    };

    if (document.readyState === "complete") {
      closeLoader();
    } else {
      window.addEventListener("load", closeLoader);
    }

    // Failsafe
    setTimeout(closeLoader, 4000);
  }


  // =========================================================
  // THEME
  // =========================================================

  const root = document.documentElement;
  const themeBtn = $("#theme-toggle");
  const themeMedia = matchMedia("(prefers-color-scheme: dark)");

  const savedTheme = () => {
    try {
      return localStorage.getItem("theme");
    } catch {
      return null;
    }
  };

  const applyTheme = (theme) => {
    const dark = theme === "dark";

    root.setAttribute("data-theme", theme);

    if (themeBtn) {
      themeBtn.setAttribute(
        "aria-label",
        dark
          ? "Switch to light theme"
          : "Switch to dark theme"
      );

      if (themeBtn.firstElementChild) {
        themeBtn.firstElementChild.className =
          dark
            ? "fa-solid fa-sun"
            : "fa-solid fa-moon";
      }
    }

    const themeMeta = $("#theme-color");

    if (themeMeta) {
      themeMeta.content =
        dark ? "#231b14" : "#f4e8d8";
    }
  };

  applyTheme(
    root.getAttribute("data-theme") ||
    (themeMedia.matches ? "dark" : "light")
  );

  themeBtn?.addEventListener("click", () => {

    const next =
      root.getAttribute("data-theme") === "dark"
        ? "light"
        : "dark";

    if (!reduceMotion) {
      root.classList.add("theme-switching");

      setTimeout(
        () => root.classList.remove("theme-switching"),
        400
      );
    }

    applyTheme(next);

    try {
      localStorage.setItem("theme", next);
    } catch {
      // Storage blocked
    }
  });

  // Follow device setting until user chooses a theme
  themeMedia.addEventListener("change", (e) => {

    if (!savedTheme()) {
      applyTheme(
        e.matches ? "dark" : "light"
      );
    }
  });


  // =========================================================
  // NAVIGATION
  // =========================================================

  const navbar = $(".navbar");
  const toggle = $("#menu-toggle");
  const links = $("#nav-links");

  const setMenu = (open) => {

    if (!links || !toggle) return;

    links.classList.toggle("open", open);

    toggle.setAttribute(
      "aria-expanded",
      String(open)
    );

    toggle.setAttribute(
      "aria-label",
      open ? "Close menu" : "Open menu"
    );

    if (toggle.firstElementChild) {
      toggle.firstElementChild.className =
        open
          ? "fa-solid fa-xmark"
          : "fa-solid fa-bars";
    }
  };

  toggle?.addEventListener("click", () => {

    setMenu(
      !links.classList.contains("open")
    );
  });

  links?.addEventListener("click", (e) => {

    if (e.target.closest("a")) {
      setMenu(false);
    }
  });

  document.addEventListener("keydown", (e) => {

    if (e.key === "Escape") {
      setMenu(false);
    }
  });

  document.addEventListener("click", (e) => {

    if (!e.target.closest(".navbar")) {
      setMenu(false);
    }
  });

  window.addEventListener(
    "scroll",
    () => {

      navbar?.classList.toggle(
        "scrolled",
        window.scrollY > 50
      );
    },
    { passive: true }
  );


  // Highlight navigation section
  const navItems = [
    ...document.querySelectorAll(
      ".nav-item[href^='#']"
    )
  ];

  if (navItems.length) {

    const observer =
      new IntersectionObserver(
        (entries) => {

          entries.forEach((entry) => {

            if (!entry.isIntersecting) return;

            navItems.forEach((a) => {

              a.classList.toggle(
                "current",
                a.getAttribute("href") ===
                  "#" + entry.target.id
              );
            });
          });
        },
        {
          rootMargin:
            "-40% 0px -55% 0px"
        }
      );

    navItems.forEach((a) => {

      const target =
        document.getElementById(
          a.getAttribute("href").slice(1)
        );

      if (target) {
        observer.observe(target);
      }
    });
  }


  // =========================================================
  // GALLERY
  // =========================================================

  const gallery = $("#gallery");
  const stage = $("#gallery-slider");
  const dotsBox = $("#dots");

  let slides = stage
    ? [...stage.querySelectorAll(".slide")]
    : [];

  let index = 0;
  let timer = null;

  function buildDots() {

    if (!dotsBox) return;

    dotsBox.innerHTML = "";

    slides.forEach((_, i) => {

      const dot =
        document.createElement("button");

      dot.type = "button";

      dot.setAttribute(
        "aria-label",
        `Show photo ${i + 1}`
      );

      dot.addEventListener(
        "click",
        () => {
          show(i);
          restart();
        }
      );

      dotsBox.appendChild(dot);
    });
  }

  function show(i) {

    if (!slides.length) return;

    index =
      (i + slides.length) %
      slides.length;

    slides.forEach((s, n) => {

      s.classList.toggle(
        "active",
        n === index
      );
    });

    if (!dotsBox) return;

    [...dotsBox.children].forEach(
      (d, n) => {

        if (n === index) {
          d.setAttribute(
            "aria-current",
            "true"
          );
        } else {
          d.removeAttribute(
            "aria-current"
          );
        }
      }
    );
  }

  function stop() {

    clearInterval(timer);
    timer = null;
  }

  function start() {

    stop();

    if (
      reduceMotion ||
      slides.length < 2
    ) {
      return;
    }

    timer = setInterval(
      () => show(index + 1),
      5000
    );
  }

  function restart() {
    start();
  }

  function removeSlide(slide) {

    if (!slide.isConnected) return;

    slide.remove();

    slides =
      slides.filter(
        (s) => s !== slide
      );

    if (!slides.length) {

      if (gallery) {
        gallery.hidden = true;
      }

      const galleryLink =
        $("#gallery-link");

      if (galleryLink?.parentElement) {
        galleryLink.parentElement.hidden =
          true;
      }

      stop();

      return;
    }

    buildDots();

    show(
      Math.min(
        index,
        slides.length - 1
      )
    );

    start();
  }

  // Remove broken photos
  slides.forEach((slide) => {

    const img =
      slide.querySelector("img");

    if (!img) return;

    img.addEventListener(
      "error",
      () => removeSlide(slide)
    );

    if (
      img.complete &&
      img.naturalWidth === 0
    ) {
      removeSlide(slide);
    }
  });

  if (slides.length) {

    buildDots();
    show(0);
    start();
  }

  $("#prev")?.addEventListener(
    "click",
    () => {
      show(index - 1);
      restart();
    }
  );

  $("#next")?.addEventListener(
    "click",
    () => {
      show(index + 1);
      restart();
    }
  );

  // Keyboard controls
  stage?.addEventListener(
    "keydown",
    (e) => {

      if (e.key === "ArrowRight") {
        show(index + 1);
        restart();
      }

      if (e.key === "ArrowLeft") {
        show(index - 1);
        restart();
      }
    }
  );

  // Pause while hovering/focusing
  gallery?.addEventListener(
    "mouseenter",
    stop
  );

  gallery?.addEventListener(
    "mouseleave",
    start
  );

  gallery?.addEventListener(
    "focusin",
    stop
  );

  gallery?.addEventListener(
    "focusout",
    start
  );

  // Swipe
  let startX = 0;

  stage?.addEventListener(
    "touchstart",
    (e) => {
      startX =
        e.touches[0].clientX;
    },
    { passive: true }
  );

  stage?.addEventListener(
    "touchend",
    (e) => {

      const dx =
        e.changedTouches[0].clientX -
        startX;

      if (Math.abs(dx) > 50) {

        show(
          index +
          (dx < 0 ? 1 : -1)
        );

        restart();
      }
    }
  );


  // =========================================================
  // CONTACT FORM
  // =========================================================

  const form = $("#contact-form");
  const status = $("#form-status");
  const sendBtn = $("#send-btn");

  const mobileInput = $("#mobile");
  const thankYou = $("#thank-you");

  // Accept common Indian mobile formats
  const cleanMobile = (v) => {

    let d =
      String(v || "")
        .replace(/\D/g, "");

    if (d.startsWith("00")) {
      d = d.slice(2);
    }

    if (
      d.length === 12 &&
      d.startsWith("91")
    ) {
      d = d.slice(2);

    } else if (
      d.length === 11 &&
      d.startsWith("0")
    ) {
      d = d.slice(1);
    }

    return d;
  };

  const tidyMobile = () => {

    if (!mobileInput) return;

    const d =
      cleanMobile(
        mobileInput.value
      );

    if (/^\d{10}$/.test(d)) {
      mobileInput.value = d;
    }
  };

  mobileInput?.addEventListener(
    "change",
    tidyMobile
  );

  mobileInput?.addEventListener(
    "blur",
    tidyMobile
  );

  // Chrome autofill
  window.addEventListener(
    "load",
    () => {

      setTimeout(
        tidyMobile,
        500
      );

      setTimeout(
        tidyMobile,
        1500
      );
    }
  );

  const showThanks = () => {

    if (!form || !thankYou) return;

    form.reset();

    form.hidden = true;
    thankYou.hidden = false;
  };

  form?.addEventListener(
    "input",
    () => {
      if (status) {
        status.textContent = "";
      }
    }
  );

  form?.addEventListener(
    "submit",
    async (e) => {

      e.preventDefault();

      // Spam trap
      if (
        form.elements._gotcha?.checked
      ) {
        showThanks();
        return;
      }

      const mobile =
        cleanMobile(
          mobileInput?.value
        );

      if (!/^\d{10}$/.test(mobile)) {

        if (status) {
          status.textContent =
            "Please enter a valid 10-digit mobile number.";
        }

        mobileInput?.focus();

        return;
      }

      if (status) {
        status.textContent = "";
      }

      if (sendBtn) {
        sendBtn.disabled = true;
        sendBtn.textContent = "Sending...";
      }

      try {

        const data =
          new FormData(form);

        data.set(
          "mobile",
          mobile
        );

        data.delete("_gotcha");

        const res =
          await fetch(
            form.action,
            {
              method: "POST",
              body: data,
              headers: {
                Accept:
                  "application/json"
              }
            }
          );

        if (!res.ok) {

          let detail = "";

          try {

            const j =
              await res.json();

            detail =
              (
                j.errors &&
                j.errors
                  .map(
                    (x) => x.message
                  )
                  .join(", ")
              ) ||
              j.error ||
              "";

          } catch {}

          console.error(
            "Form submit failed:",
            res.status,
            detail
          );

          throw Object.assign(
            new Error("server"),
            {
              reason:
                detail ||
                `server error ${res.status}`
            }
          );
        }

        showThanks();

      } catch (err) {

        const reason =
          err.reason ||
          "connection problem";

        if (status) {
          status.textContent =
            `Your message was not sent (${reason}). Please try again or email me directly.`;
        }

        if (sendBtn) {
          sendBtn.disabled = false;
          sendBtn.textContent =
            "Send message";
        }
      }
    }
  );


  // =========================================================
  // GOOGLE TRANSLATE
  // =========================================================

  const select = $("#language");

  const saved =
    document.cookie.match(
      /(?:^|;\s*)googtrans=\/en\/([\w-]+)/
    );

  if (select && saved) {

    select.value =
      saved[1];

    window.googleTranslateElementInit =
      () => {

        new google.translate.TranslateElement(
          {
            pageLanguage: "en",
            autoDisplay: false
          },
          "google_translate_element"
        );
      };

    const s =
      document.createElement("script");

    s.src =
      "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";

    document.head.appendChild(s);
  }

  select?.addEventListener(
    "change",
    () => {

      const lang =
        select.value;

      const expire =
        "expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";

      document.cookie =
        `googtrans=; ${expire}`;

      document.cookie =
        `googtrans=; ${expire}; domain=${location.hostname}`;

      if (lang !== "en") {
        document.cookie =
          `googtrans=/en/${lang}; path=/`;
      }

      location.reload();
    }
  );


  // =========================================================
  // SCROLL PROGRESS + REVEAL ANIMATIONS
  // =========================================================

  const progress =
    $("#scroll-progress");

  const updateProgress = () => {

    if (!progress) return;

    const max =
      document.documentElement
        .scrollHeight -
      window.innerHeight;

    progress.style.transform =
      `scaleX(${
        max > 0
          ? window.scrollY / max
          : 0
      })`;
  };

  window.addEventListener(
    "scroll",
    updateProgress,
    { passive: true }
  );

  updateProgress();

  const revealItems = [
    ...document.querySelectorAll(
      ".reveal"
    )
  ];

  if (reduceMotion) {

    revealItems.forEach(
      (el) =>
        el.classList.add(
          "revealed"
        )
    );

  } else {

    const revealObserver =
      new IntersectionObserver(
        (entries, observer) => {

          entries.forEach(
            (entry) => {

              if (!entry.isIntersecting) {
                return;
              }

              entry.target.classList.add(
                "revealed"
              );

              observer.unobserve(
                entry.target
              );
            }
          );
        },
        {
          threshold: 0.12
        }
      );

    revealItems.forEach(
      (el) =>
        revealObserver.observe(el)
    );
  }


  // =========================================================
  // ROLE TYPING EFFECT
  // =========================================================

  const typing =
    $("#typing-role");

  if (
    typing &&
    !reduceMotion &&
    !saved
  ) {

    const roles = [
      "Aspiring Java Full Stack Developer",
      "Java Developer",
      "Backend Developer",
      "Problem Solver"
    ];

    let ri = 0;
    let ci = roles[0].length;
    let deleting = true;

    const tick = () => {

      const word =
        roles[ri];

      typing.textContent =
        word.slice(0, ci);

      if (deleting) {
        ci--;
      } else {
        ci++;
      }

      let delay =
        deleting
          ? 45
          : 80;

      if (
        !deleting &&
        ci > word.length
      ) {

        deleting = true;
        delay = 1400;
      }

      if (
        deleting &&
        ci < 0
      ) {

        deleting = false;
        ri =
          (ri + 1) %
          roles.length;

        ci = 0;
        delay = 300;
      }

      setTimeout(
        tick,
        delay
      );
    };

    setTimeout(
      tick,
      1800
    );
  }


  // =========================================================
  // AUTHENTICATION / LOGOUT
  // =========================================================

  const logoutLink =
    $("#logout-link");

  if (logoutLink) {

    logoutLink.addEventListener(
      "click",
      (e) => {

        e.preventDefault();

        try {
          localStorage.removeItem(
            "authToken"
          );
        } catch {}

        window.location.replace(
          "index.html"
        );
      }
    );
  }


  // =========================================================
  // ACCOUNT / PROFILE
  // =========================================================

  const accountSection =
    $("#account");

  if (accountSection) {

    const API_BASE =
      window.APP_CONFIG?.API_BASE ||
      "https://ankush-portfolio-4bzy.onrender.com";

    const TOKEN_KEY =
      "authToken";


    // ---------------------------------------------------------
    // Token
    // ---------------------------------------------------------

    const getToken = () => {

      try {
        return localStorage.getItem(
          TOKEN_KEY
        );
      } catch {
        return null;
      }
    };


    // ---------------------------------------------------------
    // Redirect to login
    // ---------------------------------------------------------

    const redirectToLogin = () => {

      try {
        localStorage.removeItem(
          TOKEN_KEY
        );
      } catch {}

      window.location.replace(
        "index.html"
      );
    };


    // ---------------------------------------------------------
    // API error message
    // ---------------------------------------------------------

    const getErrorMessage =
      async (response) => {

        try {

          const data =
            await response.json();

          return (
            data.message ||
            data.error ||
            "Something went wrong. Please try again."
          );

        } catch {

          return (
            "Something went wrong. Please try again."
          );
        }
      };


    // ---------------------------------------------------------
    // Profile elements
    // ---------------------------------------------------------

    const profileName =
      $("#profile-name");

    const profileEmail =
      $("#profile-email");

    const profileMobile =
      $("#profile-mobile");

    const profileCreated =
      $("#profile-created");

    const profileStatus =
      $("#profile-status");

    const editProfileBtn =
      $("#edit-profile-btn");

    const editProfileCard =
      $("#edit-profile-card");

    const profileForm =
      $("#profile-form");

    const profileEditName =
      $("#profile-edit-name");

    const profileEditMobile =
      $("#profile-edit-mobile");

    const profileFormStatus =
      $("#profile-form-status");

    const saveProfileBtn =
      $("#save-profile-btn");

    const cancelProfileBtn =
      $("#cancel-profile-btn");


    // ---------------------------------------------------------
    // Password elements
    // ---------------------------------------------------------

    const passwordForm =
      $("#password-form");

    const currentPassword =
      $("#current-password");

    const newPassword =
      $("#new-password");

    const confirmNewPassword =
      $("#confirm-new-password");

    const passwordFormStatus =
      $("#password-form-status");

    const changePasswordBtn =
      $("#change-password-btn");


    // ---------------------------------------------------------
    // Status helper
    // ---------------------------------------------------------

    const setStatus =
      (
        element,
        message,
        type = ""
      ) => {

        if (!element) return;

        element.textContent =
          message;

        element.className =
          "account-status";

        if (type) {
          element.classList.add(
            type
          );
        }
      };


    // ---------------------------------------------------------
    // Format creation date
    // ---------------------------------------------------------

    const formatCreatedDate =
      (value) => {

        if (!value) {
          return "—";
        }

        const date =
          new Date(value);

        if (
          Number.isNaN(
            date.getTime()
          )
        ) {
          return value;
        }

        return date.toLocaleDateString(
          "en-IN",
          {
            day: "numeric",
            month: "long",
            year: "numeric"
          }
        );
      };


    // ---------------------------------------------------------
    // Account API helper
    // ---------------------------------------------------------

    const accountRequest =
      async (
        path,
        options = {}
      ) => {

        const token =
          getToken();

        if (!token) {

          redirectToLogin();

          throw new Error(
            "Not authenticated."
          );
        }

        const headers = {
          Accept:
            "application/json",
          ...options.headers,
          Authorization:
            `Bearer ${token}`
        };

        if (
          options.body &&
          !headers["Content-Type"]
        ) {
          headers["Content-Type"] =
            "application/json";
        }

        let response;

        try {

          response =
            await fetch(
              `${API_BASE}${path}`,
              {
                ...options,
                headers
              }
            );

        } catch {

          throw new Error(
            "Unable to connect to the server. Please try again."
          );
        }


        // JWT invalid/expired
        if (response.status === 401) {

          redirectToLogin();

          throw new Error(
            "Your session has expired. Please log in again."
          );
        }


        if (!response.ok) {

          const message =
            await getErrorMessage(
              response
            );

          throw new Error(
            message
          );
        }

        return response;
      };


    // ---------------------------------------------------------
    // Load profile
    // ---------------------------------------------------------

    const loadProfile =
      async () => {

        setStatus(
          profileStatus,
          "Loading your account..."
        );

        try {

          const response =
            await accountRequest(
              "/api/auth/me"
            );

          const data =
            await response.json();


          profileName.textContent =
            data.name || "—";

          profileEmail.textContent =
            data.email || "—";

          profileMobile.textContent =
            data.mobile || "—";

          profileCreated.textContent =
            formatCreatedDate(
              data.createdAt
            );


          // Populate edit form
          profileEditName.value =
            data.name || "";

          profileEditMobile.value =
            data.mobile || "";


          setStatus(
            profileStatus,
            ""
          );

        } catch (error) {

          if (getToken()) {

            setStatus(
              profileStatus,
              error.message,
              "error"
            );
          }
        }
      };


    // ---------------------------------------------------------
    // Edit Profile
    // ---------------------------------------------------------

    editProfileBtn?.addEventListener(
      "click",
      () => {

        editProfileCard.hidden =
          false;

        setStatus(
          profileFormStatus,
          ""
        );

        profileEditName.focus();

        editProfileCard.scrollIntoView(
          {
            behavior:
              reduceMotion
                ? "auto"
                : "smooth",
            block: "center"
          }
        );
      }
    );


    // ---------------------------------------------------------
    // Cancel Profile Edit
    // ---------------------------------------------------------

    cancelProfileBtn?.addEventListener(
      "click",
      () => {

        editProfileCard.hidden =
          true;

        setStatus(
          profileFormStatus,
          ""
        );
      }
    );


    // ---------------------------------------------------------
    // Update Profile
    // ---------------------------------------------------------

    profileForm?.addEventListener(
      "submit",
      async (e) => {

        e.preventDefault();

        const name =
          profileEditName.value.trim();

        const mobile =
          profileEditMobile.value
            .replace(/\D/g, "");


        // Name validation
        if (!name) {

          setStatus(
            profileFormStatus,
            "Please enter your name.",
            "error"
          );

          profileEditName.focus();

          return;
        }


        if (name.length > 60) {

          setStatus(
            profileFormStatus,
            "Name must be 60 characters or less.",
            "error"
          );

          profileEditName.focus();

          return;
        }


        // Mobile validation
        if (
          !/^\d{10}$/.test(mobile)
        ) {

          setStatus(
            profileFormStatus,
            "Please enter a valid 10-digit mobile number.",
            "error"
          );

          profileEditMobile.focus();

          return;
        }


        setStatus(
          profileFormStatus,
          ""
        );

        saveProfileBtn.disabled =
          true;

        cancelProfileBtn.disabled =
          true;

        saveProfileBtn.textContent =
          "Saving...";


        try {

          const response =
            await accountRequest(
              "/api/auth/profile",
              {
                method: "PUT",
                body: JSON.stringify({
                  name,
                  mobile
                })
              }
            );

          const data =
            await response.json();


          // Update profile display
          profileName.textContent =
            data.name || name;

          profileEmail.textContent =
            data.email ||
            profileEmail.textContent;

          profileMobile.textContent =
            data.mobile || mobile;

          profileCreated.textContent =
            formatCreatedDate(
              data.createdAt
            );


          // Keep form synchronized
          profileEditName.value =
            data.name || name;

          profileEditMobile.value =
            data.mobile || mobile;


          setStatus(
            profileFormStatus,
            data.message ||
              "Profile updated successfully.",
            "success"
          );

          setStatus(
            profileStatus,
            "Profile updated successfully.",
            "success"
          );


          // Close edit card after success
          setTimeout(
            () => {

              if (editProfileCard) {
                editProfileCard.hidden =
                  true;
              }

              setStatus(
                profileFormStatus,
                ""
              );
            },
            1500
          );


        } catch (error) {

          if (getToken()) {

            setStatus(
              profileFormStatus,
              error.message,
              "error"
            );
          }

        } finally {

          saveProfileBtn.disabled =
            false;

          cancelProfileBtn.disabled =
            false;

          saveProfileBtn.innerHTML =
            '<i class="fa-solid fa-check" aria-hidden="true"></i> Save Changes';
        }
      }
    );


    // ---------------------------------------------------------
    // Change Password
    // ---------------------------------------------------------

    passwordForm?.addEventListener(
      "submit",
      async (e) => {

        e.preventDefault();

        const current =
          currentPassword.value;

        const next =
          newPassword.value;

        const confirm =
          confirmNewPassword.value;


        // Current password
        if (!current) {

          setStatus(
            passwordFormStatus,
            "Please enter your current password.",
            "error"
          );

          currentPassword.focus();

          return;
        }


        // New password length
        if (
          next.length < 8 ||
          next.length > 72
        ) {

          setStatus(
            passwordFormStatus,
            "New password must be between 8 and 72 characters.",
            "error"
          );

          newPassword.focus();

          return;
        }


        // Confirm password
        if (next !== confirm) {

          setStatus(
            passwordFormStatus,
            "New passwords do not match.",
            "error"
          );

          confirmNewPassword.focus();

          return;
        }


        // Same password
        if (current === next) {

          setStatus(
            passwordFormStatus,
            "New password must be different from your current password.",
            "error"
          );

          newPassword.focus();

          return;
        }


        setStatus(
          passwordFormStatus,
          ""
        );

        changePasswordBtn.disabled =
          true;

        changePasswordBtn.textContent =
          "Changing...";


        try {

          const response =
            await accountRequest(
              "/api/auth/password",
              {
                method: "PUT",
                body: JSON.stringify({
                  currentPassword:
                    current,
                  newPassword:
                    next
                })
              }
            );

          const data =
            await response.json();


          setStatus(
            passwordFormStatus,
            data.message ||
              "Password changed successfully.",
            "success"
          );


          // Clear password fields
          passwordForm.reset();


        } catch (error) {

          if (getToken()) {

            setStatus(
              passwordFormStatus,
              error.message,
              "error"
            );
          }

        } finally {

          changePasswordBtn.disabled =
            false;

          changePasswordBtn.innerHTML =
            '<i class="fa-solid fa-key" aria-hidden="true"></i> Change Password';
        }
      }
    );


    // ---------------------------------------------------------
    // Password Show / Hide
    // ---------------------------------------------------------

    document
      .querySelectorAll(
        ".account-password-toggle"
      )
      .forEach(
        (button) => {

          button.addEventListener(
            "click",
            () => {

              const targetId =
                button.dataset.target;

              const input =
                document.getElementById(
                  targetId
                );

              if (!input) return;


              const showing =
                input.type === "text";


              input.type =
                showing
                  ? "password"
                  : "text";


              button.textContent =
                showing
                  ? "👁"
                  : "🙈";


              const readableName =
                targetId.replaceAll(
                  "-",
                  " "
                );


              button.setAttribute(
                "aria-label",
                showing
                  ? `Show ${readableName}`
                  : `Hide ${readableName}`
              );

              button.setAttribute(
                "title",
                showing
                  ? "Show password"
                  : "Hide password"
              );
            }
          );
        }
      );


    // ---------------------------------------------------------
    // Clear password status while typing
    // ---------------------------------------------------------

    passwordForm?.addEventListener(
      "input",
      () => {

        setStatus(
          passwordFormStatus,
          ""
        );
      }
    );


    // Clear profile status while typing
    profileForm?.addEventListener(
      "input",
      () => {

        setStatus(
          profileFormStatus,
          ""
        );
      }
    );


    // ---------------------------------------------------------
    // Load account on portfolio page
    // ---------------------------------------------------------

    loadProfile();
  }


  // =========================================================
  // FOOTER YEAR
  // =========================================================

  const yearElement = $("#year");

  if (yearElement) {
    yearElement.textContent =
      new Date().getFullYear();
  }

})();
