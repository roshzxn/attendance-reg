# 🎓 SPIHER Smart Attendance & Analytics System

A high-performance, mobile-first Daily Period Attendance Register, AI Face Recognition Scanner, Backlog Entry Wizard & Analytics Application built for Class Representatives (CRs), Faculty, and Students at **St. Peter's Institute of Higher Education and Research (SPIHER)**.

Designed for **Year II / Semester III (Class Room 245)** supporting **B.Tech CSE (`CSE-25`)** and **B.Tech AI&DS (`AIDS-25`)**.

---

## 📋 What To Do (Step-by-Step Guide)

Follow these simple steps depending on your role:

### 1. ⚙️ Initial Setup (For Administrators)
1. **Start the Web App**: Run `npm run dev` and open `http://localhost:5173` in your browser.
2. **Register Student Faces**:
   * Navigate to **Students** (`/students`).
   * For each student, click the **📷 camera icon** to open the Face Enrollment modal.
   * Take 2–3 webcam snapshots (frontal, smiling, slight angle) or upload passport photos.
   * Click **Save Face Enrollment**.
3. **Configure Day Order & Timetable**:
   * Open **Admin** (`/admin`) and confirm the Day 1–6 timetable slot timings and subjects.
4. *(Optional)* **Start Python ML Server for Maximum Accuracy**:
   * Open a new terminal: `cd ml-server && python app.py`.
   * In the app's **Admin Settings**, test the connection to `http://localhost:8000`. (If the Python server is off, the app automatically runs in offline browser mode).

---

### 2. ⚡ Daily Attendance Roll Call (For CRs & Faculty)
1. **Select Class & Date**: Go to **Attendance** (`/attendance`) and select your class (`CSE-25` or `AIDS-25`).
2. **Confirm Day Order**: If not already set, confirm today's Day Order (Day 1 through Day 6).
3. **Choose Period(s)**: Select the current period (e.g. `P1`) or multi-select periods (e.g. `P2–P4` for lab).
4. **Mark via AI Face Scan**:
   * Click the **📷 Face Scan [AI]** tab.
   * Point the camera at students as they enter or scan the classroom.
   * When a face is recognized, the student is highlighted with match confidence (e.g. `92%`), a confirmation chime plays, and they are added to the **Present (`P`)** list.
   * Click **Save Period Attendance** when done.
5. **Mark via Manual Grid or One-by-One** *(Alternative)*:
   * Switch to the **Period Marking** tab.
   * Tap `P` (Present), `A` (Absent), or `OD` (On Duty) on student cards, or use keyboard shortcuts `P` / `A`.
6. **Share WhatsApp Report**:
   * Click the **WhatsApp & Day Report** tab.
   * Click **Copy WhatsApp Report** and paste directly into the official class group.

---

### 3. 🎓 Check Attendance & Eligibility (For Students)
1. Navigate to **Student Portal** (`/student-portal`).
2. Enter your **Roll Number** (e.g. `SPC25CSU001`).
3. View your real-time **Attendance Percentage**, **Exam Eligibility Status** ($\ge 75\%$), subject-wise breakdown, and full period audit log.

---

## 🚀 Key Modules & Architecture

```
attendance-app/
├── public/                 # PWA Web Manifest, Icons, Service Worker (Offline First)
├── src/
│   ├── components/         # Modular React UI Components
│   │   ├── admin/          # Admin settings, ML Server config, system reset & management
│   │   ├── attendance/     # AI Face Scanner, period marking grid, one-by-one card, WhatsApp report
│   │   ├── auth/           # Role-based change password & auth modals
│   │   ├── backlog/        # Rapid handwritten register backlog wizard
│   │   ├── common/         # Buttons, badges, cards, class selector, skeletons
│   │   ├── daycycle/       # Rotating Day 1–6 cycle indicators & holiday managers
│   │   ├── layout/         # AppLayout, Navbar, PageTransition, StaggeredMenu
│   │   ├── students/       # Face enrollment modal, register matrix, profiles, bulk import
│   │   └── timetable/      # Visual Day 1–6 timetable editor & modal
│   ├── context/            # Global AppContext, AuthContext, ToastContext
│   ├── data/               # Master student rosters, timetable slots, subjects, class info
│   ├── hooks/              # Custom React hooks (Attendance, DayCycle, Timetable, Reports)
│   ├── lib/                # Supabase client, PWA registration, XLSX parser, export utils
│   ├── pages/              # Lazy-loaded route views (Attendance, Students, Backlog, Portal, Admin)
│   ├── routes/             # Protected router with Role-Based Access Control (RBAC)
│   ├── services/           # Face recognition, Supabase CRUD operations & offline sync queues
│   └── types/              # Core domain TypeScript interfaces & type definitions
├── supabase/               # SQL database schema migrations & RLS policies
└── vite.config.ts          # Rollup manual chunk code-splitting configuration
```

