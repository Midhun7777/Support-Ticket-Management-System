# User & Administrator Guide

Welcome to the **Support Ticket Management System** (Mini Helpdesk). This document is a complete walkthrough for evaluators, administrators, and users on how to use every feature of the live system and API.

---

## 1. Quick Access & Live Links

| Resource | URL | Details |
|---|---|---|
| **Live Web App (Frontend)** | [https://support-ticket-web-53kj.onrender.com/](https://support-ticket-web-53kj.onrender.com/) | Interactive React 18 SPA |
| **Live API Base (Backend)** | [https://support-ticket-api-vzke.onrender.com](https://support-ticket-api-vzke.onrender.com) | Express + TypeScript API |
| **Live Health Check** | [https://support-ticket-api-vzke.onrender.com/api/health](https://support-ticket-api-vzke.onrender.com/api/health) | Live DB status & admin count |
| **OpenAPI Spec** | [`docs/openapi.yaml`](./openapi.yaml) | Full OpenAPI 3.0 specification |
| **Postman Collection** | [`docs/postman_collection.json`](./postman_collection.json) | Ready-to-import Postman collection |

### Default Credentials
* **Administrator Account:**
  - **Email:** `admin@example.com`
  - **Password:** `Admin@12345`
* **Regular User Account:**
  - Click the **Sign up** tab on the web app to create your own user account, or use:
  - **Email:** `mridhul@example.com` / **Password:** `Password@123`

---

## 2. Roles & Permissions Matrix

The application strictly enforces Role-Based Access Control (RBAC) at both the middleware and service/database layers:

| Feature / Action | Regular User (`role: user`) | Administrator (`role: admin`) |
|---|:---:|:---:|
| **Register & Login** | Yes | Yes |
| **Create Ticket** | Yes | Yes |
| **View Own Tickets** | Yes | Yes |
| **View All Submitted Tickets** | No (restricted) | Yes |
| **Edit Ticket Content** | Yes (own tickets only, while open/in progress) | Yes (any ticket) |
| **Delete Ticket** | Yes (own tickets only, while open/in progress) | Yes (any ticket) |
| **Change Ticket Status** | No (admin-only) | Yes (`open`, `in_progress`, `resolved`, `closed`) |
| **Change Ticket Priority** | No (on creation only) | Yes (`low`, `medium`, `high`, `urgent`) |
| **Assign Ticket to User** | No (admin-only) | Yes |
| **Add Comments** | Yes (on own tickets) | Yes (on any ticket) |
| **View Admin Dashboard Stats** | No (403 Forbidden) | Yes (`/api/admin/stats`) |
| **View Audit Activity Log** | No (403 Forbidden) | Yes (`/api/admin/activity`) |
| **In-App Notifications** | Yes (updates to own tickets) | Yes (alerts on all new tickets & activity) |

---

## 3. Regular User Walkthrough

### Step 1: Sign Up or Log In
1. Navigate to the live web application: [https://support-ticket-web-53kj.onrender.com/](https://support-ticket-web-53kj.onrender.com/).
2. Click the **Sign up** tab.
3. Enter your **Name**, **Email**, and **Password**.
   > **Password policy:** Minimum 8 characters, containing at least one uppercase letter, one lowercase letter, and one number (e.g. `User@12345`).
4. Click **Create account**. You are automatically authenticated with a secure JSON Web Token (JWT) and redirected to the **My Tickets** view.

### Step 2: Creating a Support Ticket
1. In the **My Tickets** tab, click the **+ New ticket** button in the top right.
2. Fill in the ticket details:
   - **Title**: Brief summary of your issue (e.g., *"Cannot download invoice PDF"*).
   - **Category**: Select from `general`, `billing`, `technical`, `account`, `feature_request`, or `other`.
   - **Priority**: Select urgency level (`low`, `medium`, `high`, `urgent`).
   - **Description**: Detailed explanation of the issue.
3. Click **Submit ticket**.
4. The ticket appears immediately in your ticket list with status `Open`.
5. Under the hood, a `TicketCreated` domain event is fired, writing an audit log entry and dispatching a notification to all administrators.

### Step 3: Tracking Status & Adding Comments
1. Click on any ticket in your list to view the full details.
2. In the **Comments** section below the ticket details, type a message or question and click **Post comment**.
3. A `CommentAdded` event is dispatched.
4. When an administrator updates the status or replies, you will see a badge counter appear on the **Notifications** tab.

### Step 4: Editing or Deleting a Ticket
* While a ticket has the status `open` or `in_progress`, click **Edit** to modify the title, description, or category.
* You can also delete your ticket with the **Delete** button.
* **Protection rule:** Once an administrator marks the ticket as `resolved` or `closed`, editing and deletion are locked to preserve the historical support record.

---

## 4. Administrator Walkthrough

Log in using the pre-seeded admin credentials:
* **Email:** `admin@example.com`
* **Password:** `Admin@12345`

### Step 1: Real-Time Helpdesk Analytics
Upon logging in as an administrator, an **Admin** tab is unlocked in the main navigation. Click on **Admin** to see:
* **Metric Cards**: Total tickets, Open count, In-progress count, Resolved count, Closed count, and Unresolved total.
* **Resolution Times**: Real-time aggregated statistics calculated from the PostgreSQL database.

### Step 2: Managing & Filtering All User Tickets
Administrators have a dedicated control panel to oversee tickets submitted by all users:
* **Search Bar**: Real-time search across ticket titles and descriptions.
* **Status Filter**: Quickly isolate `Open`, `In progress`, `Resolved`, or `Closed` tickets.
* **Priority Filter**: View only `Urgent`, `High`, `Medium`, or `Low` priority tickets.
* **Category Filter**: Filter by `billing`, `technical`, `account`, etc.
* **Sort Controls**: Sort by creation date, update date, priority rank, or title in ascending or descending order.

### Step 3: Changing Status & Resolving Tickets
1. In the admin ticket table or ticket details view, locate the **Status** dropdown.
2. Change the status from `Open` to `In progress` as you begin working on it.
3. Once the issue is addressed, change the status to `Resolved`:
   - A `StatusChanged` event and a `TicketResolved` event are triggered.
   - The ticket's `resolved_at` timestamp is automatically recorded.
   - A notification is instantly generated for the ticket owner.
   - If a ticket is reopened (`Open`), the resolution timestamp is automatically reset.

### Step 4: Updating Priority & Responding
1. Modify the priority directly from the table dropdown to escalate urgent issues.
2. Click any ticket to inspect associated user details, contact email, and existing comment history.
3. Post an official administrator reply in the comment stream.

---

## 5. Event-Driven Workflow & Notification Center

The application features a decoupled, asynchronous `EventBus` (`src/events/EventBus.ts`). Whenever a critical domain action occurs, listeners handle side-effects without blocking or crashing the request:

```
[ User / Admin Action ]
           │
           ▼
    [ TicketService ]
           │
           ▼ (emits Domain Event)
      [ EventBus ]
      ├──► Activity Logger ──► INSERT into activity_logs
      └──► Notifier ─────────► INSERT into notifications
```

### Supported Events
* **`TicketCreated`**: Dispatches notifications to all administrators.
* **`TicketUpdated`**: Logs changed fields; notifies ticket owner.
* **`StatusChanged`**: Notifies ticket owner of status changes.
* **`TicketResolved`**: Dispatches resolution notification to owner.
* **`CommentAdded`**: Notifies the other party (owner or admin).

### Notification Center
1. Click the **Notifications** tab in the top navigation.
2. The badge pill displays live unread notification counts.
3. Click **Read** on any notification to mark it as seen, or click **Mark all read** to clear the queue.

---

## 6. Testing via API & Postman

The complete REST API can be tested directly against the live deployment or locally.

### Option A: Using the Postman Collection
1. Open Postman.
2. Click **Import** and select [`docs/postman_collection.json`](./postman_collection.json).
3. The collection includes pre-configured requests with automated JWT token extraction:
   - **System**: Health check (`GET /api/health`), API info (`GET /`).
   - **Auth**: Register, Login, Current User profile (`GET /api/auth/me`).
   - **Tickets**: Create, List (with search & pagination), Get by ID, Update, Delete.
   - **Comments**: List comments, Add comment.
   - **Admin**: List all tickets, Update status/priority, Statistics (`GET /api/admin/stats`), Activity log (`GET /api/admin/activity`).
   - **Notifications**: List notifications, Unread count, Mark as read, Mark all as read.
4. Set the `baseUrl` variable to `https://support-ticket-api-vzke.onrender.com` (or `http://localhost:4000`).
5. Run the **Auth -> Login** request — the test script automatically saves the `token` variable for all subsequent requests!

### Option B: Quick cURL Examples

#### 1. Check System Health:
```bash
curl https://support-ticket-api-vzke.onrender.com/api/health
```

#### 2. Log in and Retrieve JWT:
```bash
curl -X POST https://support-ticket-api-vzke.onrender.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"Admin@12345"}'
```

#### 3. Create a Ticket (Authenticated):
```bash
curl -X POST https://support-ticket-api-vzke.onrender.com/api/tickets \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <YOUR_TOKEN>" \
  -d '{
    "title": "Need help with database migration",
    "description": "Getting a connection timeout when migrating schema",
    "category": "technical",
    "priority": "high"
  }'
```

#### 4. Fetch Admin Statistics:
```bash
curl https://support-ticket-api-vzke.onrender.com/api/admin/stats \
  -H "Authorization: Bearer <ADMIN_TOKEN>"
```

---

## 7. Running Locally

### Option 1: Docker Compose (Single Command)
```bash
git clone https://github.com/Midhun7777/Support-Ticket-Management-System.git
cd Support-Ticket-Management-System

# Start PostgreSQL, Backend API (:4000), and Frontend (:8080)
JWT_SECRET=supersecretrandomstring123456 docker compose up --build
```
* Frontend: `http://localhost:8080`
* Backend API: `http://localhost:4000`

### Option 2: Native Node.js & PostgreSQL
```bash
# 1. Install dependencies
npm install
cd frontend && npm install && cd ..

# 2. Configure environment
cp .env.example .env
# Edit .env with your DATABASE_URL and JWT_SECRET

# 3. Apply SQL migrations & seed admin
npm run migrate
npm run seed

# 4. Start backend (Terminal 1)
npm run dev

# 5. Start frontend (Terminal 2)
cd frontend
npm run dev
```

### Running Automated Test Suite
The project contains 83 automated unit and integration tests executing against an in-memory PostgreSQL engine (`pg-mem`):
```bash
npm test
```
All 83 tests verify authorization, object-level access controls, event publishing, filtering, and validation schemas.
