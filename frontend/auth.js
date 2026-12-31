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
    const statusEl = $("#auth-status");

    const otpView = $("#otp-view");
    const otpForm = $("#otp-form");
    const otpInput = $("#otp-input");
    const otpEmail = $("#otp-email");
    const otpResend = $("#otp-resend");
    const otpBack = $("#otp-back");

    const forgotView = $("#forgot-view");
    const forgotEmailForm = $("#forgot-email-form");
    const forgotEmailInput = $("#forgot-email");
    const forgotOtpStep = $("#forgot-otp-step");
    const forgotEmailStep = $("#forgot-email-step");
    const forgotOtpForm = $("#forgot-otp-form");
    const forgotOtpInput = $("#forgot-otp-input");
    const forgotOtpEmail = $("#forgot-otp-email");
    const forgotOtpResend = $("#forgot-otp-resend");
    const forgotOtpBack = $("#forgot-otp-back");
    const resetPasswordStep = $("#reset-password-step");
    const resetPasswordForm = $("#reset-password-form");
    const resetPasswordInput = $("#reset-password");
    const resetPasswordConfirm = $("#reset-password2");
    const forgotBackLogin = $("#forgot-back-login");

    // Registration OTP state
    let pendingEmail = "";
    let cooldownTimer = null;
    let turnstileWidgetId = null;

    // Password reset state
    let forgotEmail = "";
    let resetToken = "";
    let forgotCooldownTimer = null;
    let forgotTurnstileWidgetId = null;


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

        const showTabs =
            view === "login" ||
            view === "register";

        tabBar.hidden = !showTabs;
        otpView.hidden = view !== "otp";
        forgotView.hidden = view !== "forgot";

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


    // =========================================================
    // MOBILE CLEANING
    // =========================================================

    // Accept common Indian mobile formats:
    // 9016183474
    // 90161 83474
    // 09016183474
    // +91 9016183474
    // +91-9016183474
    // 0091 9016183474

    function cleanMobile(value) {

        let digits = String(value || "")
            .replace(/\D/g, "");

        if (digits.startsWith("00")) {
            digits = digits.slice(2);
        }

        if (
            digits.length === 12 &&
            digits.startsWith("91")
        ) {
            digits = digits.slice(2);

        } else if (
            digits.length === 11 &&
            digits.startsWith("0")
        ) {
            digits = digits.slice(1);
        }

        return digits;
    }


    // =========================================================
    // FORM VALIDATION
    // =========================================================

    function setFieldError(
        input,
        errorElement,
        message
    ) {

        if (!input || !errorElement) {
            return;
        }

        errorElement.textContent =
            message || "";

        input.classList.toggle(
            "input-error",
            Boolean(message)
        );

        input.classList.toggle(
            "input-valid",
            !message &&
            input.value.trim() !== ""
        );
    }


    function clearFieldState(
        input,
        errorElement
    ) {

        if (!input || !errorElement) {
            return;
        }

        errorElement.textContent = "";

        input.classList.remove(
            "input-error",
            "input-valid"
        );
    }


    function isValidEmail(email) {

        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/
            .test(email);
    }


    // =========================================================
    // LOGIN VALIDATION
    // =========================================================

    function validateLoginForm() {

        const email = $("#login-email");
        const password = $("#login-password");

        const emailError =
            $("#login-email-error");

        const passwordError =
            $("#login-password-error");

        let valid = true;


        // Email
        if (!email.value.trim()) {

            setFieldError(
                email,
                emailError,
                "Email is required."
            );

            valid = false;

        } else if (
            !isValidEmail(email.value.trim())
        ) {

            setFieldError(
                email,
                emailError,
                "Enter a valid email address."
            );

            valid = false;

        } else {

            setFieldError(
                email,
                emailError,
                ""
            );
        }


        // Password
        if (!password.value) {

            setFieldError(
                password,
                passwordError,
                "Password is required."
            );

            valid = false;

        } else {

            setFieldError(
                password,
                passwordError,
                ""
            );
        }


        return valid;
    }


    // =========================================================
    // REGISTER VALIDATION
    // =========================================================

    function validateRegisterForm() {

        const name = $("#reg-name");
        const email = $("#reg-email");
        const mobile = $("#reg-mobile");
        const password = $("#reg-password");
        const confirmPassword =
            $("#reg-password2");


        const nameError =
            $("#reg-name-error");

        const emailError =
            $("#reg-email-error");

        const mobileError =
            $("#reg-mobile-error");

        const passwordError =
            $("#reg-password-error");

        const confirmError =
            $("#reg-password2-error");


        let valid = true;


        // -----------------------------------------------------
        // NAME
        // -----------------------------------------------------

        const nameValue =
            name.value.trim();

        if (!nameValue) {

            setFieldError(
                name,
                nameError,
                "Name is required."
            );

            valid = false;

        } else if (
            nameValue.length > 60
        ) {

            setFieldError(
                name,
                nameError,
                "Name must be 60 characters or less."
            );

            valid = false;

        } else {

            setFieldError(
                name,
                nameError,
                ""
            );
        }


        // -----------------------------------------------------
        // EMAIL
        // -----------------------------------------------------

        const emailValue =
            email.value.trim();

        if (!emailValue) {

            setFieldError(
                email,
                emailError,
                "Email is required."
            );

            valid = false;

        } else if (
            !isValidEmail(emailValue)
        ) {

            setFieldError(
                email,
                emailError,
                "Enter a valid email address."
            );

            valid = false;

        } else {

            setFieldError(
                email,
                emailError,
                ""
            );
        }


        // -----------------------------------------------------
        // MOBILE
        // -----------------------------------------------------

        const mobileValue =
            cleanMobile(mobile.value);

        if (!mobileValue) {

            setFieldError(
                mobile,
                mobileError,
                "Mobile number is required."
            );

            valid = false;

        } else if (
            !/^[0-9]{10}$/.test(mobileValue)
        ) {

            setFieldError(
                mobile,
                mobileError,
                "Mobile number must be exactly 10 digits."
            );

            valid = false;

        } else {

            setFieldError(
                mobile,
                mobileError,
                ""
            );
        }


        // -----------------------------------------------------
        // PASSWORD
        // -----------------------------------------------------

        if (!password.value) {

            setFieldError(
                password,
                passwordError,
                "Password is required."
            );

            valid = false;

        } else if (
            password.value.length < 8
        ) {

            setFieldError(
                password,
                passwordError,
                "Password must contain at least 8 characters."
            );

            valid = false;

        } else if (
            password.value.length > 72
        ) {

            setFieldError(
                password,
                passwordError,
                "Password must not exceed 72 characters."
            );

            valid = false;

        } else {

            setFieldError(
                password,
                passwordError,
                ""
            );
        }


        // -----------------------------------------------------
        // CONFIRM PASSWORD
        // -----------------------------------------------------

        if (!confirmPassword.value) {

            setFieldError(
                confirmPassword,
                confirmError,
                "Please confirm your password."
            );

            valid = false;

        } else if (
            password.value !==
            confirmPassword.value
        ) {

            setFieldError(
                confirmPassword,
                confirmError,
                "Passwords do not match."
            );

            valid = false;

        } else {

            setFieldError(
                confirmPassword,
                confirmError,
                ""
            );
        }


        return valid;
    }


    // =========================================================
    // PASSWORD STRENGTH
    // =========================================================

    const regPassword =
        $("#reg-password");

    const passwordStrength =
        $("#password-strength");

    const passwordStrengthFill =
        $("#password-strength-fill");

    const passwordStrengthText =
        $("#password-strength-text");


    function updatePasswordStrength() {

        if (
            !regPassword ||
            !passwordStrength
        ) {
            return;
        }

        const password =
            regPassword.value;


        passwordStrength.classList.remove(
            "weak",
            "medium",
            "strong"
        );


        if (passwordStrengthFill) {
            passwordStrengthFill.style.width =
                "0";
        }

        if (passwordStrengthText) {
            passwordStrengthText.textContent =
                "";
        }


        if (!password) {
            return;
        }


        let score = 0;


        if (password.length >= 8) {
            score++;
        }

        if (/[A-Z]/.test(password)) {
            score++;
        }

        if (/[a-z]/.test(password)) {
            score++;
        }

        if (/[0-9]/.test(password)) {
            score++;
        }

        if (/[^A-Za-z0-9]/.test(password)) {
            score++;
        }


        if (score <= 2) {

            passwordStrength.classList.add(
                "weak"
            );

            if (passwordStrengthText) {
                passwordStrengthText.textContent =
                    "Weak password";
            }

        } else if (score <= 4) {

            passwordStrength.classList.add(
                "medium"
            );

            if (passwordStrengthText) {
                passwordStrengthText.textContent =
                    "Medium password";
            }

        } else {

            passwordStrength.classList.add(
                "strong"
            );

            if (passwordStrengthText) {
                passwordStrengthText.textContent =
                    "Strong password";
            }
        }
    }


    if (regPassword) {

        regPassword.addEventListener(
            "input",
            updatePasswordStrength
        );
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

            headers["Content-Type"] =
                "application/json";
        }


        if (auth) {

            const token = getToken();


            if (!token) {

                const error =
                    new Error(
                        "No saved login token. Please log in."
                    );

                error.status = 401;

                throw error;
            }


            headers["Authorization"] =
                `Bearer ${token}`;
        }


        const maxAttempts = 3;


        for (
            let attempt = 1;
            attempt <= maxAttempts;
            attempt++
        ) {

            try {

                const response =
                    await fetch(
                        `${API_BASE}${path}`,
                        {
                            method,
                            headers,
                            body:
                                body !== null
                                    ? JSON.stringify(body)
                                    : undefined
                        }
                    );


                let data = null;


                try {

                    data =
                        await response.json();

                } catch {
                    // No JSON response
                }


                // Render cold start
                if (
                    (
                        response.status === 502 ||
                        response.status === 503 ||
                        response.status === 504
                    ) &&
                    attempt < maxAttempts
                ) {

                    say(
                        `Server is waking up... retrying (${attempt}/${maxAttempts})`
                    );


                    await new Promise(
                        resolve =>
                            setTimeout(
                                resolve,
                                5000
                            )
                    );


                    continue;
                }


                if (!response.ok) {

                    const error =
                        new Error(
                            data?.message ||
                            `Something went wrong (${response.status}).`
                        );


                    error.status =
                        response.status;


                    throw error;
                }


                return data;


            } catch (error) {


                // Network failure
                if (
                    !error.status &&
                    attempt < maxAttempts
                ) {

                    say(
                        `Server is waking up... retrying (${attempt}/${maxAttempts})`
                    );


                    await new Promise(
                        resolve =>
                            setTimeout(
                                resolve,
                                5000
                            )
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
    // FORM SUBMIT HELPER
    // =========================================================

    async function submitForm(
        form,
        action
    ) {

        const button =
            form.querySelector(
                "button[type=submit]"
            );


        const originalText =
            button.textContent;


        button.disabled = true;

        button.textContent =
            "Please wait...";


        try {

            await action();

        } catch (error) {

            console.error(
                "Authentication error:",
                error
            );

            say(error.message);

        } finally {

            button.disabled = false;

            button.textContent =
                originalText;
        }
    }


    // =========================================================
    // CLOUDFLARE TURNSTILE
    // LOGIN ONLY
    // =========================================================

    function renderTurnstile() {

        const box =
            $("#turnstile-widget");


        if (!box) {
            return;
        }


        if (
            !TURNSTILE_SITE_KEY ||
            TURNSTILE_SITE_KEY.startsWith(
                "PASTE_"
            )
        ) {

            say(
                "CAPTCHA is not configured yet (TURNSTILE_SITE_KEY in config.js)."
            );

            return;
        }


        // Cloudflare loads asynchronously
        let waited = 0;


        const timer =
            setInterval(() => {

                if (window.turnstile) {

                    clearInterval(timer);


                    turnstileWidgetId =
                        window.turnstile.render(
                            box,
                            {
                                sitekey:
                                    TURNSTILE_SITE_KEY,

                                theme:
                                    document
                                        .documentElement
                                        .getAttribute(
                                            "data-theme"
                                        ) === "dark"
                                        ? "dark"
                                        : "light"
                            }
                        );

                } else {

                    waited += 100;


                    if (
                        waited >= 15000
                    ) {

                        clearInterval(timer);


                        say(
                            "CAPTCHA could not load. Please refresh the page."
                        );
                    }
                }

            }, 100);
    }


    function getTurnstileToken() {

        const token =
            turnstileWidgetId !== null &&
            window.turnstile
                ? window.turnstile.getResponse(
                    turnstileWidgetId
                )
                : "";


        if (!token) {

            throw new Error(
                "Please complete the CAPTCHA."
            );
        }


        return token;
    }


    // Turnstile token can be used only once
    function resetTurnstile() {

        if (
            turnstileWidgetId !== null &&
            window.turnstile
        ) {

            window.turnstile.reset(
                turnstileWidgetId
            );
        }
    }


    function renderForgotTurnstile() {

        const box = $("#forgot-turnstile-widget");

        if (!box || !TURNSTILE_SITE_KEY || TURNSTILE_SITE_KEY.startsWith("PASTE_")) {
            return;
        }

        if (forgotTurnstileWidgetId !== null && window.turnstile) {
            return;
        }

        let waited = 0;

        const timer = setInterval(() => {
            if (window.turnstile) {
                clearInterval(timer);

                forgotTurnstileWidgetId = window.turnstile.render(
                    box,
                    {
                        sitekey: TURNSTILE_SITE_KEY,
                        theme: document.documentElement.getAttribute("data-theme") === "dark"
                            ? "dark"
                            : "light"
                    }
                );
            } else {
                waited += 100;
                if (waited >= 15000) {
                    clearInterval(timer);
                    say("CAPTCHA could not load. Please refresh the page.");
                }
            }
        }, 100);
    }


    function getForgotTurnstileToken() {

        const token =
            forgotTurnstileWidgetId !== null && window.turnstile
                ? window.turnstile.getResponse(forgotTurnstileWidgetId)
                : "";

        if (!token) {
            throw new Error("Please complete the CAPTCHA.");
        }

        return token;
    }


    function resetForgotTurnstile() {
        if (forgotTurnstileWidgetId !== null && window.turnstile) {
            window.turnstile.reset(forgotTurnstileWidgetId);
        }
    }


    function startForgotCooldown(seconds) {
        clearInterval(forgotCooldownTimer);

        let left = seconds;

        const tick = () => {
            if (left > 0) {
                forgotOtpResend.disabled = true;
                forgotOtpResend.textContent = `Resend code in ${left}s`;
                left--;
            } else {
                clearInterval(forgotCooldownTimer);
                forgotOtpResend.disabled = false;
                forgotOtpResend.textContent = "Resend code";
            }
        };

        tick();
        forgotCooldownTimer = setInterval(tick, 1000);
    }


    // =========================================================
    // OTP RESEND COUNTDOWN
    // =========================================================

    function startCooldown(seconds) {

        clearInterval(
            cooldownTimer
        );


        let left = seconds;


        const tick = () => {

            if (left > 0) {

                otpResend.disabled = true;

                otpResend.textContent =
                    `Resend OTP in ${left}s`;

                left--;

            } else {

                clearInterval(
                    cooldownTimer
                );

                otpResend.disabled =
                    false;

                otpResend.textContent =
                    "Resend OTP";
            }
        };


        tick();

        cooldownTimer =
            setInterval(
                tick,
                1000
            );
    }


    // =========================================================
    // TABS
    // =========================================================

    Object.entries(tabs).forEach(
        ([view, button]) => {

            button.addEventListener(
                "click",
                () => {
                    show(view);
                }
            );
        }
    );


    // =========================================================
    // LOGIN PASSWORD VISIBILITY
    // =========================================================

    const loginPassword =
        $("#login-password");

    const toggleLoginPassword =
        $("#toggle-login-password");


    if (
        loginPassword &&
        toggleLoginPassword
    ) {

        toggleLoginPassword.addEventListener(
            "click",
            () => {

                const showing =
                    loginPassword.type ===
                    "text";


                loginPassword.type =
                    showing
                        ? "password"
                        : "text";


                toggleLoginPassword.textContent =
                    showing
                        ? "👁"
                        : "🙈";


                toggleLoginPassword.setAttribute(
                    "aria-label",
                    showing
                        ? "Show password"
                        : "Hide password"
                );


                toggleLoginPassword.setAttribute(
                    "title",
                    showing
                        ? "Show password"
                        : "Hide password"
                );
            }
        );
    }


    // =========================================================
    // REGISTER PASSWORD VISIBILITY
    // =========================================================

    function setupPasswordToggle(
        inputId,
        buttonId
    ) {

        const input =
            $(`#${inputId}`);

        const button =
            $(`#${buttonId}`);


        if (!input || !button) {
            return;
        }


        button.addEventListener(
            "click",
            () => {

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


                button.setAttribute(
                    "aria-label",
                    showing
                        ? "Show password"
                        : "Hide password"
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


    setupPasswordToggle(
        "reg-password",
        "toggle-reg-password"
    );


    setupPasswordToggle(
        "reg-password2",
        "toggle-reg-password2"
    );


    // =========================================================
    // LOGIN
    // email + password + CAPTCHA
    // =========================================================

    forms.login.addEventListener(
        "submit",
        (event) => {

            event.preventDefault();


            submitForm(
                forms.login,
                async () => {

                    const email =
                        $("#login-email")
                            .value
                            .trim();


                    const password =
                        $("#login-password")
                            .value;


                    // Frontend validation
                    if (!validateLoginForm()) {
                        return;
                    }


                    const turnstileToken =
                        getTurnstileToken();


                    let data;


                    try {

                        data =
                            await api(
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
                    if (
                        !setToken(data.token)
                    ) {

                        throw new Error(
                            "Your browser is blocking storage for this site."
                        );
                    }


                    // Verify JWT before entering portfolio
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
                }
            );
        }
    );


    // =========================================================
    // REGISTER
    // STEP 1: SEND OTP
    // =========================================================

    forms.register.addEventListener(
        "submit",
        (event) => {

            event.preventDefault();


            submitForm(
                forms.register,
                async () => {

                    const name =
                        $("#reg-name")
                            .value
                            .trim();


                    const email =
                        $("#reg-email")
                            .value
                            .trim();


                    const mobile =
                        cleanMobile(
                            $("#reg-mobile")
                                .value
                        );


                    const password =
                        $("#reg-password")
                            .value;


                    const confirmPassword =
                        $("#reg-password2")
                            .value;


                    // Frontend validation
                    if (
                        !validateRegisterForm()
                    ) {
                        return;
                    }


                    const data =
                        await api(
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


                    // No JWT yet.
                    // Account is created after OTP verification.

                    pendingEmail =
                        email;


                    otpEmail.textContent =
                        data?.email ||
                        email;


                    otpInput.value = "";


                    forms.register.reset();


                    // Reset password strength UI
                    updatePasswordStrength();


                    show("otp");


                    say(
                        data?.message ||
                        "OTP sent to your email.",
                        true
                    );


                    startCooldown(
                        RESEND_COOLDOWN_SECONDS
                    );


                    otpInput.focus();
                }
            );
        }
    );


    // =========================================================
    // LIVE VALIDATION
    // =========================================================

    $("#login-email")?.addEventListener(
        "blur",
        validateLoginForm
    );


    $("#login-password")?.addEventListener(
        "blur",
        validateLoginForm
    );


    $("#reg-name")?.addEventListener(
        "blur",
        validateRegisterForm
    );


    $("#reg-email")?.addEventListener(
        "blur",
        validateRegisterForm
    );


    $("#reg-mobile")?.addEventListener(
        "blur",
        validateRegisterForm
    );


    $("#reg-password")?.addEventListener(
        "blur",
        validateRegisterForm
    );


    $("#reg-password2")?.addEventListener(
        "blur",
        validateRegisterForm
    );


    // Confirm password live validation
    $("#reg-password2")?.addEventListener(
        "input",
        () => {

            const password =
                $("#reg-password").value;


            const confirmPassword =
                $("#reg-password2").value;


            const errorElement =
                $("#reg-password2-error");


            if (!confirmPassword) {

                clearFieldState(
                    $("#reg-password2"),
                    errorElement
                );

                return;
            }


            if (
                password !==
                confirmPassword
            ) {

                setFieldError(
                    $("#reg-password2"),
                    errorElement,
                    "Passwords do not match."
                );

            } else {

                setFieldError(
                    $("#reg-password2"),
                    errorElement,
                    ""
                );
            }
        }
    );


    // Mobile live validation
    $("#reg-mobile")?.addEventListener(
        "input",
        () => {

            const input =
                $("#reg-mobile");

            const value =
                cleanMobile(input.value);

            const errorElement =
                $("#reg-mobile-error");


            if (!value) {

                clearFieldState(
                    input,
                    errorElement
                );

                return;
            }


            if (
                /^[0-9]{10}$/.test(value)
            ) {

                setFieldError(
                    input,
                    errorElement,
                    ""
                );

            } else {

                setFieldError(
                    input,
                    errorElement,
                    "Mobile number must be exactly 10 digits."
                );
            }
        }
    );


    // =========================================================
    // REGISTER STEP 2
    // VERIFY OTP
    // =========================================================

    otpInput.addEventListener(
        "input",
        () => {

            otpInput.value =
                otpInput.value
                    .replace(/\D/g, "")
                    .slice(0, 6);
        }
    );


    otpForm.addEventListener(
        "submit",
        (event) => {

            event.preventDefault();


            submitForm(
                otpForm,
                async () => {

                    const otp =
                        otpInput.value.trim();


                    if (
                        !/^[0-9]{6}$/.test(otp)
                    ) {

                        throw new Error(
                            "Enter the 6-digit OTP."
                        );
                    }


                    const data =
                        await api(
                            "/api/auth/verify-otp",
                            {
                                method: "POST",

                                body: {
                                    email:
                                        pendingEmail,
                                    otp
                                }
                            }
                        );


                    if (!data?.token) {

                        throw new Error(
                            "Verification succeeded, but the server did not return a token."
                        );
                    }


                    if (
                        !setToken(data.token)
                    ) {

                        throw new Error(
                            "Your browser is blocking storage for this site."
                        );
                    }


                    // Verify JWT before entering portfolio
                    await api(
                        "/api/auth/me",
                        {
                            auth: true
                        }
                    );


                    say(
                        "Email verified. Opening your portfolio...",
                        true
                    );


                    clearInterval(
                        cooldownTimer
                    );


                    pendingEmail = "";


                    window.location.replace(
                        "portfolio.html"
                    );
                }
            );
        }
    );


    // =========================================================
    // RESEND OTP
    // =========================================================

    otpResend.addEventListener(
        "click",
        async () => {

            if (!pendingEmail) {
                return;
            }


            otpResend.disabled = true;


            try {

                const data =
                    await api(
                        "/api/auth/resend-otp",
                        {
                            method: "POST",

                            body: {
                                email:
                                    pendingEmail
                            }
                        }
                    );


                say(
                    data?.message ||
                    "A new OTP has been sent.",
                    true
                );


                startCooldown(
                    RESEND_COOLDOWN_SECONDS
                );


            } catch (error) {

                console.error(
                    "Resend OTP error:",
                    error
                );


                say(error.message);


                // Server may return:
                // "Please wait 42 seconds..."

                const match =
                    /(\d+)\s*second/i
                        .exec(
                            error.message
                        );


                const seconds =
                    error.status === 429
                        ? (
                            match
                                ? Number(match[1])
                                : RESEND_COOLDOWN_SECONDS
                        )
                        : 5;


                startCooldown(seconds);
            }
        }
    );


    // =========================================================
    // OTP BACK
    // =========================================================

    otpBack.addEventListener(
        "click",
        () => {

            clearInterval(
                cooldownTimer
            );


            pendingEmail = "";

            otpInput.value = "";


            show("register");
        }
    );


    // =========================================================
    // FORGOT PASSWORD
    // =========================================================

    function showForgotStep(step) {
        forgotEmailStep.hidden = step !== "email";
        forgotOtpStep.hidden = step !== "otp";
        resetPasswordStep.hidden = step !== "password";
    }


    $("#forgot-password-link")?.addEventListener(
        "click",
        () => {
            show("forgot");
            showForgotStep("email");
            forgotEmailInput.value = "";
            forgotEmail = "";
            resetToken = "";
            renderForgotTurnstile();
            forgotEmailInput.focus();
        }
    );


    forgotEmailForm?.addEventListener(
        "submit",
        (event) => {
            event.preventDefault();

            submitForm(
                forgotEmailForm,
                async () => {
                    const email = forgotEmailInput.value.trim();

                    if (!isValidEmail(email)) {
                        setFieldError(
                            forgotEmailInput,
                            $("#forgot-email-error"),
                            "Enter a valid email address."
                        );
                        return;
                    }

                    setFieldError(
                        forgotEmailInput,
                        $("#forgot-email-error"),
                        ""
                    );

                    const turnstileToken = getForgotTurnstileToken();

                    const data = await api(
                        "/api/auth/forgot-password",
                        {
                            method: "POST",
                            body: {
                                email,
                                turnstileToken
                            }
                        }
                    );

                    forgotEmail = email;
                    forgotOtpEmail.textContent = email;
                    forgotOtpInput.value = "";

                    resetForgotTurnstile();
                    showForgotStep("otp");
                    say(
                        data?.message ||
                        "If an account exists for that email, a password reset code has been sent.",
                        true
                    );
                    startForgotCooldown(RESEND_COOLDOWN_SECONDS);
                    forgotOtpInput.focus();
                }
            );
        }
    );


    forgotOtpInput?.addEventListener(
        "input",
        () => {
            forgotOtpInput.value = forgotOtpInput.value
                .replace(/\D/g, "")
                .slice(0, 6);
        }
    );


    forgotOtpForm?.addEventListener(
        "submit",
        (event) => {
            event.preventDefault();

            submitForm(
                forgotOtpForm,
                async () => {
                    const otp = forgotOtpInput.value.trim();

                    if (!/^[0-9]{6}$/.test(otp)) {
                        throw new Error("Enter the 6-digit OTP.");
                    }

                    const data = await api(
                        "/api/auth/verify-reset-otp",
                        {
                            method: "POST",
                            body: {
                                email: forgotEmail,
                                otp
                            }
                        }
                    );

                    if (!data?.resetToken) {
                        throw new Error("OTP verified, but the reset session could not be created.");
                    }

                    resetToken = data.resetToken;
                    clearInterval(forgotCooldownTimer);
                    showForgotStep("password");
                    say("Code verified. Create your new password.", true);
                    resetPasswordInput.focus();
                }
            );
        }
    );


    forgotOtpResend?.addEventListener(
        "click",
        async () => {
            if (!forgotEmail) return;

            forgotOtpResend.disabled = true;

            try {
                const data = await api(
                    "/api/auth/resend-reset-otp",
                    {
                        method: "POST",
                        body: {
                            email: forgotEmail
                        }
                    }
                );

                say(data?.message || "A new password reset code has been sent.", true);
                startForgotCooldown(RESEND_COOLDOWN_SECONDS);
            } catch (error) {
                console.error("Password reset resend error:", error);
                say(error.message);

                const match = /(\d+)\s*second/i.exec(error.message);
                const seconds = error.status === 429
                    ? (match ? Number(match[1]) : RESEND_COOLDOWN_SECONDS)
                    : 5;

                startForgotCooldown(seconds);
            }
        }
    );


    forgotOtpBack?.addEventListener(
        "click",
        () => {
            clearInterval(forgotCooldownTimer);
            showForgotStep("email");
            resetToken = "";
            renderForgotTurnstile();
            forgotEmailInput.focus();
        }
    );


    resetPasswordForm?.addEventListener(
        "submit",
        (event) => {
            event.preventDefault();

            submitForm(
                resetPasswordForm,
                async () => {
                    const password = resetPasswordInput.value;
                    const confirm = resetPasswordConfirm.value;

                    if (password.length < 8 || password.length > 72) {
                        throw new Error("Password must be between 8 and 72 characters.");
                    }

                    if (password !== confirm) {
                        throw new Error("Passwords do not match.");
                    }

                    if (!resetToken || !forgotEmail) {
                        throw new Error("Your password reset session has expired. Please start again.");
                    }

                    const data = await api(
                        "/api/auth/reset-password",
                        {
                            method: "POST",
                            body: {
                                email: forgotEmail,
                                resetToken,
                                newPassword: password
                            }
                        }
                    );

                    resetPasswordForm.reset();
                    resetToken = "";
                    forgotEmail = "";
                    clearInterval(forgotCooldownTimer);
                    show("login");
                    say(
                        data?.message || "Password reset successfully. Please log in again.",
                        true
                    );
                    $("#login-email").focus();
                }
            );
        }
    );


    setupPasswordToggle(
        "reset-password",
        "toggle-reset-password"
    );


    setupPasswordToggle(
        "reset-password2",
        "toggle-reset-password2"
    );


    forgotBackLogin?.addEventListener(
        "click",
        () => {
            clearInterval(forgotCooldownTimer);
            resetToken = "";
            forgotEmail = "";
            show("login");
            $("#login-email").focus();
        }
    );


    // =========================================================
    // LOGOUT
    // =========================================================

    const logoutButton =
        $("#logout-btn");


    if (logoutButton) {

        logoutButton.addEventListener(
            "click",
            () => {

                setToken(null);


                window.location.replace(
                    "index.html"
                );
            }
        );
    }


    // =========================================================
    // INITIAL AUTH CHECK
    // =========================================================

    (async function init() {

        show("login");


        renderTurnstile();


        const token =
            getToken();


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


            if (
                error.status === 401
            ) {

                setToken(null);


                say(
                    "Your session has expired. Please log in again."
                );

            } else {

                say(
                    error.message
                );
            }
        }

    })();

})();