#!/bin/bash

echo "🧪 Testing Simulation API"
echo ""

# Get personas
echo "1️⃣ Getting personas..."
PERSONAS=$(curl -s http://localhost:3000/api/simulation/personas)
echo "$PERSONAS" | jq -r '.data[0] | "Found persona: \(.name)"'
PERSONA_ID=$(echo "$PERSONAS" | jq -r '.data[0].id')
echo "   Persona ID: $PERSONA_ID"
echo ""

# Start session
echo "2️⃣ Starting simulation session..."
SESSION_DATA=$(curl -s -X POST http://localhost:3000/api/simulation/start \
  -H "Content-Type: application/json" \
  -d "{\"personaId\":\"$PERSONA_ID\",\"scenarioType\":\"INVESTMENT_OPPORTUNITY\"}")
echo "$SESSION_DATA" | jq -r 'if .success then "✅ Session started: \(.data.sessionNumber)" else "❌ Error: \(.error.message)" end'
SESSION_ID=$(echo "$SESSION_DATA" | jq -r '.data.id // empty')
echo "   Session ID: $SESSION_ID"
echo ""

if [ -n "$SESSION_ID" ]; then
  # Send message
  echo "3️⃣ Sending scammer message..."
  RESPONSE=$(curl -s -X POST http://localhost:3000/api/simulation/respond \
    -H "Content-Type: application/json" \
    -d "{\"sessionId\":\"$SESSION_ID\",\"message\":\"Hello, this is from HSBC Investment Services. I have an exclusive opportunity for you.\"}")
  echo "$RESPONSE" | jq -r 'if .success then "✅ Victim responded: \(.data.victimMessage.content[:100])..." else "❌ Error: \(.error.message)" end'
  echo ""
  
  # Get extractions
  echo "4️⃣ Checking extractions..."
  EXTRACTIONS=$(curl -s http://localhost:3000/api/simulation/$SESSION_ID/extractions)
  COUNT=$(echo "$EXTRACTIONS" | jq -r '.data | length')
  echo "   Extracted: $COUNT artefacts"
fi
