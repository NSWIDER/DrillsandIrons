DrillsandIron API Server

A GraphQL API server for saving and retrieving diagram data.

## Running the Server

npm start

The server will start on http://localhost:8080 with:
- GraphQL API at /api
- Static UI files at /ui

## GraphQL Endpoints

Query: diagram(guid: String!): Diagram
Query: diagrams(userName: String!, type: String!): [DiagramMetadata!]!
Mutation: diagram(guid: String, userName: String!, diagramName: String!, diagram: String!, type: String!): String!

## Storage

Diagrams are stored in the storage/ directory:
storage/{userName}/{pageName}/{guid}.json
storage/{userName}/{pageName}/_{guid}.json (metadata)