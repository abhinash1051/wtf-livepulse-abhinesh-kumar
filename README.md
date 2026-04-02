# WTF LIVEPULSE — Real-Time Multi-Gym Intelligence Engine

WTF LivePulse is a production-grade real-time monitoring and analytics platform for WTF Gyms. It provides operations managers with a live view of occupancy, revenue, and anomalies across all gym locations.

## 🚀 Quick Start

The entire stack can be started with a single command:

```bash
docker compose up --build
```

### Initial Data Seeding
After the containers are running, you can seed the database with 90 days of historical data, 10 gyms, and 5000 members:

```bash
docker compose exec backend npm run seed
```

## 🏗️ Architecture

- **Frontend**: React 18 + Vite + Tailwind CSS + Lucide React + Recharts
- **Backend**: Node.js 20 + Express + WebSockets (`ws`)
- **Database**: PostgreSQL 15 (with Materialized Views and Indexes)
- **Infrastructure**: Docker Compose

## 🛠️ Core Modules

### 1. Live Operations Dashboard
- Real-time occupancy tracking via WebSockets.
- Live revenue ticker for today's collections.
- Scrolling activity feed of check-ins and check-outs across all gyms.
- Aggregated totals for the entire chain.

### 2. Analytics Engine
- **Peak Hours Heatmap**: 7-day visualization of member traffic using PostgreSQL Materialized Views.
- **Revenue Breakdown**: 30-day analysis by membership plan type (Monthly, Quarterly, Annual).
- **Churn Risk Panel**: Proactive detection of members who haven't visited in 45+ days.
- **Cross-Gym Comparison**: Ranking of all gyms by revenue performance.

### 3. Anomaly Detection Engine
A background service running every 30 seconds that detects:
- **Zero Check-ins**: Alerts if an active gym has no activity during operating hours (6am–10pm).
- **Capacity Breach**: Critical alerts when occupancy exceeds 90% of capacity.
- **Revenue Drop**: Warning when today's revenue is 30% below the same day last week.

### 4. Data Simulation Engine
Generates realistic gym traffic and events:
- New check-in/out events every 2 seconds.
- Weighted patterns for peak morning and evening hours.
- Direct database writes ensuring data consistency across REST and WebSockets.

## 📁 Repository Structure

```
wtf-livepulse/
├── backend/
│   ├── src/
│   │   ├── routes/         # Express route handlers
│   │   ├── services/       # Business logic (Simulator, Anomaly, Stats)
│   │   ├── db/             # Database migrations, seeds, and pool
│   │   ├── jobs/           # Background job management
│   │   └── websocket/      # WebSocket server logic
│   └── app.js              # Entry point
├── frontend/
│   ├── src/
│   │   ├── components/     # UI Components
│   │   ├── pages/          # Page layouts (Dashboard, Analytics)
│   │   └── hooks/          # Custom hooks (useWebSocket)
└── docker-compose.yml      # Container orchestration
```

## 🧪 AI-Native Execution
This project was built using AI-native tools to compress 3 days of development into 3 hours, focusing on system architecture, parallel execution, and production-grade quality.
