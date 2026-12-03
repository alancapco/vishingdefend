#!/bin/bash

# ThreatDefend Demo Startup Script

set -e

echo "🚀 Starting ThreatDefend Demo..."
echo ""

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if we're in the right directory
if [ ! -f "README.md" ]; then
    echo -e "${RED}❌ Error: Please run this script from the project root directory${NC}"
    exit 1
fi

# Step 1: Start PostgreSQL
echo -e "${YELLOW}📦 Starting PostgreSQL with Docker Compose...${NC}"
docker-compose up -d
echo -e "${GREEN}✅ PostgreSQL started${NC}"
echo ""

# Wait for PostgreSQL to be ready
echo "⏳ Waiting for PostgreSQL to be ready..."
sleep 5

# Step 2: Backend setup
echo -e "${YELLOW}🔧 Setting up backend...${NC}"
cd backend

if [ ! -d "node_modules" ]; then
    echo "📥 Installing backend dependencies..."
    npm install
fi

# Copy .env if it doesn't exist
if [ ! -f ".env" ]; then
    echo "📝 Creating .env file..."
    cp .env.example .env
    echo -e "${YELLOW}⚠️  Please edit backend/.env and add your API keys:${NC}"
    echo "   - OPENAI_API_KEY (optional for LLM features)"
    echo "   - TYPESAFE_API_KEY (optional for AI assistance)"
    echo "   - JWT_SECRET (generate a secure 32+ character string)"
    echo "   - REFRESH_TOKEN_SECRET (generate a different secure string)"
fi

# Check if database is migrated
echo "🗄️  Checking database migrations..."
npx prisma migrate deploy 2>/dev/null || {
    echo "📊 Running database migrations..."
    npx prisma migrate dev --name init
}

# Check if database is seeded
echo "🌱 Checking if database needs seeding..."
CASE_COUNT=$(npx prisma db execute --stdin <<< "SELECT COUNT(*) FROM cases;" 2>/dev/null | grep -o '[0-9]*' | head -1 || echo "0")

if [ "$CASE_COUNT" = "0" ]; then
    echo "🌱 Seeding database with fixtures..."
    npm run db:seed
else
    echo "✅ Database already seeded ($CASE_COUNT cases found)"
fi

cd ..
echo -e "${GREEN}✅ Backend setup complete${NC}"
echo ""

# Step 3: Frontend setup
echo -e "${YELLOW}🎨 Setting up frontend...${NC}"
cd frontend

if [ ! -d "node_modules" ]; then
    echo "📥 Installing frontend dependencies..."
    npm install
fi

# Copy .env if it doesn't exist
if [ ! -f ".env" ]; then
    echo "📝 Creating frontend .env file..."
    cp .env.example .env
fi

cd ..
echo -e "${GREEN}✅ Frontend setup complete${NC}"
echo ""

# Step 4: Start servers
echo -e "${YELLOW}🚀 Starting development servers...${NC}"
echo ""
echo "Backend will start on:  http://localhost:3000"
echo "Frontend will start on: http://localhost:5173"
echo ""
echo "Press Ctrl+C to stop all servers"
echo ""

# Create a cleanup function
cleanup() {
    echo ""
    echo -e "${YELLOW}🛑 Shutting down servers...${NC}"
    kill $BACKEND_PID 2>/dev/null
    kill $FRONTEND_PID 2>/dev/null
    echo -e "${GREEN}✅ Servers stopped${NC}"
    exit 0
}

trap cleanup INT TERM

# Start backend in background
cd backend
npm run dev > ../backend.log 2>&1 &
BACKEND_PID=$!
echo -e "${GREEN}✅ Backend started (PID: $BACKEND_PID)${NC}"
cd ..

# Give backend time to start
sleep 3

# Start frontend in background
cd frontend
npm run dev > ../frontend.log 2>&1 &
FRONTEND_PID=$!
echo -e "${GREEN}✅ Frontend started (PID: $FRONTEND_PID)${NC}"
cd ..

echo ""
echo -e "${GREEN}✨ ThreatDefend Demo is running!${NC}"
echo ""
echo "📊 Dashboard:      http://localhost:5173/dashboard"
echo "📁 Cases:          http://localhost:5173/cases"
echo "✅ Adjudication:   http://localhost:5173/adjudication"
echo "🔧 API Health:     http://localhost:3000/health"
echo ""
echo "🔑 Test Credentials:"
echo "   Username: analyst1 / Password: demo123"
echo "   Username: ops_lead / Password: demo123"
echo ""
echo "📋 Logs:"
echo "   Backend:  tail -f backend.log"
echo "   Frontend: tail -f frontend.log"
echo ""

# Keep script running
wait
