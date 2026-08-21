# Taskflow — full-stack task management

Taskflow is a mobile-first personal task workspace. Users have private task data, attachments, location-aware weather context, pagination, filtering, and transactional email hooks.

## Stack

- **Frontend:** React + Vite, React Router, Axios, and Context API
- **Backend:** Express.js, MongoDB/Mongoose, JWT, and bcrypt
- **Integrations:** Cloudinary uploads, Nodemailer SMTP email, OpenWeatherMap weather

## Local setup

1. Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env`.
2. Set `MONGODB_URI` and a long `JWT_SECRET` in `backend/.env`.
3. Install each app's dependencies: `npm install --prefix backend` and `npm install --prefix frontend`.
4. Run `npm run dev` from the repository root, or run each app independently.
5. Open `http://localhost:5173`.

The API is served on `http://localhost:4000`. Use `GET /health` to verify it is up.

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/auth/register` | Create an account and return a JWT |
| POST | `/api/auth/login` | Sign in and return a JWT |
| GET | `/api/tasks` | Paginated private task list |
| POST | `/api/tasks` | Create task; multipart attachments accepted |
| GET/PATCH/DELETE | `/api/tasks/:id` | Read, update, or delete an owned task |

`GET /tasks` accepts `page`, `limit`, `status`, `priority`, `search`, `startDate`, and `endDate`.

## Architecture and security notes

Each task includes its `userId`, and every task query scopes by the JWT subject—users cannot access another user's task by guessing an ID. Passwords use bcrypt with 12 rounds; JWTs expire after seven days. Route errors are returned through one centralized JSON error handler. The server validates incoming task fields and limits uploads to three files at 8 MB each.

Cloudinary, SMTP, and weather credentials are optional in local development. Without them, attachment metadata and a helpful weather fallback are still displayed; production should configure all variables in the deployment host.

## Deployment

Deploy `frontend` to Vercel and set `NEXT_PUBLIC_API_URL` to the public API URL. Deploy `backend` to Render/Railway/Fly with its environment variables, set `CLIENT_ORIGIN` to the Vercel origin, and use MongoDB Atlas for `MONGODB_URI`.

With more time, I would add refresh-token rotation, test coverage (API + E2E), direct signed Cloudinary uploads, background email jobs, and task sharing/labels.
