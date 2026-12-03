#!/bin/bash

# ThreatDefend - Start All Services
# This script starts PostgreSQL, Backend API, and Frontend in background

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# PID file locations
BACKEND_PID_FILE=".backend.pid"
FRONTEND_PID_FILE=".frontend.pid"

echo -e "${BLUE}╔════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║   ThreatDefend Demo - Start Services  ║${NC}"
echo -e "${BLUE}╚════════════════════════════════════════╝${NC}"
echo ""

# Check if we're in the right directory
if [ ! -f "README.md" ]; then
    echo -e "${RED}❌ Error: Please run this script from the project root directory${NC}"
    exit 1
fi

# Check for parent .env file
if [ ! -f ".env" ]; then
    echo -e "${RED}❌ Error: No .env file found in project root${NC}"
    echo -e "${YELLOW}   Please copy .env.example to .env and configure your API keys${NC}"
    exit 1
fi

# Check if services are already running
if [ -f "$BACKEND_PID_FILE" ]; then
    BACKEND_PID=$(cat $BACKEND_PID_FILE)
    if ps -p $BACKEND_PID > /dev/null 2>&1; then
        echo -e "${YELLOW}⚠️  Backend is already running (PID: $BACKEND_PID)${NC}"
        echo -e "   Run './stop.sh' first to stop existing services"
        exit 1
    else
        # Stale PID file, remove it
        rm $BACKEND_PID_FILE
    fi
fi

if [ -f "$FRONTEND_PID_FILE" ]; then
    FRONTEND_PID=$(cat $FRONTEND_PID_FILE)
    if ps -p $FRONTEND_PID > /dev/null 2>&1; then
        echo -e "${YELLOW}⚠️  Frontend is already running (PID: $FRONTEND_PID)${NC}"
        echo -e "   Run './stop.sh' first to stop existing services"
        exit 1
    else
        rm $FRONTEND_PID_FILE
    fi
fi

# Step 1: Start PostgreSQL
echo -e "${YELLOW}[1/5]${NC} Starting PostgreSQL with Docker Compose..."
docker-compose up -d
echo -e "${GREEN}      ✅ PostgreSQL container started${NC}"
echo ""

# Wait for PostgreSQL to be ready
echo -e "${YELLOW}[2/5]${NC} Waiting for PostgreSQL to be ready..."
for i in {1..30}; do
    if docker exec threatdefend-db pg_isready -U postgres > /dev/null 2>&1; then
        echo -e "${GREEN}      ✅ PostgreSQL is ready${NC}"
        break
    fi
    if [ $i -eq 30 ]; then
        echo -e "${RED}      ❌ PostgreSQL failed to start after 30 seconds${NC}"
        exit 1
    fi
    sleep 1
done
echo ""

# Step 2: Setup and Start Backend
echo -e "${YELLOW}[3/5]${NC} Starting Backend API..."
cd backend

# Load environment variables from parent .env for Prisma CLI
export $(grep -v '^#' ../.env | xargs)

# Install dependencies if needed
if [ ! -d "node_modules" ]; then
    echo "      📥 Installing backend dependencies..."
    npm install > /dev/null 2>&1
fi

# Run migrations if needed
echo "      🗄️  Ensuring database schema is up to date..."
npx prisma migrate deploy > /dev/null 2>&1 || {
    npx prisma migrate dev --name init > /dev/null 2>&1
}

# Check if database needs seeding
CASE_COUNT=$(npx prisma db execute --stdin <<< "SELECT COUNT(*) FROM \"cases\";" 2>/dev/null | grep -o '[0-9]*' | head -1 || echo "0")
if [ "$CASE_COUNT" = "0" ]; then
    echo "      🌱 Seeding database with fixture data..."
    npm run db:seed > /dev/null 2>&1
else
    echo "      ✅ Database already has $CASE_COUNT cases"
fi

# Start backend server
npm run dev > ../backend.log 2>&1 &
BACKEND_PID=$!
echo $BACKEND_PID > ../$BACKEND_PID_FILE

# Wait a moment and verify it's running
sleep 2
if ! ps -p $BACKEND_PID > /dev/null 2>&1; then
    echo -e "${RED}      ❌ Backend failed to start. Check backend.log for errors${NC}"
    cd ..
    exit 1
fi

echo -e "${GREEN}      ✅ Backend API started (PID: $BACKEND_PID)${NC}"
cd ..
echo ""

# Step 3: Setup and Start Frontend
echo -e "${YELLOW}[4/5]${NC} Starting Frontend..."
cd frontend

# Install dependencies if needed
if [ ! -d "node_modules" ]; then
    echo "      📥 Installing frontend dependencies..."
    npm install > /dev/null 2>&1
fi

# Start frontend server
npm run dev > ../frontend.log 2>&1 &
FRONTEND_PID=$!
echo $FRONTEND_PID > ../$FRONTEND_PID_FILE

# Wait a moment and verify it's running
sleep 2
if ! ps -p $FRONTEND_PID > /dev/null 2>&1; then
    echo -e "${RED}      ❌ Frontend failed to start. Check frontend.log for errors${NC}"
    cd ..
    exit 1
fi

echo -e "${GREEN}      ✅ Frontend started (PID: $FRONTEND_PID)${NC}"
cd ..
echo ""

# Step 4: Verify services are responding
echo -e "${YELLOW}[5/5]${NC} Verifying services..."
sleep 3

# Check backend health
if curl -s http://localhost:3000/health > /dev/null 2>&1; then
    echo -e "${GREEN}      ✅ Backend API is responding${NC}"
else
    echo -e "${YELLOW}      ⚠️  Backend not responding yet (may need more time)${NC}"
fi

# Check frontend
if curl -s http://localhost:5173 > /dev/null 2>&1; then
    echo -e "${GREEN}      ✅ Frontend is responding${NC}"
else
    echo -e "${YELLOW}      ⚠️  Frontend not responding yet (may need more time)${NC}"
fi

echo ""
echo -e "${GREEN}╔════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║  🎉 All Services Started Successfully! ║${NC}"
echo -e "${GREEN}╚════════════════════════════════════════╝${NC}"
echo ""
echo -e "${BLUE}📊 Access Points:${NC}"
echo "   • Frontend:        http://localhost:5173"
echo "   • Dashboard:       http://localhost:5173/dashboard"
echo "   • Cases:           http://localhost:5173/cases"
echo "   • Adjudication:    http://localhost:5173/adjudication"
echo "   • Backend API:     http://localhost:3000"
echo "   • Health Check:    http://localhost:3000/health"
echo ""
echo -e "${BLUE}🔑 Test Credentials:${NC}"
echo "   Username: analyst1    Password: demo123"
echo "   Username: ops_lead    Password: demo123"
echo ""
echo -e "${BLUE}📋 Useful Commands:${NC}"
echo "   • View backend logs:   tail -f backend.log"
echo "   • View frontend logs:  tail -f frontend.log"
echo "   • Stop all services:   ./stop.sh"
echo "   • Check status:        ./status.sh"
echo ""
echo -e "${BLUE}💡 Process IDs:${NC}"
echo "   Backend:  $BACKEND_PID"
echo "   Frontend: $FRONTEND_PID"
echo ""
