(() => {
    "use strict";

    const API_BASE = window.APP_CONFIG.API_BASE;
    const TURNSTILE_SITE_KEY = window.APP_CONFIG.TURNSTILE_SITE_KEY;
    const TOKEN_KEY = "authToken";
    const RESEND_COOLDOWN_SECONDS = 60;

    const $ = (selector) => document.querySelector(selector);

    const tabs = {
        login: $("#tab-login"),
        register: $("#tab-register")
    };

    const forms = {
        login: $("#login-form"),
        register: $("#register-form")
    };

    const tabBar = $(".auth-tabs");
    const account = $("#account");
    const statusEl = $("#auth-status");

    const otpView = $("#otp-view");
    const otpForm = $("#otp-form");
    const otpInput = $("#otp-input");
    const otpEmail = $("#otp-email");
    const otpResend = $("#otp-resend");
    const otpBack = $("#otp-back");

    // Email used for the registration that is waiting for its OTP
    let pendingEmail = "";
    let cooldownTimer = null;
    let turnstileWidgetId = null;

    // =========================================================
    // TOKEN
    // =========================================================

    function getToken() {
        try {
            return localStorage.getItem(TOKEN_KEY);
        } catch {
            return null;
        }
    }

    function setToken(token) {
        try {
            if (token) {
                localStorage.setItem(TOKEN_KEY, token);
            } else {
                localStorage.removeItem(TOKEN_KEY);
            }
            return true;
        } catch {
            return false;
        }
    }

    // =========================================================
    // UI
    // =========================================================

    function say(message, success = false) {
        if (!statusEl) return;

        statusEl.textContent = message;
        statusEl.classList.toggle("ok", success);
    }

    // view: "login", "register", "otp" or "account"
    function show(view) {
        const showTabs = view === "login" || view === "register";

        tabBar.hidden = !showTabs;
        otpView.hidden = view !== "otp";
        account.hidden = view !== "account";

        Object.keys(forms).forEach((key) => {
            forms[key].hidden = key !== view;

            tabs[key].setAttribute(
                "aria-selected",
                String(key === view)
            );
        });

        if (view !== "account") {
            say("");
        }
    }

    function showAccount(user) {
        $("#acc-name").textContent = user.name;
        $("#acc-email").textContent = user.email;

        show("account");
    }

    // Accept common ways of writing an Indian mobile number:
    // 9016183474, 90161 83474, 09016183474, +91 9016183474, +91-9016183474, 0091 9016183474
    function cleanMobile(value) {
        let digits = String(value || "").replace(/\D/g, "");

        if (digits.startsWith("00")) {
            digits = digits.slice(2);
        }

        if (digits.length === 12 && digits.startsWith("91")) {
            digits = digits.slice(2);
        } else if (digits.length === 11 && digits.startsWith("0")) {
            digits = digits.slice(1);
        }

        return digits;
    }

    // =========================================================
    // API  (retry behaviour for Render cold starts is unchanged)
    // =========================================================

    async function api(
        path,
        {
            method = "GET",
            body = null,
            auth = false
        } = {}
    ) {
        const headers = {
            Accept: "application/json"
        };

        if (body !== null) {
            headers["Content-Type"] = "application/json";
        }

        if (auth) {
            const token = getToken();

            if (!token) {
                const error = new Error(
                    "No saved login token. Please log in."
                );
                error.status = 401;
                throw error;
            }

            headers["Authorization"] = `Bearer ${token}`;
        }

        const maxAttempts = 3;

        for (let attempt = 1; attempt <= maxAttempts; attempt++) {

            try {
                const response = await fetch(
                    `${API_BASE}${path}`,
                    {
                        method,
                        headers,
                        body: body !== null
                            ? JSON.stringify(body)
                            : undefined
                    }
                );

                let data = null;

                try {
                    data = await response.json();
                } catch {
                    // No JSON response
                }

                // Render cold start / temporary server error
                if (
                    (response.status === 502 ||
                     response.status === 503 ||
                     response.status === 504) &&
                    attempt < maxAttempts
                ) {
                    say(
                        `Server is waking up... retrying (${attempt}/${maxAttempts})`
                    );

                    await new Promise(resolve =>
                        setTimeout(resolve, 5000)
                    );

                    continue;
                }

                if (!response.ok) {
                    const error = new Error(
                        data?.message ||
                        `Something went wrong (${response.status}).`
                    );

                    error.status = response.status;

                    throw error;
                }

                return data;

            } catch (error) {

                // Network/connection failure
                if (
                    !error.status &&
                    attempt < maxAttempts
                ) {
                    say(
                        `Server is waking up... retrying (${attempt}/${maxAttempts})`
                    );

                    await new Promise(resolve =>
                        setTimeout(resolve, 5000)
                    );

                    continue;
                }

                if (!error.status) {
                    throw new Error(
                        "Server is temporarily unavailable. Please try again in a moment."
                    );
                }

                throw error;
            }
        }
    }

    // =========================================================
    // FORM HELPER
    // =========================================================

    async function submitForm(form, action) {
        const button =
            form.querySelector("button[type=submit]");

        const originalText = button.textContent;

        button.disabled = true;
        button.textContent = "Please wait...";

        try {
            await action();
        } catch (error) {
            console.error("Authentication error:", error);
            say(error.message);
        } finally {
            button.disabled = false;
            button.textContent = originalText;
        }
    }

    // =========================================================
    // CLOUDFLARE TURNSTILE (login only)
    // =========================================================

    function renderTurnstile() {
        const box = $("#turnstile-widget");

        if (!box) return;

        if (!TURNSTILE_SITE_KEY || TURNSTILE_SITE_KEY.startsWith("PASTE_")) {
            say("CAPTCHA is not configured yet (TURNSTILE_SITE_KEY in config.js).");
            return;
        }

        // The Cloudflare script loads asynchronously, so wait for it
        let waited = 0;

        const timer = setInterval(() => {
            if (window.turnstile) {
                clearInterval(timer);

                turnstileWidgetId = window.turnstile.render(box, {
                    sitekey: TURNSTILE_SITE_KEY,
                    theme: document.documentElement.getAttribute("data-theme") === "dark"
                        ? "dark"
                        : "light"
                });
            } else {
                waited += 100;

                if (waited >= 15000) {
                    clearInterval(timer);
                    say("CAPTCHA could not load. Please refresh the page.");
                }
            }
        }, 100);
    }

    function getTurnstileToken() {
        const token =
            turnstileWidgetId !== null && window.turnstile
                ? window.turnstile.getResponse(turnstileWidgetId)
                : "";

        if (!token) {
            throw new Error("Please complete the CAPTCHA.");
        }

        return token;
    }

    // A Turnstile token can be used only once, so always get a fresh one
    function resetTurnstile() {
        if (turnstileWidgetId !== null && window.turnstile) {
            window.turnstile.reset(turnstileWidgetId);
        }
    }

    // =========================================================
    // OTP RESEND COUNTDOWN
    // =========================================================

    function startCooldown(seconds) {
        clearInterval(cooldownTimer);

        let left = seconds;

        const tick = () => {
            if (left > 0) {
                otpResend.disabled = true;
                otpResend.textContent = `Resend OTP in ${left}s`;
                left--;
            } else {
                clearInterval(cooldownTimer);
                otpResend.disabled = false;
                otpResend.textContent = "Resend OTP";
            }
        };

        tick();
        cooldownTimer = setInterval(tick, 1000);
    }

    // =========================================================
    // TABS
    // =========================================================

    Object.entries(tabs).forEach(([view, button]) => {
        button.addEventListener("click", () => {
            show(view);
        });
    });


    // =========================================================
// LOGIN PASSWORD VISIBILITY
// =========================================================

const loginPassword = $("#login-password");
const toggleLoginPassword = $("#toggle-login-password");

if (loginPassword && toggleLoginPassword) {
    toggleLoginPassword.addEventListener("click", () => {

        const showing = loginPassword.type === "text";

        loginPassword.type = showing ? "password" : "text";

        toggleLoginPassword.textContent = showing ? "👁" : "🙈";
        toggleLoginPassword.setAttribute(
            "aria-label",
            showing ? "Show password" : "Hide password"
        );
        toggleLoginPassword.setAttribute(
            "title",
            showing ? "Show password" : "Hide password"
        );
    });
}

    // =========================================================
    // LOGIN  (email + password + CAPTCHA, no OTP)
    // =========================================================

    forms.login.addEventListener("submit", (event) => {
        event.preventDefault();

        submitForm(forms.login, async () => {

            const email =
                $("#login-email").value.trim();

            const password =
                $("#login-password").value;

            if (!email || !password) {
                throw new Error(
                    "Email and password are required."
                );
            }

            const turnstileToken = getTurnstileToken();

            let data;

            try {
                data = await api(
                    "/api/auth/login",
                    {
                        method: "POST",
                        body: {
                            email,
                            password,
                            turnstileToken
                        }
                    }
                );
            } finally {
                resetTurnstile();
            }

            if (!data?.token) {
                throw new Error(
                    "Login succeeded, but the server did not return a token."
                );
            }

            // Save JWT
            if (!setToken(data.token)) {
                throw new Error("Your browser is blocking storage for this site.");
            }

            // IMPORTANT:
            // Verify the JWT before opening portfolio.
            await api(
                "/api/auth/me",
                {
                    auth: true
                }
            );

            forms.login.reset();

            window.location.replace(
                "portfolio.html"
            );
        });
    });

    // =========================================================
    // REGISTER, step 1: send the OTP
    // =========================================================

    forms.register.addEventListener("submit", (event) => {
        event.preventDefault();

        submitForm(forms.register, async () => {

            const name =
                $("#reg-name").value.trim();

            const email =
                $("#reg-email").value.trim();

            const mobile =
                cleanMobile($("#reg-mobile").value);

            const password =
                $("#reg-password").value;

            const confirmPassword =
                $("#reg-password2").value;

            if (password !== confirmPassword) {
                throw new Error(
                    "Passwords do not match."
                );
            }

            if (!/^[0-9]{10}$/.test(mobile)) {
                throw new Error(
                    "Mobile number must be exactly 10 digits."
                );
            }

            const data = await api(
                "/api/auth/register",
                {
                    method: "POST",
                    body: {
                        name,
                        email,
                        mobile,
                        password
                    }
                }
            );

            // No token yet: the account is created only after the OTP is verified
            pendingEmail = email;
            otpEmail.textContent = data?.email || email;
            otpInput.value = "";

            forms.register.reset();

            show("otp");
            say(data?.message || "OTP sent to your email.", true);
            startCooldown(RESEND_COOLDOWN_SECONDS);
            otpInput.focus();
        });
    });

    // =========================================================
    // REGISTER, step 2: verify the OTP
    // =========================================================

    otpInput.addEventListener("input", () => {
        otpInput.value = otpInput.value.replace(/\D/g, "").slice(0, 6);
    });

    otpForm.addEventListener("submit", (event) => {
        event.preventDefault();

        submitForm(otpForm, async () => {

            const otp = otpInput.value.trim();

            if (!/^[0-9]{6}$/.test(otp)) {
                throw new Error(
                    "Enter the 6-digit OTP."
                );
            }

            const data = await api(
                "/api/auth/verify-otp",
                {
                    method: "POST",
                    body: {
                        email: pendingEmail,
                        otp
                    }
                }
            );

            if (!data?.token) {
                throw new Error(
                    "Verification succeeded, but the server did not return a token."
                );
            }

            if (!setToken(data.token)) {
                throw new Error("Your browser is blocking storage for this site.");
            }

            // Verify JWT before entering portfolio
            await api(
                "/api/auth/me",
                {
                    auth: true
                }
            );

            say("Email verified. Opening your portfolio...", true);

            clearInterval(cooldownTimer);
            pendingEmail = "";

            window.location.replace(
                "portfolio.html"
            );
        });
    });

    otpResend.addEventListener("click", async () => {
        if (!pendingEmail) return;

        otpResend.disabled = true;

        try {
            const data = await api(
                "/api/auth/resend-otp",
                {
                    method: "POST",
                    body: {
                        email: pendingEmail
                    }
                }
            );

            say(data?.message || "A new OTP has been sent.", true);
            startCooldown(RESEND_COOLDOWN_SECONDS);

        } catch (error) {
            console.error("Resend OTP error:", error);
            say(error.message);

            // "Please wait 42 seconds ..." from the server sets the countdown
            const match = /(\d+)\s*second/i.exec(error.message);

            const seconds =
                error.status === 429
                    ? (match ? Number(match[1]) : RESEND_COOLDOWN_SECONDS)
                    : 5;

            startCooldown(seconds);
        }
    });

    otpBack.addEventListener("click", () => {
        clearInterval(cooldownTimer);

        pendingEmail = "";
        otpInput.value = "";

        show("register");
    });

    // =========================================================
    // LOGOUT
    // =========================================================

    const logoutButton = $("#logout-btn");

    if (logoutButton) {
        logoutButton.addEventListener("click", () => {

            setToken(null);

            window.location.replace(
                "index.html"
            );
        });
    }

    // =========================================================
    // INITIAL AUTH CHECK
    // =========================================================

    (async function init() {

        show("login");

        renderTurnstile();

        const token = getToken();

        if (!token) {
            return;
        }

        try {

            await api(
                "/api/auth/me",
                {
                    auth: true
                }
            );

            window.location.replace(
                "portfolio.html"
            );

        } catch (error) {

            if (error.status === 401) {
                setToken(null);

                say(
                    "Your session has expired. Please log in again."
                );
            } else {
                say(error.message);
            }
        }

    })();

})();
