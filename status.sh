#!/bin/bash

# ThreatDefend - Service Status Check
# This script checks the status of all services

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
echo -e "${BLUE}║   ThreatDefend Demo - Service Status  ║${NC}"
echo -e "${BLUE}╚════════════════════════════════════════╝${NC}"
echo ""

RUNNING_COUNT=0

# Check PostgreSQL
echo -e "${YELLOW}PostgreSQL Database:${NC}"
if docker ps | grep -q threatdefend-db; then
    CONTAINER_STATUS=$(docker ps --filter "name=threatdefend-db" --format "{{.Status}}")
    echo -e "  ${GREEN}✅ Running${NC} - $CONTAINER_STATUS"
    RUNNING_COUNT=$((RUNNING_COUNT + 1))
    
    # Check if it's healthy
    if docker exec threatdefend-db pg_isready -U postgres > /dev/null 2>&1; then
        echo -e "  ${GREEN}✅ Healthy${NC} - Accepting connections"
    else
        echo -e "  ${RED}❌ Unhealthy${NC} - Not accepting connections"
    fi
else
    echo -e "  ${RED}❌ Not running${NC}"
fi
echo ""

# Check Backend
echo -e "${YELLOW}Backend API:${NC}"
if [ -f "$BACKEND_PID_FILE" ]; then
    BACKEND_PID=$(cat $BACKEND_PID_FILE)
    if ps -p $BACKEND_PID > /dev/null 2>&1; then
        echo -e "  ${GREEN}✅ Running${NC} (PID: $BACKEND_PID)"
        RUNNING_COUNT=$((RUNNING_COUNT + 1))
        
        # Check if it's responding
        if curl -s http://localhost:3000/health > /dev/null 2>&1; then
            HEALTH_STATUS=$(curl -s http://localhost:3000/health | grep -o '"status":"[^"]*"' | cut -d'"' -f4)
            echo -e "  ${GREEN}✅ Responding${NC} - http://localhost:3000 (status: $HEALTH_STATUS)"
        else
            echo -e "  ${YELLOW}⚠️  Not responding${NC} - Process running but not accepting requests"
        fi
    else
        echo -e "  ${RED}❌ Not running${NC} (stale PID file)"
        rm $BACKEND_PID_FILE
    fi
else
    echo -e "  ${RED}❌ Not running${NC}"
fi
echo ""

# Check Frontend
echo -e "${YELLOW}Frontend:${NC}"
if [ -f "$FRONTEND_PID_FILE" ]; then
    FRONTEND_PID=$(cat $FRONTEND_PID_FILE)
    if ps -p $FRONTEND_PID > /dev/null 2>&1; then
        echo -e "  ${GREEN}✅ Running${NC} (PID: $FRONTEND_PID)"
        RUNNING_COUNT=$((RUNNING_COUNT + 1))
        
        # Check if it's responding
        if curl -s http://localhost:5173 > /dev/null 2>&1; then
            echo -e "  ${GREEN}✅ Responding${NC} - http://localhost:5173"
        else
            echo -e "  ${YELLOW}⚠️  Not responding${NC} - Process running but not accepting requests"
        fi
    else
        echo -e "  ${RED}❌ Not running${NC} (stale PID file)"
        rm $FRONTEND_PID_FILE
    fi
else
    echo -e "  ${RED}❌ Not running${NC}"
fi
echo ""

# Summary
echo -e "${BLUE}═════════════════════════════════════════${NC}"
if [ $RUNNING_COUNT -eq 3 ]; then
    echo -e "${GREEN}✅ All services are running ($RUNNING_COUNT/3)${NC}"
elif [ $RUNNING_COUNT -gt 0 ]; then
    echo -e "${YELLOW}⚠️  Some services are running ($RUNNING_COUNT/3)${NC}"
else
    echo -e "${RED}❌ No services are running (0/3)${NC}"
fi
echo ""

# Provide helpful commands
if [ $RUNNING_COUNT -eq 0 ]; then
    echo -e "${BLUE}💡 To start services:${NC}"
    echo "   ./start.sh"
elif [ $RUNNING_COUNT -eq 3 ]; then
    echo -e "${BLUE}💡 Quick Links:${NC}"
    echo "   • Dashboard:    http://localhost:5173/dashboard"
    echo "   • API Health:   http://localhost:3000/health"
    echo ""
    echo -e "${BLUE}💡 To stop services:${NC}"
    echo "   ./stop.sh"
else
    echo -e "${BLUE}💡 Some services are not running:${NC}"
    echo "   • To stop all:   ./stop.sh"
    echo "   • To restart:    ./stop.sh && ./start.sh"
fi

echo ""

# Check for log files
if [ -f "backend.log" ] || [ -f "frontend.log" ]; then
    echo -e "${BLUE}📋 Log Files:${NC}"
    if [ -f "backend.log" ]; then
        BACKEND_LOG_SIZE=$(du -h backend.log | cut -f1)
        echo "   • backend.log  ($BACKEND_LOG_SIZE) - tail -f backend.log"
    fi
    if [ -f "frontend.log" ]; then
        FRONTEND_LOG_SIZE=$(du -h frontend.log | cut -f1)
        echo "   • frontend.log ($FRONTEND_LOG_SIZE) - tail -f frontend.log"
    fi
    echo ""
fi
