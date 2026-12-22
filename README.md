# 🏘️ SmartCommunity ERP — v4
## Multi-Tenant MERN Stack with Real-Time Security, Defaulter Logic & Socket.io

---

## 🚀 Quick Start

```bash
# 1. Backend
cd backend
cp .env.example .env          # set MONGODB_URI and JWT_SECRET
npm install
node seed.js                  # creates admin + sample society
node seedSecurity.js          # creates 3 sample guard accounts
npm run dev                   # starts on port 5000

# 2. Frontend
cd frontend
npm install
npm start                     # starts on port 3000
```

### Login Credentials

| Role     | Email / Gate ID          | Password    | URL                  |
|----------|--------------------------|-------------|----------------------|
| Admin    | admin@smartcommunity.com | Admin@123   | /login               |
| Resident | (created by admin)       | (set by admin) | /login            |
| Guard    | GATE-001                 | 1234        | /guard/login         |

---

## 🏗️ Architecture

```
SmartCommunity ERP
├── backend/
│   ├── models/
│   │   ├── User.model.js          ← financialStatus: { lastPaymentDate, unpaidMonths, isDefaulter }
│   │   ├── Flat.model.js          ← maintenanceBalance, lastPaymentDate, isDefaulter
│   │   ├── Visitor.model.js       ← societyId REQUIRED, In/Out status, requestToken
│   │   ├── Guard.model.js         ← societyId REQUIRED, bcrypt login
│   │   ├── PreApproval.model.js   ← passCode (6-char), validity window, multi-use
│   │   ├── Bill.model.js          ← triggers defaulter refresh on payment
│   │   ├── Society.model.js       ← multi-society root
│   │   └── Complaint/Notice/Poll.model.js
│   ├── middleware/
│   │   ├── checkDefaulter.middleware.js  ← THE 3-MONTH RULE engine
│   │   ├── auth.middleware.js            ← JWT protect + adminOnly
│   │   └── guardAuth.middleware.js       ← separate guard token validation
│   ├── controllers/
│   │   ├── security.controller.js ← 20+ endpoints, Socket.io emissions
│   │   ├── billing.controller.js  ← markBillPaid → refreshes defaulter status
│   │   └── auth.controller.js     ← login → refreshes defaulter on resident login
│   └── server.js                  ← Socket.io + 3 room types
└── frontend/
    ├── hooks/useSocket.js          ← singleton Socket.io connection
    ├── context/
    │   ├── AuthContext.js          ← resident/admin session
    │   └── GuardAuthContext.js     ← guard session (separate localStorage keys)
    ├── pages/
    │   ├── Security/
    │   │   ├── GuardLoginPage.js   ← dark-mode dedicated login
    │   │   └── GuardPortal.js      ← 5-tab tablet interface
    │   ├── Resident/
    │   │   ├── ResidentDashboard.js       ← live visitors box
    │   │   ├── ResidentVisitorPage.js     ← history + passes + live
    │   │   └── VisitorApprovalWidget.js   ← floating bell widget
    │   └── Admin/
    │       ├── AdminDashboard.js          ← live counters via socket
    │       ├── SecurityManagementPage.js  ← guards, log, defaulters, active
    │       └── DefaultersPage.js          ← 3-month rule enforcement
    └── utils/api.js                ← securityAPI with all 20+ endpoints
```

---

## 🔑 The Three Core Concepts

### I. Society Isolation
Every query in the system is society-scoped:
```javascript
// WRONG — never do this in a multi-tenant system
Visitor.find({ status: 'pending' })

// CORRECT — always scoped to the logged-in user's society
Visitor.find({ societyId: req.guard.societyId, status: 'pending' })
```
Guards cannot see another society's visitors even if they forge the token — their societyId is embedded at login and used in every DB query.

### II. The "3-Month Rule" Defaulter Logic
```javascript
// middleware/checkDefaulter.middleware.js
const THRESHOLD_DAYS = 90;
const ninetyDaysAgo  = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
const isDefaulter    = !!(await Bill.findOne({
  residentId,
  status:  { $in: ['pending', 'overdue'] },
  dueDate: { $lt: ninetyDaysAgo }          // any bill older than 90 days unpaid
}));
```
This runs:
- On every resident login
- When a guard looks up a flat (`GET /api/security/flats/lookup`)
- When a visitor arrives at the gate
- Monthly via the admin "Refresh Status" button

### III. Socket.io Event Names (spec-compliant)
```
visitor_request  : Guard → Server → Resident  (new visitor at gate)
resident_response: Resident → Server → Guard  (approve/deny)
visitor_entered  : Guard/Server → Admin       (updates live counter)
```

---

## 📡 API Reference

### Security Module
| Method | Route | Access | Description |
|--------|-------|--------|-------------|
| POST | `/api/security/guard/login` | Public | Guard login with Gate ID |
| GET | `/api/security/flats/lookup?flatNumber=A-101` | Guard | Flat info + LIVE defaulter check |
| GET | `/api/security/guard/dashboard` | Guard | Inside now + today's log |
| GET | `/api/security/guard/search?phone=9876` | Guard | Pre-approval phone search |
| POST | `/api/security/visitors/checkin` | Guard | Log visitor → Socket.io emit |
| PUT | `/api/security/visitors/:id/checkout` | Guard | Mark exit |
| GET | `/api/security/visitors/:token/status` | Public | Fallback polling |
| GET | `/api/security/residents/pending-requests` | Resident | Pending gate requests |
| GET | `/api/security/residents/inside` | Resident | Currently inside flat |
| GET | `/api/security/residents/history` | Resident | Full visitor history |
| GET | `/api/security/residents/stats` | Resident | Monthly counts |
| PUT | `/api/security/visitors/:id/respond` | Resident | Approve/Deny |
| POST | `/api/security/pre-approvals` | Resident | Create digital pass |
| GET | `/api/security/pre-approvals` | Resident | List my passes |
| DELETE | `/api/security/pre-approvals/:id` | Resident | Revoke pass |
| GET | `/api/security/pre-approvals/lookup/:code` | Guard | Validate pass code |
| POST | `/api/security/emergency` | Guard | Emergency broadcast |
| GET | `/api/security/stats` | Admin | Society security stats |
| GET | `/api/security/active` | Admin | All active visitors |
| GET | `/api/security/defaulters` | Admin | Defaulter list |
| POST | `/api/security/defaulters/refresh` | Admin | Trigger refresh |
| GET/POST/PUT/DELETE | `/api/security/guards` | Admin | Guard CRUD |

---

## 🎨 UI Design

- **Guard Portal**: Full dark mode (`#0D1117` background) — easy on eyes at night gate duty
- **Resident Portal**: Clean light mode with NoBroker-inspired colors (`#E63946` primary)
- **Admin Dashboard**: Light mode with live counter widgets connected to Socket.io