---

## 🌟 Portals & Features

### 1. 📷 AI Face Recognition Attendance (`/attendance?tab=face`)
* **Real-Time Camera Viewfinder**: Mobile front/back camera and webcam feed with animated framing reticle and scanline effects.
* **Instant Match Feedback**: Identifies students with confidence scoring (e.g. `94% match`), visual identification badges, and audio chime confirmations.
* **Batch Period Roll Call**: Automatically aggregates recognized students into the active roster and marks them as **Present (`P`)** across single or multiple selected periods (e.g., P1–P4 or Lab sessions).
* **Hybrid Dual Engine**:
  * **Online Server Mode**: Calls the high-precision Python InsightFace ML Server (`POST /ml/predict`).
  * **Offline Client Mode**: 100% offline browser fallback using canvas spatial luminance and gradient feature descriptors with cosine similarity matching.

### 2. 👤 Student Face Enrollment & Management (`/students` & `/admin`)
* **Interactive Enrollment Modal**: Capture up to 5 multi-angle webcam snapshots (Frontal, Smile, Slight Left, Slight Right) or upload photo files.
* **Instant Feature Extraction**: Automatically extracts normalized 128-dimensional descriptors and computes face quality ratings.
* **Roster Status Badges**: Visual indicators across student tables and profile headers (`Face Enrolled` vs `No Face Data`).

### 3. 🎓 Student Portal (`/student-portal`)
* **Personal Attendance Gauge**: Dynamic circular SVG progress ring and exam eligibility status ($\ge 75\%$).
* **Working Hours Summary**: Real-time breakdown of Attended Hours, OD Hours, and Missed Hours.
* **Subject-Wise Analysis**: Breakdown of attendance across each subject and lab session.
* **Full Audit Log**: Filterable chronological log of every period attended with Day Order and timing.

### 4. ⚡ Class Representative (CR) / Faculty Portal (`/attendance`)
* **Period Attendance Marking**: 10-second period roll call with large touch targets and keyboard shortcuts (`P`, `A`, `OD`).
* **One-by-One Swiping Mode**: Fast focus mode with mobile haptic feedback and auto-advance.
* **WhatsApp Shareable Reports**: Instant formatting for Single Period or Full-Day attendance summaries with absentees lists.
* **Rapid Backlog Entry Wizard (`/backlog-entry`)**: One-click bulk entry tool for handwritten historical registers with tokenized inputs (e.g. `4`, `18(p1-p4)`).
* **Multi-Month Period Register Matrix (`/students`)**: Responsive sticky frozen columns for seamless desktop & mobile horizontal scrolling across 1 to 5 months.
* **Faculty Subject Reports (`/faculty-report`)**: Subject-level attendance breakdown, defaulter tracking, and university-compliant Excel & CSV exports.

### 5. 🛠️ Administrator Control Center (`/admin`)
* **AI & ML Server Configuration**: Configure Python InsightFace ML Server URL (default: `http://localhost:8000`), run connection diagnostics, and view enrolled face stats.
* **Classes & Roster Management**: Add new students, edit roll numbers, toggle active status, and bulk import from XLSX/CSV.
* **Timetable Editor**: Interactive Day 1–6 slot editor with customizable subject assignments and timings.
* **Day Cycle & Holiday Registry**: Manage rotating Day Orders, register academic holidays, and adjust cycle points.

---

## 🔄 Rotating Day Order 1–6 Cycle Engine

SPIHER operates on a continuous rotating Day Order cycle (**Day 1 → Day 2 → Day 3 → Day 4 → Day 5 → Day 6 → Day 1...**):
* Dates do **not** bind to fixed calendar days (Monday $\neq$ Day 1).
* **Smart Holiday Skip Logic**: Marking a holiday (e.g. festival or Sunday) **preserves** the cycle number for the next working date without consuming a cycle slot.

$$\text{Attendance Percentage} = \frac{\text{Present Hours } (P) + \text{OD Hours } (OD)}{\text{Total Working Hours } (W)} \times 100$$

---

## 🗄️ Database Architecture (PostgreSQL / Supabase)

