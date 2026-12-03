# Law Suite - Legal Case & Office Management System

**Law Suite** is a comprehensive web-based **legal case and office management application** designed to improve productivity, transparency, and workflow efficiency in law firms and legal offices.

The system helps manage **cases, clients, employees, tasks, billing, HR operations, and financial activities** in a centralized platform.

It is built using **Node.js**, **Express.js**, **Prisma ORM**, and **PostgreSQL**.

---

## Tech Stack

| Category        | Technology                     |
| --------------- | ------------------------------ |
| Runtime         | Node.js                        |
| Framework       | Express.js (v5)                |
| Database        | PostgreSQL                     |
| ORM             | Prisma Client                  |
| Authentication  | JWT (RS256) with Redis Session |
| Validation      | Joi                            |
| Cache/Session   | Redis (ioredis)                |
| Email           | Nodemailer                     |
| SMS/OTP         | Twilio                         |
| Package Manager | npm                            |

---

## Project Structure

```
law-suite-api-v1/
├── keys/                          # JWT RSA keys (generated locally)
│   ├── private.key                # Private key for signing tokens
│   └── public.key                 # Public key for verifying tokens
├── prisma/
│   ├── schema.prisma              # Database schema
│   └── seeders/                   # Database seeders
│       ├── seed.js                # Main seeder entry
│       ├── permissions.js         # Seed permissions
│       ├── plans.js               # Seed license plans
│       ├── tax.js                 # Seed tax records
│       ├── superAdmin.js          # Seed super admin user
│       └── testTenant.js          # Seed test tenant/org
├── src/
│   ├── config/                    # Configuration files
│   │   ├── redisClientConfig.js   # Redis connection
│   │   └── mail.config.js        # Email transporter
│   ├── controllers/               # Request handlers
│   ├── middleware/                # Express middleware
│   │   ├── auth.js               # JWT authentication
│   │   ├── role.js              # Role-based access
│   │   ├── permission.js         # Permission checking
│   │   └── rateLimit.js          # Rate limiting
│   ├── models/                    # Joi validation schemas
│   ├── repository/                # Database operations
│   ├── routes/                    # Express routes
│   ├── services/                  # Business logic
│   │   ├── redis.service.js      # Redis operations
│   │   └── otpService.js         # OTP sending
│   ├── templates/                # Email templates
│   ├── transformers/              # Response formatting
│   ├── utils/                     # Helpers & constants
│   └── index.js                   # Express app entry
├── server.js                      # HTTP/HTTPS server entry
├── .env.development               # Dev environment vars
├── .env.testing                   # Test environment vars
├── .env.production                # Prod environment vars
└── package.json
```

---

## Prerequisites

- **Node.js** v18+
- **PostgreSQL** v14+
- **Redis** v6+

---

## Installation & Setup

### 1. Clone the Repository

```bash
git clone <repository-url>
cd law-suite-api-v1
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Setup Environment Variables

Copy the environment file and configure:

```bash
cp .env.development .env   # for development
# or
cp .env.testing .env      # for testing
```

Required environment variables:

```env
# Server
PORT=8703
NODE_ENV=development
API_VERSION=V1

# Database
DATABASE_URL="postgresql://user:password@localhost:5432/law-suite-dev"

# Redis
REDIS_HOST="localhost"
REDIS_PORT=6379
REDIS_PASSWORD="your-redis-password"

# JWT (RS256 Keys - see Key Generation below)
# Keys are read from keys/private.key and keys/public.key

# Email (Nodemailer)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
EMAIL_USER="your-email@gmail.com"
EMAIL_PASS="your-app-password"

# Twilio (OTP)
TWILIO_ACCOUNT_SID=your-account-sid
TWILIO_AUTH_TOKEN=your-auth-token
TWILIO_PHONE=+1234567890
TWILIO_WHATSAPP=+14155238886
```

### 4. Generate JWT RSA Keys

The API uses **RS256** (RSA with SHA-256) asymmetric keys for JWT authentication.

```bash
# Create keys directory
mkdir -p keys

# Generate private key (2048-bit)
openssl genrsa -out keys/private.key 2048

# Extract public key from private key
openssl rsa -in keys/private.key -pubout -out keys/public.key
```

**Alternative using ssh-keygen:**

```bash
ssh-keygen -t rsa -b 2048 -m PEM -f keys/private.key
ssh-keygen -e -m PEM -f keys/private.key > keys/public.key
```

This creates:

- `keys/private.key` - Used to **sign** tokens (never share)
- `keys/public.key` - Used to **verify** tokens

### 5. Setup Database

```bash
# Generate Prisma Client
npx prisma generate

# Run migrations
npx prisma migrate dev --name init

# Seed database with initial data
npm run seed
```

### 6. Start Development Server

```bash
npm run dev
```

Server runs on `http://localhost:8703`

---

## Available Commands

| Command                            | Description                                     |
| ---------------------------------- | ----------------------------------------------- |
| `npm run dev`                      | Start development server (port 8703)            |
| `npm run test`                     | Start server in testing environment (port 8703) |
| `npm run prod`                     | Start production server (port 8701, HTTPS)      |
| `npm run seed`                     | Seed database with initial data                 |
| `npx prisma studio`                | Open Prisma Studio (database GUI)               |
| `npx prisma migrate dev`           | Run database migrations                         |
| `npx prisma generate`              | Regenerate Prisma client                        |
| `npx prisma migrate reset --force` | Database force reset( wipe data)                |

---

## API Endpoints

### Tenant Registration

| Method | Endpoint                                | Description                              |
| ------ | --------------------------------------- | ---------------------------------------- |
| POST   | `/api/V1/tenants/initiate-registration` | Initiate tenant registration (sends OTP) |

---

## Seeded Data

After running `npm run seed`, the following data is created:

### Super Admin

- **Email:** <superadmin@system.com>
- **Password:** superAdmin123
- **Role:** Super Admin (all permissions)

### Test Tenant

- **Email:** <tenant@test.com>
- **Password:** admin123
- **Organization:** Test Org
- **Role:** Admin

### License Plans

- **Starter Plan** - $499/month, $4999/year

### Permissions

- user.create, user.read, user.update, user.delete
- org.create, org.read, org.update, org.delete
- license.assign, license.revoke
- payment.read, subscription.manage

### Tax

- **18% GST**

---

## Authentication Flow

1. User registers/logs in -> receives JWT access token (15min) + refresh token (7 days)
2. Access token is stored in Redis with `jti` (JWT ID)
3. Each request validates token against Redis session
4. Protected routes require valid token in `Authorization: Bearer <token>` header

---

## Default Users After Seeding

| User         | Email                   | Password      | Role             |
| ------------ | ----------------------- | ------------- | ---------------- |
| Super Admin  | <superadmin@system.com> | superAdmin123 | Super Admin      |
| Tenant Admin | <tenant@test.com>       | admin123      | Admin (Test Org) |

---

## Error Handling

Prisma error codes:

- `P2002` - Unique constraint violation
- `P2003` - Foreign key constraint failed
- `P2025` - Record not found

---

## Production Deployment

For production, use HTTPS:

1. Place SSL certificates in project root:
   - `key.pem` - Private key
   - `cert.pem` - Certificate

2. Set environment:

```bash
NODE_ENV=production
```

1. Start production server:

```bash
npm run prod
```

---
