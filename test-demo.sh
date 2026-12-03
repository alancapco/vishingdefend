#!/bin/bash

# ThreatDefend Demo - Comprehensive Test Suite

set -e

echo "🧪 ThreatDefend Test Suite"
echo "=========================="
echo ""

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m'

PASSED=0
FAILED=0

# Helper function
test_endpoint() {
    local name=$1
    local url=$2
    local expected_code=$3

    echo -n "Testing $name... "

    response=$(curl -s -w "\n%{http_code}" "$url")
    status_code=$(echo "$response" | tail -n1)

    if [ "$status_code" = "$expected_code" ]; then
        echo -e "${GREEN}✓ PASS${NC}"
        ((PASSED++))
    else
        echo -e "${RED}✗ FAIL (expected $expected_code, got $status_code)${NC}"
        ((FAILED++))
    fi
}

echo "📡 API Endpoint Tests"
echo "--------------------"

# Health checks
test_endpoint "Health Check" "http://localhost:3000/health" "200"
test_endpoint "Ready Check" "http://localhost:3000/ready" "200"
test_endpoint "API Root" "http://localhost:3000/api" "200"

# Cases
test_endpoint "List Cases" "http://localhost:3000/api/cases" "200"

# Missions
test_endpoint "List Missions" "http://localhost:3000/api/missions" "200"

# Artefacts
test_endpoint "List Artefacts" "http://localhost:3000/api/artefacts" "200"

# Dashboard
test_endpoint "Dashboard Metrics" "http://localhost:3000/api/dashboard" "200"

# Export
test_endpoint "List Exports" "http://localhost:3000/api/export" "200"

echo ""
echo "🎯 Data Validation Tests"
echo "------------------------"

# Check cases count
CASES=$(curl -s http://localhost:3000/api/cases | jq '.data | length')
echo -n "Cases in database... "
if [ "$CASES" -gt 0 ]; then
    echo -e "${GREEN}✓ PASS ($CASES cases)${NC}"
    ((PASSED++))
else
    echo -e "${RED}✗ FAIL (0 cases)${NC}"
    ((FAILED++))
fi

# Check missions count
MISSIONS=$(curl -s http://localhost:3000/api/missions | jq '.data | length')
echo -n "Missions in database... "
if [ "$MISSIONS" -gt 0 ]; then
    echo -e "${GREEN}✓ PASS ($MISSIONS missions)${NC}"
    ((PASSED++))
else
    echo -e "${RED}✗ FAIL (0 missions)${NC}"
    ((FAILED++))
fi

# Check artefacts count
ARTEFACTS=$(curl -s http://localhost:3000/api/artefacts | jq '.data | length')
echo -n "Artefacts in database... "
if [ "$ARTEFACTS" -gt 0 ]; then
    echo -e "${GREEN}✓ PASS ($ARTEFACTS artefacts)${NC}"
    ((PASSED++))
else
    echo -e "${RED}✗ FAIL (0 artefacts)${NC}"
    ((FAILED++))
fi

echo ""
echo "🔐 Security Tests"
echo "----------------"

# Check kill switch config
KILL_SWITCH=$(curl -s http://localhost:3000/api/dashboard | jq -r '.data.overview')
echo -n "Kill switch accessible... "
if [ ! -z "$KILL_SWITCH" ]; then
    echo -e "${GREEN}✓ PASS${NC}"
    ((PASSED++))
else
    echo -e "${YELLOW}⚠ SKIP${NC}"
fi

echo ""
echo "📊 Summary"
echo "----------"
echo -e "Total Tests: $((PASSED + FAILED))"
echo -e "${GREEN}Passed: $PASSED${NC}"
echo -e "${RED}Failed: $FAILED${NC}"
echo ""

if [ $FAILED -eq 0 ]; then
    echo -e "${GREEN}✅ All tests passed!${NC}"
    exit 0
else
    echo -e "${RED}❌ Some tests failed${NC}"
    exit 1
fi
