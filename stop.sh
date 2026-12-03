#!/bin/bash

# ThreatDefend - Stop All Services
# This script stops Backend API, Frontend, and PostgreSQL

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
echo -e "${BLUE}║   ThreatDefend Demo - Stop Services   ║${NC}"
echo -e "${BLUE}╚════════════════════════════════════════╝${NC}"
echo ""

# Check if we're in the right directory
if [ ! -f "README.md" ]; then
    echo -e "${RED}❌ Error: Please run this script from the project root directory${NC}"
    exit 1
fi

SERVICES_STOPPED=0

# Stop Frontend
echo -e "${YELLOW}[1/3]${NC} Stopping Frontend..."
if [ -f "$FRONTEND_PID_FILE" ]; then
    FRONTEND_PID=$(cat $FRONTEND_PID_FILE)
    if ps -p $FRONTEND_PID > /dev/null 2>&1; then
        kill $FRONTEND_PID 2>/dev/null
        # Wait up to 5 seconds for graceful shutdown
        for i in {1..5}; do
            if ! ps -p $FRONTEND_PID > /dev/null 2>&1; then
                break
            fi
            sleep 1
        done
        # Force kill if still running
        if ps -p $FRONTEND_PID > /dev/null 2>&1; then
            kill -9 $FRONTEND_PID 2>/dev/null
        fi
        echo -e "${GREEN}      ✅ Frontend stopped (PID: $FRONTEND_PID)${NC}"
        SERVICES_STOPPED=$((SERVICES_STOPPED + 1))
    else
        echo -e "${YELLOW}      ⚠️  Frontend not running (stale PID file)${NC}"
    fi
    rm $FRONTEND_PID_FILE
else
    echo -e "${YELLOW}      ⚠️  Frontend PID file not found (not running or already stopped)${NC}"
fi
echo ""

# Stop Backend
echo -e "${YELLOW}[2/3]${NC} Stopping Backend API..."
if [ -f "$BACKEND_PID_FILE" ]; then
    BACKEND_PID=$(cat $BACKEND_PID_FILE)
    if ps -p $BACKEND_PID > /dev/null 2>&1; then
        kill $BACKEND_PID 2>/dev/null
        # Wait up to 5 seconds for graceful shutdown
        for i in {1..5}; do
            if ! ps -p $BACKEND_PID > /dev/null 2>&1; then
                break
            fi
            sleep 1
        done
        # Force kill if still running
        if ps -p $BACKEND_PID > /dev/null 2>&1; then
            kill -9 $BACKEND_PID 2>/dev/null
        fi
        echo -e "${GREEN}      ✅ Backend stopped (PID: $BACKEND_PID)${NC}"
        SERVICES_STOPPED=$((SERVICES_STOPPED + 1))
    else
        echo -e "${YELLOW}      ⚠️  Backend not running (stale PID file)${NC}"
    fi
    rm $BACKEND_PID_FILE
else
    echo -e "${YELLOW}      ⚠️  Backend PID file not found (not running or already stopped)${NC}"
fi
echo ""

# Stop PostgreSQL
echo -e "${YELLOW}[3/3]${NC} Stopping PostgreSQL..."
if docker ps | grep -q threatdefend-db; then
    docker-compose down > /dev/null 2>&1
    echo -e "${GREEN}      ✅ PostgreSQL container stopped${NC}"
    SERVICES_STOPPED=$((SERVICES_STOPPED + 1))
else
    echo -e "${YELLOW}      ⚠️  PostgreSQL container not running${NC}"
fi
echo ""

# Summary
if [ $SERVICES_STOPPED -gt 0 ]; then
    echo -e "${GREEN}╔════════════════════════════════════════╗${NC}"
    echo -e "${GREEN}║    ✅ Services Stopped Successfully    ║${NC}"
    echo -e "${GREEN}╚════════════════════════════════════════╝${NC}"
    echo ""
    echo -e "${GREEN}Stopped $SERVICES_STOPPED service(s)${NC}"
else
    echo -e "${YELLOW}╔════════════════════════════════════════╗${NC}"
    echo -e "${YELLOW}║      ⚠️  No Services Were Running      ║${NC}"
    echo -e "${YELLOW}╚════════════════════════════════════════╝${NC}"
fi

echo ""
echo -e "${BLUE}💡 To start services again:${NC}"
echo "   ./start.sh"
echo ""
