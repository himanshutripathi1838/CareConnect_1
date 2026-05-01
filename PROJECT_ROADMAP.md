# Prescripto Project Roadmap and System Design

## 1. Project Summary

Prescripto is a full-stack doctor appointment booking platform with three major apps:

- `frontend`: patient-facing website
- `admin`: admin panel plus doctor panel
- `backend`: Express + MongoDB API

The platform currently supports:

- user registration and login
- doctor listing and speciality-based browsing
- appointment slot selection and booking
- appointment cancellation
- doctor/admin dashboards
- Stripe and Razorpay payment initiation
- Jitsi-based video call joining for booked appointments

## 2. Existing Module Breakdown

### Patient App (`frontend`)

- browse doctors
- view doctor profile and fees
- generate next 7 days appointment slots
- book appointments
- view appointment history
- pay through Stripe or Razorpay
- cancel appointment
- join video call
- update profile

### Admin App (`admin`)

- admin login
- add doctor with image upload
- view all doctors
- toggle doctor availability
- view all appointments
- cancel appointment
- dashboard metrics

### Doctor App (`admin` doctor routes/pages)

- doctor login
- view appointments
- mark appointment completed
- cancel appointment
- view dashboard
- update profile
- join video call

### Backend (`backend`)

- JWT-based authentication for user, doctor, admin
- MongoDB persistence using Mongoose
- Cloudinary image upload
- payment gateway integration
- appointment lifecycle APIs
- dashboard aggregation APIs

## 3. Current Architecture

```mermaid
flowchart LR
    U[Patient Frontend]
    A[Admin Panel]
    D[Doctor Panel]
    B[Backend API]
    M[(MongoDB)]
    C[Cloudinary]
    S[Stripe]
    R[Razorpay]
    J[Jitsi Meet]

    U --> B
    A --> B
    D --> B
    B --> M
    B --> C
    B --> S
    B --> R
    U --> J
    D --> J
```

## 4. ER Diagram

The current data model is document-oriented. Appointments store snapshots of doctor and user data to make listing faster and keep historical values stable.

```mermaid
erDiagram
    USER ||--o{ APPOINTMENT : books
    DOCTOR ||--o{ APPOINTMENT : receives

    USER {
        string _id
        string name
        string email
        string password
        string image
        string phone
        string gender
        string dob
        object address
    }

    DOCTOR {
        string _id
        string name
        string email
        string password
        string image
        string speciality
        string degree
        string experience
        string about
        boolean available
        number fees
        object slots_booked
        object address
        number date
    }

    APPOINTMENT {
        string _id
        string userId
        string docId
        string slotDate
        string slotTime
        object userData
        object docData
        number amount
        number date
        boolean cancelled
        boolean payment
        boolean isCompleted
    }
```

## 5. Main Functional Flows

### 5.1 Patient Booking Flow

```mermaid
flowchart TD
    A[Open Doctors List] --> B[Select Doctor]
    B --> C[Fetch doctor details from AppContext]
    C --> D[Generate 7-day slots in frontend]
    D --> E[Choose date and time]
    E --> F{Logged in?}
    F -- No --> G[Redirect to Login]
    F -- Yes --> H[POST book-appointment]
    H --> I[Backend checks doctor availability]
    I --> J[Backend checks slot in slots_booked]
    J --> K[Create appointment document]
    K --> L[Update doctor slots_booked]
    L --> M[Show success and redirect to My Appointments]
```

### 5.2 Payment Flow

```mermaid
flowchart TD
    A[My Appointments] --> B[Choose Pay Online]
    B --> C{Gateway}
    C -- Stripe --> D[Create Stripe session]
    C -- Razorpay --> E[Create Razorpay order]
    D --> F[Redirect to Stripe checkout]
    E --> G[Open Razorpay popup]
    F --> H[Verify success on /verify page]
    G --> I[Verify Razorpay order status]
    H --> J[Mark appointment payment=true]
    I --> J
    J --> K[Appointment shown as Paid]
```

### 5.3 Video Consultation Flow

```mermaid
flowchart TD
    A[User or Doctor opens video-call page] --> B[Request video-call access API]
    B --> C[Backend validates role ownership]
    C --> D{Appointment valid and not cancelled?}
    D -- No --> E[Return error]
    D -- Yes --> F[Generate room name using appointment id]
    F --> G[Return Jitsi room URL]
    G --> H[Join common video room]
```

