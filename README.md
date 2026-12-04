# Maison Lumière — Advanced E-Commerce Platform

Security-hardened, bright-luxury full-stack e-commerce platform built with Next.js (App Router), React, Express, MongoDB (Mongoose), Redis, and Stripe.

## Workspace Structure

- `frontend/` — Next.js App Router storefront, customer account, and admin dashboard
- `backend/` — Express TypeScript REST API, Mongoose models, Stripe payment/webhook services, Redis caching & rate limiting
- `scripts/` — Secret scanning, database seeding, and backup/restore utilities
- `load-tests/` — Load testing scripts and benchmarks

## Quick Start (Local Development)

1. Copy `.env.example` to `.env` (and `frontend/.env.local` if customizing frontend env vars).
2. Start MongoDB (`rs0` replica set) and Redis via `docker compose up -d` (or set `USE_IN_MEMORY_DB=true` for zero-dependency test mode).
3. Install dependencies: `npm install`
4. Run development servers: `npm run dev`
5. Run checks: `npm run typecheck && npm run lint && npm test && npm run scan:secrets`
