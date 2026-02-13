# 🏥 CareOps - Unified Operations Platform

A complete end-to-end operations platform prototype for service businesses, built for the CareOps Hackathon.

## 🚀 Features

### Core Features
- **Business Onboarding** - 8-step wizard to set up workspaces
- **Contact Management** - Track leads and customers
- **Booking System** - Services, availability, and online bookings
- **Unified Inbox** - Email, SMS, and message management
- **Forms & Intake** - Post-booking form automation
- **Inventory Tracking** - Stock levels and low-stock alerts
- **Staff Management** - Role-based permissions
- **Real-time Dashboard** - Business overview and alerts
- **Event-based Automation** - Automatic triggers and reminders
- **Integrations** - Email (SMTP), SMS (Twilio)

### User Roles
- **Business Owner (Admin)** - Full access to all features
- **Staff User** - Manage contacts, bookings, and forms

## 🏗️ Architecture

```
careops/
├── backend/                 # Node.js + Express API
│   ├── prisma/             # Database schema
│   ├── src/
│   │   ├── lib/           # Utilities (Prisma, config)
│   │   ├── middleware/    # Auth middleware
│   │   ├── routes/        # API routes
│   │   ├── services/      # Business logic
│   │   └── index.ts       # Entry point
│   └── package.json
│
└── frontend/               # Next.js 14 App
    ├── src/
    │   ├── app/           # Pages and layouts
    │   ├── lib/           # API client, stores
    │   └── components/    # Reusable components
    └── package.json
```

## 🗄️ Database Schema

### Core Models
- **User** - Authentication and profile
- **Workspace** - Business workspace
- **Contact** - Customers and leads
- **Conversation** - Communication threads
- **Message** - Individual messages
- **Service** - Offered services
- **Availability** - Service availability
- **Booking** - Appointments
- **BusinessForm** - Custom forms
- **FormSubmission** - Form responses
- **InventoryItem** - Trackable items
- **InventoryUsage** - Usage records
- **Integration** - External connections
- **AutomationRule** - Event triggers
- **AutomationEvent** - Event log

## 📡 API Endpoints

### Authentication
- `POST /api/auth/register` - Create account & workspace
- `POST /api/auth/login` - User login
- `GET /api/auth/me` - Current user
- `PATCH /api/auth/profile` - Update profile

### Workspace
- `GET /api/workspace` - Get workspace
- `PATCH /api/workspace` - Update workspace
- `GET /api/workspace/dashboard` - Dashboard data
- `GET /api/workspace/settings` - Get settings
- `PATCH /api/workspace/settings` - Update settings

### Contacts
- `GET /api/contacts` - List contacts
- `POST /api/contacts` - Create contact
- `PATCH /api/contacts/:id` - Update contact
- `DELETE /api/contacts/:id` - Delete contact

### Bookings
- `GET /api/bookings` - List bookings
- `POST /api/bookings` - Create booking
- `GET /api/bookings/:id` - Get booking
- `PATCH /api/bookings/:id/status` - Update status
- `GET /api/bookings/availability/:serviceId` - Get slots

### Services
- `GET /api/services` - List services
- `POST /api/services` - Create service
- `PATCH /api/services/:id` - Update service
- `DELETE /api/services/:id` - Delete service

### Inbox
- `GET /api/inbox/conversations` - List conversations
- `GET /api/inbox/conversations/:id` - Get conversation
- `POST /api/inbox/conversations/:id/messages` - Send message

### Forms
- `GET /api/forms` - List forms
- `POST /api/forms` - Create form
- `GET /api/forms/:id` - Get form
- `PATCH /api/forms/submissions/:id/status` - Update status

### Inventory
- `GET /api/inventory` - List items
- `POST /api/inventory` - Create item
- `PATCH /api/inventory/:id` - Update item
- `POST /api/inventory/:id/usage` - Record usage
- `POST /api/inventory/:id/restock` - Restock

### Staff
- `GET /api/staff` - List staff
- `POST /api/staff/invite` - Invite member
- `PATCH /api/staff/:id` - Update member
- `DELETE /api/staff/:id` - Remove member

### Integrations
- `GET /api/integrations` - List integrations
- `POST /api/integrations` - Connect integration
- `POST /api/integrations/:id/test` - Test connection
- `DELETE /api/integrations/:id` - Disconnect

## 🛠️ Setup Instructions

### Prerequisites
- Node.js 18+
- PostgreSQL 14+
- npm or yarn

### Backend Setup

```bash
cd backend

# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Update .env with your credentials:
# - DATABASE_URL
# - JWT_SECRET
# - SMTP credentials (optional)
# - Twilio credentials (optional)

# Generate Prisma client
npm run prisma:generate

# Run database migrations
npm run prisma:migrate

# Start development server
npm run dev
```

### Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Copy environment file
cp .env.example .env.local

# Update .env.local:
# - NEXT_PUBLIC_API_URL=http://localhost:3001

# Start development server
npm run dev
```

### Access the Application

- Frontend: http://localhost:3000
- Backend API: http://localhost:3001
- Register a new account to start onboarding

## 🔐 Environment Variables

### Backend (.env)
```env
# Database
DATABASE_URL="postgresql://user:password@localhost:5432/careops"

# JWT
JWT_SECRET="your-secret-key"
JWT_EXPIRES_IN="7d"

# Server
PORT=3001
NODE_ENV=development

# Email (optional)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password

# SMS - Twilio (optional)
TWILIO_ACCOUNT_SID=your-account-sid
TWILIO_AUTH_TOKEN=your-auth-token
TWILIO_PHONE_NUMBER=+1234567890

# Frontend URL
FRONTEND_URL=http://localhost:3000

# Encryption
ENCRYPTION_KEY=32-character-key-here
```

### Frontend (.env.local)
```env
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

## 📱 Pages Overview

### Public Pages
- `/` - Landing page
- `/login` - Login page
- `/register` - Registration page

### Dashboard Pages (Authenticated)
- `/dashboard` - Main dashboard
- `/dashboard/inbox` - Communications
- `/dashboard/bookings` - Booking management
- `/dashboard/contacts` - Contact management
- `/dashboard/services` - Service management
- `/dashboard/forms` - Form management
- `/dashboard/inventory` - Inventory management
- `/dashboard/staff` - Staff management
- `/dashboard/settings` - Workspace settings

### Setup Pages
- `/onboarding` - Business setup wizard

## 🔄 Automation Events

The platform supports event-based automation:

- **Contact Created** → Welcome message
- **Booking Created** → Confirmation
- **Booking Confirmed** → Send forms
- **Form Pending** → Send reminder
- **Form Overdue** → Alert
- **Inventory Low** → Alert
- **Staff Replied** → Pause automation

## 🎨 UI Components

Built with:
- **Tailwind CSS** - Styling
- **React Hook Form** - Forms
- **Zustand** - State management
- **Recharts** - Charts
- **date-fns** - Date formatting

## 📝 License

This is a hackathon project. All rights reserved.

## 🤝 Contributing

This project was built for the CareOps Hackathon. Winners may continue development as part of the founding team.

---

Built with ❤️ for the CareOps Hackathon
