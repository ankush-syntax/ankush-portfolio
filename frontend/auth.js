(() => {
    "use strict";

    const API_BASE = window.APP_CONFIG.API_BASE;
    const TOKEN_KEY = "authToken";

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

    function show(view) {
        const loggedIn = view === "account";

        tabBar.hidden = loggedIn;
        account.hidden = !loggedIn;

        Object.keys(forms).forEach((key) => {
            forms[key].hidden = loggedIn || key !== view;

            tabs[key].setAttribute(
                "aria-selected",
                String(key === view)
            );
        });

        if (!loggedIn) {
            say("");
        }
    }

    function showAccount(user) {
        $("#acc-name").textContent = user.name;
        $("#acc-email").textContent = user.email;

        show("account");
    }

    // =========================================================
    // API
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
    // TABS
    // =========================================================

    Object.entries(tabs).forEach(([view, button]) => {
        button.addEventListener("click", () => {
            show(view);
        });
    });

    // =========================================================
    // LOGIN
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

            const data = await api(
                "/api/auth/login",
                {
                    method: "POST",
                    body: {
                        email,
                        password
                    }
                }
            );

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
    // REGISTER
    // =========================================================

    forms.register.addEventListener("submit", (event) => {
        event.preventDefault();

        submitForm(forms.register, async () => {

            const name =
                $("#reg-name").value.trim();

            const email =
                $("#reg-email").value.trim();

            const mobile =
                $("#reg-mobile").value.trim();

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

            if (!data?.token) {
                throw new Error(
                    "Registration succeeded, but the server did not return a token."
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

            forms.register.reset();

            window.location.replace(
                "portfolio.html"
            );
        });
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