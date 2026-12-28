# Portfolio Auth API

Spring Boot 3 + JPA + Spring Security + JWT. Endpoints:

| Method | Path | Needs token | What it does |
|---|---|---|---|
| GET | /api/health | no | Check the server is up |
| POST | /api/auth/register | no | Create an account, returns a token |
| POST | /api/auth/login | no | Log in, returns a token |
| GET | /api/auth/me | yes | Who is logged in |

## Run locally (needs Java 17 and Maven)

1. Make a secret (32+ characters): `openssl rand -base64 48`
2. Set it, then start:

   Windows PowerShell:
   ```
   $env:JWT_SECRET="paste-your-secret-here"
   mvn spring-boot:run
   ```
   Mac/Linux:
   ```
   export JWT_SECRET="paste-your-secret-here"
   mvn spring-boot:run
   ```
3. Test: `curl http://localhost:8080/api/health`
4. Serve your portfolio from `http://localhost:5500` (VS Code Live Server) so CORS allows it.

Local data is stored in `./data/authdb` (H2 file). Delete the `data` folder to reset.

## Environment variables

| Name | Required | Meaning |
|---|---|---|
| JWT_SECRET | yes | At least 32 characters. Never commit it. |
| ALLOWED_ORIGINS | production | Your site, e.g. `https://ankush1.vercel.app` (comma separated, no trailing slash) |
| DB_URL, DB_USER, DB_PASSWORD | production | PostgreSQL, e.g. `jdbc:postgresql://HOST:5432/DBNAME?sslmode=require` |
| JWT_EXPIRATION_MINUTES | no | Default 120 |

## Deploy (example: Render)

1. Push this folder to its own GitHub repo.
2. Create a free PostgreSQL database (Render, Neon or Supabase) and copy its host, name, user and password.
3. On Render create a **Web Service** from the repo, runtime **Docker**.
4. Add the environment variables from the table above.
5. Open `https://YOUR-SERVICE.onrender.com/api/health`. It should say `{"status":"ok"}`.
6. In `auth.js` change `API_BASE` to that URL, then redeploy the portfolio.

Free hosts sleep when idle, so the first request after a break can take about 30 seconds. H2 files are wiped on redeploy, so use PostgreSQL in production.

## Security notes and next steps

- Passwords are hashed with BCrypt. Plain passwords are never stored or logged.
- Login errors never reveal whether an email exists.
- Next steps: limit login attempts (for example with Bucket4j), email verification, password reset, and refresh tokens.