### 5.4 Admin Doctor Onboarding Flow

```mermaid
flowchart TD
    A[Admin Login] --> B[Open Add Doctor]
    B --> C[Fill doctor form and upload image]
    C --> D[POST add-doctor]
    D --> E[Validate email and password]
    E --> F[Upload image to Cloudinary]
    F --> G[Hash password]
    G --> H[Save doctor in MongoDB]
    H --> I[Doctor available for listing and booking]
```

## 6. Present Design Decisions

### Strengths

- simple 3-app separation keeps roles clear
- backend routes are grouped by role
- JWT auth is easy to integrate with SPA apps
- appointment documents preserve user and doctor snapshots
- doctor slot locking is handled before appointment creation
- payment gateways are already abstracted into separate endpoints
- video consultation works without building a custom RTC stack

### Tradeoffs

- appointments use embedded `userData` and `docData`, so updates to profile do not fully sync into old records
- `slots_booked` is kept as a generic object inside doctor documents, which is simple but becomes harder to query and scale
- booking slot generation lives in frontend, so business rules are partly client-controlled
- admin and doctor panel share one frontend app, which is fast to build but mixes concerns

## 7. Recommended System Design

### Core Layers

1. Presentation Layer
   - React patient app
   - React admin/doctor dashboard

2. Application Layer
   - role-based Express controllers
   - authentication middleware
   - booking, payment, dashboard services

3. Data Layer
   - MongoDB collections for users, doctors, appointments
   - Cloudinary for doctor/user media

4. Integration Layer
   - Stripe
   - Razorpay
   - Jitsi

### Recommended Future Logical Design

```mermaid
flowchart TD
    UI[Web Apps]
    API[REST API Gateway]
    AUTH[Auth Layer]
    BOOK[Booking Service]
    PAY[Payment Service]
    CALL[Consultation Service]
    DASH[Reporting Service]
    DB[(MongoDB)]
    EXT[External Providers]

    UI --> API
    API --> AUTH
    API --> BOOK
    API --> PAY
    API --> CALL
    API --> DASH
    AUTH --> DB
    BOOK --> DB
    PAY --> DB
    CALL --> DB
    DASH --> DB
    PAY --> EXT
    CALL --> EXT
```

## 8. Product Roadmap

### Phase 1: Stabilize Current MVP

- fix API contract mismatches between routes and controllers
- standardize header names for tokens
- add validation for appointment status transitions
- block video calls for unpaid appointments if business requires it
- improve error handling and HTTP status codes
- add `.env.example` and setup documentation

### Phase 2: Improve Data and Booking Reliability

- move slot generation logic to backend
- create dedicated availability or schedule collection
- prevent race conditions using atomic booking rules
- add appointment status enum instead of multiple booleans
- add doctor working hours and leave management

### Phase 3: Better User Experience

- search, filter, and sort doctors
- appointment reminders via email/SMS/WhatsApp
- reschedule appointment flow
- medical notes and prescription upload
- patient reviews and doctor ratings
- live dashboard charts

### Phase 4: Scale and Security

- role-based access control service
- refresh tokens and secure cookie strategy
- audit logs for admin and doctor actions
- rate limiting and request validation
- webhook-based payment verification
- monitoring and centralized logging

### Phase 5: Advanced Healthcare Features

- electronic prescription management
- patient history timeline
- recurring consultation packages
- multi-clinic and multi-location doctor support
- notification center
- analytics by speciality, doctor, city, and revenue

## 9. Key Risks in Current Implementation

- some route/controller parameter expectations appear inconsistent for appointment cancel and complete APIs
- header names differ in casing and naming across frontend and middleware
- payment verification is simplified and should be hardened with webhook validation
- no dedicated schedule model means long-term slot management may get messy
- old appointment records may show stale doctor profile or address data by design

## 10. Suggested Next Engineering Tasks

1. normalize all APIs and request payload contracts
2. introduce a proper appointment status model
3. move scheduling rules to backend
4. add validation middleware for every input
5. add tests for booking, cancellation, payment, and video-call authorization
6. split admin and doctor business logic into service layer

## 11. Short Conclusion

This project is already a usable healthcare appointment MVP. The strongest next move is not adding more screens first, but hardening booking, payment, and authorization flows so the platform becomes reliable enough for real usage.
