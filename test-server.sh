#!/bin/bash

cd /projects/DrillsandIrons/DrillsandironAPI

node server.js &
SERVER_PID=$!
echo "Started server with PID: $SERVER_PID"

sleep 2

echo "Testing GraphQL API..."

echo "Test 1: Save a diagram"
curl -X POST http://localhost:8080/api \
  -H "Content-Type: application/json" \
  -d '{
    "query": "mutation SaveDiagram($userName: String!, $diagramName: String!, $diagram: String!, $type: String!) { diagram(userName: $userName, diagramName: $diagramName, diagram: $diagram, type: $type) }",
    "variables": {
      "userName": "testuser",
      "diagramName": "My Test Diagram",
      "diagram": "{\"drawflow\":{\"Home\":{\"data\":{}}}}",
      "type": "index"
    }
  }'

echo -e "\n\nTest 2: List diagrams"
curl -X POST http://localhost:8080/api \
  -H "Content-Type: application/json" \
  -d '{
    "query": "query GetDiagrams($userName: String!, $type: String!) { diagrams(userName: $userName, type: $type) { guid diagramName } }",
    "variables": {
      "userName": "testuser",
      "type": "index"
    }
  }'

echo -e "\n\nTest 3: Check storage folder"
ls -la /projects/DrillsandIrons/DrillsandironAPI/storage/testuser/index/ || echo "Storage folder not created"

kill $SERVER_PID
echo -e "\n\nServer stopped"
