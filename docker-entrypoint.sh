#!/bin/sh
set -e
echo "Applying database migrations..."
npx prisma migrate deploy
echo "Seeding reference data (brokers, assets, templates)..."
npx tsx prisma/seed.ts
echo "Starting Borsa on port ${PORT:-3000}"
exec node server.js