```mermaid
erDiagram
    CLASSES ||--o{ STUDENTS : "enrolls"
    CLASSES ||--o{ TIMETABLE : "schedules"
    CLASSES ||--o{ DAY_CYCLE_LOG : "assigns"
    STUDENTS ||--o{ ATTENDANCE : "records"
    STUDENTS ||--o| STUDENT_FACES : "registers"

    CLASSES {
        text class_id PK
        text name
        text degree
        text semester
    }

    STUDENTS {
        text student_id PK
        text class_id FK
        text name
        text email
        boolean active
    }

    STUDENT_FACES {
        text student_id PK, FK
        text class_id FK
        text student_name
        jsonb face_images
        jsonb descriptors
        int quality_score
        timestamptz enrolled_at
    }

    TIMETABLE {
        uuid timetable_id PK
        text class_id FK
        int day_number
        int period_number
        text subject
        time start_time
        time end_time
    }

    DAY_CYCLE_LOG {
        date date PK
        text class_id PK, FK
        int day_number
        boolean is_holiday
        text holiday_reason
        text notes
    }

    ATTENDANCE {
        uuid attendance_id PK
        text student_id FK
        date date
        int period_number
        text status
        timestamptz marked_at
    }
```

---

## 🔮 What Features to Add Next (Upcoming Roadmap & Ideas)

Here is a curated roadmap of high-impact features recommended for future development:

### 1. 📸 Multi-Face Classroom Group Photo Attendance
* **Wide-Angle Panoramic Shot**: Capture a single photo of the entire classroom and detect/match 50+ student faces simultaneously.
* **Visual Bounding Boxes**: Overlay green (Present), red (Unrecognized), and amber (Low Confidence) bounding boxes directly on the classroom photo with one-click corrections.

### 2. 🛡️ Anti-Spoofing & Liveness Detection
* **Blink & Smile Verification**: Challenge-response prompts (e.g. "Blink twice", "Turn head left") during scanning to prevent proxy attendance using printed photos or phone screens.
* **3D Depth / Texture Analysis**: Reject static 2D images and screen replays.

### 3. 🚨 Automated WhatsApp & SMS Defaulter Alerts
* **Direct WhatsApp Cloud API Integration**: Automatically notify students and parents when cumulative attendance drops below the 75% exam cutoff threshold.
* **Daily Absentee Push Notifications**: Send automated daily period absentee digests to Class Advisors and Department HODs at 4:30 PM.

### 4. 📈 AI Predictive Attendance & Exam Recovery Calculator
* **"How Many Classes Must I Attend?" Simulator**: AI tool on the Student Portal that calculates the exact number of upcoming classes a student must attend consecutively to reach 75%, 80%, or 85% before semester exams.
* **Bunk Budget Planner**: Visual indicator showing how many hours a student can safely miss without dipping below exam eligibility.

### 5. 📍 Geo-Fencing & Proximity Verification
* **Classroom GPS / WiFi-Beacon Lock**: Enforce that face attendance can only be scanned when the device is physically located within the coordinates of **Class Room 245** or connected to the department WiFi network.

### 6. 🏛️ University ERP & CAMU / COE Portal Direct Sync
* **Automated Webhook Sync**: 1-click sync pushing daily verified period registers directly into SPIHER CAMU / COE university attendance databases without manual entry.
* **Govt & NAAC Audit Report Exporter**: Generate pre-formatted, sign-ready PDF logs with official university header, timestamps, and faculty signatures.

---

## 🛠️ Developer Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start local Vite development server at `http://localhost:5173` |
| `npm run build` | Type-check with TypeScript and build optimized production chunks |
| `npm run typecheck` | Run standalone TypeScript type-checker across the entire codebase |
| `npm run preview` | Preview production build locally |

---

## 🤖 Python Face Recognition ML Server (Optional)

The application includes native integration with a high-accuracy Python ML service located in `ml-server/`:

```bash
# 1. Navigate to ML server directory
cd ml-server

# 2. Install dependencies
pip install -r requirements.txt

# 3. Start ML recognition service
python app.py
```
* The ML server runs at `http://localhost:8000` exposing `/ml/health` and `/ml/predict`.
* In the Admin Portal (`/admin` → **AI Face Recognition & ML Engine Configuration**), enter `http://localhost:8000` and click **Test Connection**.

---

## 🛡️ Security & Offline Capabilities

* **Offline-First PWA**: 100% functional without internet in classrooms via Service Worker cache and local IndexedDB/localStorage sync queue.
* **Standalone Face Matcher**: Face recognition functions completely offline in browser without external servers.
* **Atomic Batch Sync**: Synchronizes queued offline attendance records in bulk once an internet connection is re-established.
* **Row-Level Security (RLS)**: Enforced across all Supabase database tables.
* **Class Isolation**: Runtime validation strictly blocks cross-class student marking.

---

## 📄 License
MIT License. Developed for SPIHER Department of Computer Science & Engineering.

