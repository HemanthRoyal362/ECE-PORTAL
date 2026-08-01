# ECE-RKV Backend API

This is the backend service for the ECE-RKV Smart Department Portal. Built with Node.js and Express, it powers authentication, user management, attendance, marks, chat, and notifications for the platform.

---

## 🚀 Features

- **Secure JWT Authentication & Role-based Access**
- **Student, Faculty, and Admin Management**
- **Attendance Tracking and Analytics**
- **Marks and Assessment Management**
- **Real-time Notifications (Web Push, Email)**
- **Chat System with WebSockets (Socket.io)**
- **RESTful API and WebSocket Endpoints**
- **Environment-based Configurations**

---

## 🛠️ Tech Stack

- **Node.js** + **Express** (REST API)
- **PostgreSQL (Supabase)** (Relational Database)
- **Socket.io** (Real-time chat)
- **Nodemailer** (Email notifications)
- **Web Push** (Push notifications)
- **JWT** (Authentication)
- **Firebase** (Web push key storage/management)
- **dotenv** (Environment management)

---

## ⚙️ Environment Variables

Create a `.env` file in the backend directory and define the following variables:

```env
PORT=6000
DB_URL=postgresql://postgres:password@db.your-project-ref.supabase.co:5432/postgres
# Optional aliases supported by the backend:
# DATABASE_URL=postgresql://...
# SUPABASE_DB_URL=postgresql://...
# Disable SSL only for local trusted postgres:
# DB_SSL=false
JWT_SECRET=your_jwt_secret
ALLOWED_ORIGINS=http://localhost:8080
EMAIL_HOST=smtp.example.com
EMAIL_PORT=587
EMAIL_USER=your_email_user
EMAIL_PASS=your_email_password
FIREBASE_PROJECT_ID=your_firebase_project_id
FIREBASE_CLIENT_EMAIL=your_firebase_service_email
FIREBASE_PRIVATE_KEY=your_firebase_private_key
VAPID_PUBLIC=your_vapid_public_key
VAPID_PRIVATE=your_vapid_private_key
VAPID_SUBJECT=mailto:your@email.com
OTP_EXPIRY_MINUTES=10
TZ=Asia/Kolkata
API_BASE_URL=https://your-backend-url
LOCAL_UPLOADS_DIR=/absolute/path/to/uploads # optional override (defaults to ./uploads)
# --- Google Drive authentication (choose one) ---
# Service account flow
GOOGLE_CLIENT_EMAIL=service-account@project.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
# or OAuth client flow for a personal Google account
GOOGLE_OAUTH_CLIENT_ID=your_oauth_client_id.apps.googleusercontent.com
GOOGLE_OAUTH_CLIENT_SECRET=your_oauth_client_secret
GOOGLE_OAUTH_REFRESH_TOKEN=refresh_token_from_oauth_consent
# Optional: override default redirect used when minting the refresh token
# GOOGLE_OAUTH_REDIRECT_URI=https://developers.google.com/oauthplayground
GOOGLE_CLIENT_EMAIL=service-account@project.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
GOOGLE_DRIVE_CHAT_FOLDER_ID=drive_folder_id_for_chat_uploads
GOOGLE_DRIVE_PROFILE_FOLDER_ID=drive_folder_id_for_profile_images
# Optional: override the auto-provisioned folder names when IDs are omitted
# GOOGLE_DRIVE_CHAT_FOLDER_FALLBACK_NAME="Chat Uploads"
# GOOGLE_DRIVE_PROFILE_FOLDER_FALLBACK_NAME="Profile Images"
SERVE_LOCAL_UPLOADS=true
```

> **Notes:**
> - Local uploads are enabled by default. Ensure the `uploads/chat` and `uploads/profile` directories (or your `LOCAL_UPLOADS_DIR`) are writable by the Node.js process. When running in containers, mount a volume to persist these files.
> - Set `SERVE_LOCAL_UPLOADS=false` if you need to disable the built-in static file server (for example, when proxying uploads through a CDN).
> - If you do not rely on Google Drive, you can leave all `GOOGLE_*` variables unset. Existing Drive-backed uploads continue to work via their IDs when the variables are present.
> - When using a service account, share the Drive folders with the service account address and preserve the private key's newline characters (escape them as `\n` in `.env`).
> - When using OAuth with a personal Google account, create an OAuth client in Google Cloud Console, authorize it for Drive API access, and generate a refresh token (e.g., via the OAuth Playground). Share the destination Drive folders with the personal account if they live in another workspace.
> - If the folder IDs are not set, the backend will automatically look up (or create) Drive folders named "Chat Uploads" and "Profile Images" by default. Override the names with the optional `GOOGLE_DRIVE_*_FOLDER_FALLBACK_NAME` variables if needed.

---

## 📦 Installation & Running

1. **Install dependencies**
    ```sh
    npm install
    ```
2. **Run database migrations**  
   *(if applicable, describe your migration step here)*

3. **Start in development mode**
    ```sh
    npm run dev
    ```
   Or in production:
    ```sh
    npm start
    ```

---

## 📚 API Overview

### Authentication

- `POST /api/auth/login` — User login (JWT issued)
- `POST /api/auth/register` — Register user (admin/faculty)
- `POST /api/auth/otp` — OTP verification (if enabled)
- `POST /api/auth/refresh` — Refresh token

### Students

- `GET /api/students` — Fetch class roster (by year, semester, section, etc.)
- `GET /api/students/:id` — Fetch student profile

### Attendance

- `GET /api/attendance/student/:id` — Attendance stats for a student
- `POST /api/attendance/mark` — Mark attendance (faculty/admin)

### Marks

- `GET /api/marks/student/:id/summary` — Marks summary for a student
- `POST /api/marks/record` — Record marks (faculty/admin)

### Chat

- **WebSocket endpoint:** `/api/chat`
- Real-time messaging via Socket.io for authenticated users

### Notifications

- Web push and email notifications for important events

---

## 🛡️ Security

- All endpoints (except authentication) require a valid JWT token.
- CORS and allowed origins are enforced based on configuration.
- Passwords and secrets are never stored in code.

---

## 📝 License

Distributed under the MIT License. See [`../LICENSE`](../LICENSE) for details.

---

## 📫 Contact

For questions or support, contact the maintainer at [AdiCoder33](https://github.com/AdiCoder33).

---
