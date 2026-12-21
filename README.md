# 🚀 Social Scheduler

### AI-Powered Social Media Management & Scheduling Platform

Social Scheduler is a full-stack social media management application that helps users create, manage, and schedule social media posts from one centralized dashboard.

It integrates social media account management through **LinkedIn, X, Facebook Pages and Instagram**, AI-powered content generation through **Google Gemini**, AI image generation through **Pollinations AI**, and media storage through **Cloudinary**.

The goal is to simplify social media management, reduce repetitive work, and make content publishing more efficient.

---

## 🌐 Live Demo

**Frontend:** [Social Scheduler](https://social-sehedulerr.vercel.app/)

**GitHub Repository:** [Social Scheduler](https://github.com/Hiten372/social-seheduler)

---

## ✨ Features

### 📊 1. Dashboard

- View scheduled and published post statistics.
- Monitor connected social media accounts.
- View recent activity.
- Access all major features from one dashboard.

### 🔗 2. Social Media Account Management

- Connect social media accounts using each provider?s OAuth flow.
- Synchronize connected accounts.
- View connected account information.
- Disconnect social media accounts.

**Integrated Platforms:**

- LinkedIn member profiles, X accounts, Facebook Pages and Instagram professional accounts. Instagram uses Zernio. Facebook, X and LinkedIn connect directly.

### 📅 3. Post Scheduler

- Create and schedule social media posts.
- Select one or more connected platforms.
- Choose a custom publishing date and time.
- Upload one image per post.
- View upcoming scheduled posts.
- Prevent duplicate submissions using unique request IDs.

### 🤖 4. AI Content Composer

- Generate social media content using Google Gemini.
- Choose different content tones:
  - Professional
  - Creative
  - Funny
  - Minimalist
  - Excited
- Generate AI images using Pollinations AI.
- Store generated images using Cloudinary.
- Save and view previous generations.
- Schedule AI-generated content directly to connected accounts.

### ⚡ 5. Automated Publishing

- Automatically process scheduled posts using a backend cron job.
- Check for posts that are due for publishing.
- Retrieve connected social media accounts.
- Send publishing requests to each selected platform.
- Record publishing activity.

### 🔐 6. Authentication & Security

- User registration and login.
- JWT-based authentication.
- Password hashing using bcrypt.
- Protected backend routes.
- User-specific data access.
- Social account credentials excluded from account API responses.
- CORS origin restrictions.

### ☁️ 7. Media Management

- Upload one image per post.
- Store media using Cloudinary.
- Support JPG, PNG, WEBP, GIF, MP4, and MOV.
- Maximum upload size of 50 MB per file.

---

## 🛠️ Tech Stack

### Frontend

| Technology       | Purpose                    |
| ---------------- | -------------------------- |
| React 19         | User interface             |
| TypeScript       | Type safety                |
| Vite             | Development and build tool |
| Tailwind CSS 4   | Styling                    |
| React Router DOM | Client-side routing        |
| Axios            | API requests               |
| Lucide React     | Icons                      |
| React Hot Toast  | Notifications              |

### Backend

| Technology   | Purpose                  |
| ------------ | ------------------------ |
| Node.js      | Runtime environment      |
| Express.js 5 | REST API                 |
| TypeScript   | Backend development      |
| MongoDB      | Database                 |
| Mongoose     | Database modeling        |
| JWT          | Authentication           |
| bcrypt       | Password hashing         |
| Multer       | File uploads             |
| Node-Cron    | Scheduled task execution |

### Third-Party Integrations

| Service           | Purpose                                     |
| ----------------- | ------------------------------------------- |
| LinkedIn, X and Meta APIs | Social account authorization and publishing |
| Google Gemini API | AI content generation                       |
| Pollinations AI   | AI image generation                         |
| Cloudinary        | Image storage                     |

---

## 🏗️ Project Architecture

The application follows a frontend-backend architecture.

```text
                 React Frontend
                       |
                       |
                 Axios Requests
                       |
                       ▼
                Express Backend
                       |
          ┌────────────┼────────────┐
          |            |            |
          ▼            ▼            ▼
       MongoDB       Providers      AI Services
          |            |         /       \
          |            |        ▼         ▼
          |            |     Gemini   Pollinations
          |            |        \         /
          |            |         ▼       ▼
          |            |        Cloudinary
          |            |
          ▼            ▼
      User Data    Social Media
      Posts        Platforms
      Accounts
      Activity
      Generations
```

---

## 🔄 How It Works

### 1. User Authentication

- Users register or log in.
- Passwords are hashed using bcrypt.
- The backend generates a JWT token.
- Protected API requests use the JWT for authentication.

### 2. Social Account Connection

- The user selects a social media platform.
- The backend builds the provider authorization URL.
- The user authorizes their social account through the provider.
- The callback saves the member ID and encrypted credentials.
- Account information is stored in MongoDB.

### 3. AI Content Generation

- The user enters a content prompt.
- The backend sends the prompt to Google Gemini.
- Gemini generates post content and an image prompt.
- If image generation is enabled, Pollinations AI generates an image.
- The generated image is uploaded to Cloudinary.
- The generated content is saved in MongoDB.

### 4. Post Scheduling

- The user creates a post or selects AI-generated content.
- The user chooses connected social media platforms.
- The user selects a publishing date and time.
- The backend validates the request.
- The post is stored in MongoDB.

### 5. Automated Publishing

- A Node-Cron task checks scheduled posts every minute.
- Due posts are retrieved from MongoDB.
- The backend identifies the user's connected accounts.
- The scheduler sends requests to each selected provider.
- Check activity for individual platform results before retrying a partially published post.

---

## 📁 Project Structure

```text
social-seheduler/
│
├── client/
│   ├── public/
│   ├── src/
│   │   ├── api/
│   │   │   └── axios.ts
│   │   │
│   │   ├── assets/
│   │   │
│   │   ├── components/
│   │   │   ├── Home/
│   │   │   ├── AccountList.tsx
│   │   │   ├── Layout.tsx
│   │   │   ├── PlatformPickerModal.tsx
│   │   │   └── Sidebar.tsx
│   │   │
│   │   ├── context/
│   │   │   └── AuthContext.tsx
│   │   │
│   │   ├── pages/
│   │   │   ├── Accounts.tsx
│   │   │   ├── AiComposer.tsx
│   │   │   ├── Dashboard.tsx
│   │   │   ├── Home.tsx
│   │   │   ├── Login.tsx
│   │   │   └── Scheduler.tsx
│   │   │
│   │   ├── App.tsx
│   │   ├── index.css
│   │   └── main.tsx
│   │
│   └── package.json
│
├── server/
│   ├── config/
│   │   ├── cloudinary.ts
│   │   ├── db.ts
│   │   ├── multer.ts
│   │
│   ├── controllers/
│   │   ├── accountController.ts
│   │   ├── activityController.ts
│   │   ├── authController.ts
│   │   ├── postController.ts
│   │   └── socialAuthController.ts
│   │
│   ├── middlewares/
│   │   └── authMiddleware.ts
│   │
│   ├── models/
│   │   ├── Accounts.ts
│   │   ├── ActivityLog.ts
│   │   ├── Generation.ts
│   │   ├── Post.ts
│   │   └── User.ts
│   │
│   ├── routes/
│   │   ├── accountRoutes.ts
│   │   ├── activityRoutes.ts
│   │   ├── authRoutes.ts
│   │   ├── postRoutes.ts
│   │   └── socialAuthRoutes.ts
│   │
│   ├── services/
│   │   └── schedulerService.ts
│   │
│   ├── utils/
│   │   └── accountSerializer.ts
│   │
│   ├── server.ts
│   └── package.json
│
├── .gitignore
└── README.md
```

---

## ⚙️ Installation & Setup

Follow these steps to run the project locally.

### Prerequisites

Make sure you have installed:

- Node.js
- npm
- MongoDB database
- Git

You will also need API credentials for the third-party services you want to use.

### 1. Clone the Repository

```bash
git clone https://github.com/Hiten372/social-seheduler.git
```

### 2. Navigate to the Project

```bash
cd social-seheduler
```

### 3. Setup Backend

```bash
cd server
npm install
```

Create a `.env` file inside the `server` directory.

Add the following environment variables:

```env
PORT=3000

MONGODB_URI=your_mongodb_connection_string

JWT_SECRET=your_secure_jwt_secret

LINKEDIN_CLIENT_ID=your_client_id
LINKEDIN_CLIENT_SECRET=your_client_secret
LINKEDIN_REDIRECT_URI=http://localhost:3000/api/oauth/linkedin/callback
FRONTEND_URL=http://localhost:5173
TOKEN_ENCRYPTION_KEY=replace_with_base64_encoded_32_random_bytes

CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret

GEMINI_API_KEY=your_gemini_api_key

POLLINATIONS_AI=your_pollinations_api_key
```

**Note:** `POLLINATIONS_AI` is required when AI image generation is enabled. The Gemini API key is required for AI content generation.

Start the backend development server:

```bash
npm run server
```

Or start the backend normally:

```bash
npm start
```

The backend runs at:

```text
http://localhost:3000
```

### 4. Setup Frontend

Open another terminal:

```bash
cd client
npm install
```

Create a `.env` file inside the `client` directory.

```env
VITE_API_BASE_URL=http://localhost:3000
```

Start the frontend:

```bash
npm run dev
```

The frontend will be available at:

```text
http://localhost:5173
```

### 5. Build for Production

Frontend:

```bash
cd client
npm run build
```

Backend:

```bash
cd server
npm run build
```

---

## 🔑 Environment Variables

### Backend Environment Variables

| Variable                | Description                                  |
| ----------------------- | -------------------------------------------- |
| `PORT`                  | Backend server port                          |
| `MONGODB_URI`           | MongoDB connection string                    |
| `JWT_SECRET`            | Secret key used to sign JWT tokens           |
| TOKEN_ENCRYPTION_KEY | Stable base64-encoded 32-byte key for OAuth tokens |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name                        |
| `CLOUDINARY_API_KEY`    | Cloudinary API key                           |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret                        |
| `GEMINI_API_KEY`        | Google Gemini API key                        |
| `POLLINATIONS_AI`       | Pollinations AI API key for image generation |

### Frontend Environment Variables

| Variable            | Description          |
| ------------------- | -------------------- |
| `VITE_API_BASE_URL` | Backend API base URL |

**Important:** Never upload `.env` files or expose secret API keys in your GitHub repository.

---

## 🔌 Backend API Endpoints

All protected endpoints require a JWT token in the Authorization header:

```http
Authorization: Bearer YOUR_JWT_TOKEN
```

### Authentication

| Method | Endpoint             | Description         | Access |
| ------ | -------------------- | ------------------- | ------ |
| POST   | `/api/auth/register` | Register a new user | Public |
| POST   | `/api/auth/login`    | Login user          | Public |

### Social Account Management

| Method | Endpoint            | Description            | Access    |
| ------ | ------------------- | ---------------------- | --------- |
| GET    | `/api/accounts`     | Get connected accounts | Protected |
| DELETE | `/api/accounts/:id` | Disconnect an account  | Protected |

### Social OAuth

| Method | Endpoint                   | Description                       | Access    |
| ------ | -------------------------- | --------------------------------- | --------- |
| GET    | `/api/oauth/:platform/url` | Generate social authorization URL | Protected |
| GET | /api/oauth/linkedin/callback | Complete provider OAuth | One-time state |

### Posts & Scheduling

| Method | Endpoint     | Description                | Access    |
| ------ | ------------ | -------------------------- | --------- |
| GET    | `/api/posts` | Get user posts             | Protected |
| POST   | `/api/posts` | Create and schedule a post | Protected |

### AI Content Generation

| Method | Endpoint                 | Description              | Access    |
| ------ | ------------------------ | ------------------------ | --------- |
| POST   | `/api/posts/generations` | Generate AI content      | Protected |
| GET    | `/api/posts/generations` | Get previous generations | Protected |

### Activity

| Method | Endpoint        | Description         | Access    |
| ------ | --------------- | ------------------- | --------- |
| GET    | `/api/activity` | Get recent activity | Protected |

---

## 🗄️ Database Models

The application uses MongoDB with Mongoose.

| Model       | Responsibility                                                                 |
| ----------- | ------------------------------------------------------------------------------ |
| User        | Stores user information                                  |
| Account     | Stores connected social account information                                    |
| Post        | Stores post content, platforms, media, scheduling date, status, and request ID |
| Generation  | Stores AI-generated content and media                                          |
| ActivityLog | Stores publishing and activity records                                         |

---

## 🔒 Security & Validation

The backend includes:

- JWT authentication middleware for protected routes.
- Password hashing with bcrypt.
- User-specific database queries.
- Account response serialization to avoid exposing social account credentials.
- CORS origin restrictions.
- Environment variable validation for essential services.
- Backend post content and scheduling date validation.
- Platform validation before creating posts.
- Unique request IDs and a MongoDB unique index to prevent duplicate submissions.
- Multer upload restrictions for file size and accepted MIME types.

---

## 🚀 Future Improvements

Some areas for further development include:

- More detailed post analytics.
- Calendar-based scheduling interface.
- Improved publishing history and reporting.
- Additional social media integrations.
- Enhanced error handling and retry mechanisms.
- Automated testing and performance optimization.
- Improved user experience and accessibility.

---

## 👨‍💻 Author

**Hiten Prasad**

- GitHub: [@Hiten372](https://github.com/Hiten372)
- Portfolio: [Hiten Prasad Portfolio](https://connect-hiten-portfolio.vercel.app/)

---

## ⭐ Support

If you find this project interesting, consider giving the repository a star ⭐

Suggestions, feedback, and contributions are welcome.

**Built with ❤️ using React, TypeScript, Node.js, Express.js, and MongoDB.**

## Configure X, Facebook and Instagram

Set these variables on the backend service. Register the exact X callback URL in the X developer dashboard. For a separate test deployment, substitute its public HTTPS origin in both places. Keep credentials out of the frontend and Git.

```dotenv
FRONTEND_URL=https://social-sehedulerr.vercel.app
X_CLIENT_ID=
X_CLIENT_SECRET=
X_REDIRECT_URI=https://social-seheduler.onrender.com/api/oauth/twitter/callback
META_APP_ID=
META_APP_SECRET=
META_GRAPH_VERSION=v27.0
FACEBOOK_REDIRECT_URI=https://social-seheduler.onrender.com/api/oauth/facebook/callback
ZERNIO_API_KEY=
```

Keep the existing TOKEN_ENCRYPTION_KEY, LinkedIn credentials and Cloudinary settings. Deploy both the client and the server. Open Accounts and connect each platform separately.

- **X** ? Use a confidential web app with OAuth 2.0 authorization code and PKCE. Enable read and write access. The app requests tweet.read, tweet.write, users.read, media and offline.access. Ensure your API plan allows creating posts and uploading media. See [X OAuth](https://docs.x.com/fundamentals/authentication/oauth-2-0/authorization-code) and [media upload](https://docs.x.com/x-api/media/upload-media).
- **Facebook** uses Facebook Login and Graph API. Register FACEBOOK_REDIRECT_URI as a valid OAuth redirect URI in Meta. Grant pages_show_list, pages_read_engagement and pages_manage_posts. Reconnect Facebook Pages previously linked through Zernio before scheduled posts run.
- **Instagram** uses [Zernio](https://docs.zernio.com/) for connection, disconnection and publishing. Use a server key from the original workspace with profile, account and post access. Existing Zernio profile IDs are reused. The return URL is FRONTEND_URL/accounts with a zernio query parameter.
- Instagram uses the [Zernio v2 REST API](https://docs.zernio.com/resources/migrations/migrating-from-v1) at https://api.zernio.com/v2 with the existing key and saved IDs. Deploy the client and server together. The client passes connectionId back for profile verification. Profile creation, publication and disconnection use stable idempotency keys. The scheduler checks the job up to 30 times at two-second intervals. If a job times out, verify its final status in Zernio before retrying to avoid duplicate posts.

### Publishing behavior

Select one connected account per platform. The scheduler uses the connection active at publishing time. X and Facebook accept text with an optional image. Instagram requires an image. Instagram uses a padded 4:5 JPEG from Cloudinary. X images must fit in 5 MB. The composer applies the lowest selected text limit. X uses a simple 280-character check here, so X may count URLs, emoji or other characters differently. Video, carousels and threads are unsupported.

X tokens refresh when needed. Reconnect on permission or token expiry. A partially successful post is marked failed and the activity entry lists each outcome. Retry only failed destinations after checking the provider.

Run the mocked tests from server with `node --import tsx --test linkedin.test.mjs providers.test.mjs`.
