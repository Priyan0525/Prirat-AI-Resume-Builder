# AI-ATS-Resume-Builder
AI-powered ATS Resume Builder with resume analysis, job matching and interview preparation.

## Deploying the backend to Render

Create a Render Web Service using `backend` as its root directory:

- Build command: `pip install -r requirements.txt`
- Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`
- Health check path: `/health`

Configure these environment variables in Render:

- `AUTH_SECRET_KEY`: required; use a random value of at least 32 characters.
- `FRONTEND_ORIGINS`: comma-separated allowed browser origins. Include
  `https://prirat-ai-resume-builder.vercel.app`.
- `COOKIE_SECURE`: `true` for the HTTPS deployment.
- `COOKIE_SAMESITE`: `lax` when browser requests go through the same-origin
  Vercel proxy.
- `AUTH_DATABASE_PATH`: set to `/var/data/users.db` after attaching a Render
  persistent disk mounted at `/var/data`.
- `INTERVIEW_DB`: set to `/var/data/interview.db` on that same disk.
- `GEMINI_API_KEY`: optional for starting the service; required for Gemini-backed
  resume and interview features.

Other auth settings have code defaults and usually do not need to be set:
`AUTH_ISSUER`, `AUTH_AUDIENCE`, `ACCESS_TOKEN_MINUTES`, `REFRESH_TOKEN_DAYS`,
`MAX_FAILED_ATTEMPTS`, `LOCKOUT_MINUTES`, `CSRF_ENABLED`, and `TRUST_PROXY`.
Only enable `TRUST_PROXY` when the backend accepts forwarded IP headers from a
trusted proxy. `GEMINI_MODEL` selects the optional AI model.

Authentication and resume uploads are forwarded through Vercel functions at
`frontend/api/auth/[...path].js` and `frontend/api/upload-resume.js`. Set the
Vercel project's root directory to `frontend` and configure the server-side
environment variable `RENDER_BACKEND_URL` to the Render service's HTTPS origin
(without an API path). In local development, Vite rewrites
`/api/upload-resume` to the backend's `/upload-resume` endpoint.
The resume upload function allows up to 60 seconds; its timeout should remain
within the maximum duration available to the Vercel project.
For AI Job Matching, set the Vercel build environment variable
`VITE_BACKEND_URL` to that same Render origin; this feature calls `/jobs`
directly. The backend's `FRONTEND_ORIGINS` must include the deployed Vercel
origin for browser CORS.
Keep `VITE_API_BASE_URL` unset or set it to the frontend's own origin so browser
requests use the same-origin proxy; do not point it directly at Render when
using this cookie-based setup. Redeploy Vercel after changing build-time
environment variables.

SQLite files on Render's ordinary filesystem are not durable across service
restarts or redeploys. Attach persistent storage before using the service for
real accounts. SQLite is intended for a single backend instance; use a shared
database such as PostgreSQL before scaling to multiple instances.
