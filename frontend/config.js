// One place to configure the website.
// API_BASE: your Spring Boot API (local: http://localhost:8080).
// TURNSTILE_SITE_KEY: the PUBLIC site key from Cloudflare Turnstile. The secret key goes only on Render.
//   For local testing you can use Cloudflare's test key: 1x00000000000000000000AA
window.APP_CONFIG = Object.freeze({
    API_BASE: "https://ankush-portfolio-4bzy.onrender.com",
    TURNSTILE_SITE_KEY: "0x4AAAAAAHJN22RdD3YGItMg"
});