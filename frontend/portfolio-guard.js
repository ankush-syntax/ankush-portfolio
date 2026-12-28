(() => {
    "use strict";

    const API_BASE = window.APP_CONFIG.API_BASE;
    const TOKEN_KEY = "authToken";

    document.documentElement.classList.add(
        "auth-checking"
    );

    function getToken() {
        try {
            return localStorage.getItem(TOKEN_KEY);
        } catch {
            return null;
        }
    }

    function clearToken() {
        try {
            localStorage.removeItem(TOKEN_KEY);
        } catch {
            // Ignore storage errors
        }
    }

    function redirectToLogin() {
        window.location.replace("index.html");
    }

    async function verifyAuthentication() {

        const token = getToken();

        if (!token) {
            redirectToLogin();
            return;
        }

        try {

            const response = await fetch(
                `${API_BASE}/api/auth/me`,
                {
                    method: "GET",
                    headers: {
                        Accept: "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    cache: "no-store"
                }
            );

            if (response.status === 401) {
                // Only a rejected token is deleted, not one we couldn't check
                clearToken();
                redirectToLogin();
                return;
            }

            if (!response.ok) {
                throw new Error(
                    `Authentication check failed: ${response.status}`
                );
            }

            // Authentication successful
            document.documentElement.classList.remove(
                "auth-checking"
            );

        } catch (error) {

            console.error(
                "Authentication check failed:",
                error
            );

            redirectToLogin();
        }
    }

    verifyAuthentication();

})();