## RIBA - Advanced Telegram-like Web App (Zero-Budget Ready)

Quick start:

```bash
# 1) Install deps
npm install

# 2) Prepare server env and DB
cp apps/server/.env.example apps/server/.env
npx prisma migrate dev --schema=apps/server/prisma/schema.prisma --name init --skip-seed

# 3) Run both server and web
npm run dev
```

Server runs at `http://localhost:4000`, web at `http://localhost:5173`.
