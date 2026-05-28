# DrillsandIrons - Diagram Save/Load System

This project connects the DrillsandironUI (Drawflow-based diagram editor) to the DrillsandironAPI (GraphQL backend) to enable users to save and retrieve diagrams.

## Features

- **User identification**: Enter your name to access your saved diagrams
- **Save diagrams**: Save your work with a custom name
- **Load diagrams**: Select and load previously saved diagrams
- **New diagrams**: Clear the canvas to start fresh
- **Per-page storage**: Diagrams are organized by user and page type (index, structure, reactions)
- **File-based storage**: Diagrams stored as JSON files on the server

## Architecture

### API Server (DrillsandironAPI)
- **Framework**: Express.js with Apollo Server (GraphQL)
- **Port**: localhost:8080
- **Endpoints**:
  - `/api` - GraphQL endpoint
  - `/ui` - Static UI files

### GraphQL Schema

**Type: Diagram**
```graphql
type Diagram {
  guid: String!
  userName: String!
  diagramName: String!
  diagram: String!
  type: String!
}
```

**Type: DiagramMetadata**
```graphql
type DiagramMetadata {
  guid: String!
  userName: String!
  diagramName: String!
  type: String!
}
```

**Queries**
- `diagram(guid: String!): Diagram` - Get a specific diagram by GUID
- `diagrams(userName: String!, type: String!): [DiagramMetadata!]!` - List all diagrams for a user and page

**Mutation**
- `diagram(guid: String, userName: String!, diagramName: String!, diagram: String!, type: String!): String!` - Save or update a diagram (returns GUID)

### Storage Structure

```
DrillsandironAPI/storage/
  └── {userName}/
      └── {pageName}/
          ├── {guid}.json          # Diagram data
          └── _{guid}.json         # Metadata (userName, diagramName, type, guid)
```

### UI Pages (DrillsandironUI)
All three pages have the same save/load controls:
- **index.html** - General flowchart editor
- **structure.html** - Molecular structure editor
- **reactions.html** - Chemical reactions editor

## Getting Started

### Prerequisites
- Node.js (v14 or higher)
- npm

### Installation

1. Install API dependencies:
```bash
cd DrillsandironAPI
npm install
```

2. Install UI dependencies (optional, only if rebuilding):
```bash
cd ../DrillsandironUI
npm install
```

### Running the Application

1. Start the API server:
```bash
cd DrillsandironAPI
npm start
```

Or use the convenience script:
```bash
./start-server.sh
```

2. Open your browser and navigate to:
   - http://localhost:8080/ui/index.html
   - http://localhost:8080/ui/structure.html
   - http://localhost:8080/ui/reactions.html

## Usage

### Saving a Diagram

1. Enter your name in the "User Name" text box and press Enter
2. Create or modify your diagram
3. Enter a name for your diagram in the "Diagram Name" text box
4. Click the "Save" button
5. The diagram will be saved and a GUID will be generated

### Loading a Diagram

1. Enter your name in the "User Name" text box and press Enter
2. Your saved diagrams will appear in the dropdown list
3. Select a diagram from the list
4. Click the "Load" button (or the diagram will load automatically when selected)

### Creating a New Diagram

1. Click the "New" button
2. The canvas will clear and the diagram name will reset to "New Diagram"
3. The current GUID will be cleared (saving will create a new diagram)

### Clearing User Data

1. Clear the "User Name" text box
2. The diagram list will clear
3. The canvas will clear
4. The diagram name will reset to "New Diagram"

## Notes

- Username does not persist across pages (as specified in requirements)
- No authentication/security is implemented (as specified in requirements)
- The address is hardcoded to localhost (as specified in requirements)
- GUIDs are generated server-side using the uuid library
- Diagrams are stored as JSON files in the storage directory

## File Structure

```
DrillsandIrons/
├── DrillsandironAPI/
│   ├── server.js           # Express + Apollo Server
│   ├── package.json
│   └── storage/            # Created at runtime
├── DrillsandironUI/
│   ├── api-client.js       # GraphQL client functions
│   ├── index.html          # General flowchart page
│   ├── structure.html      # Molecular structure page
│   ├── reactions.html      # Chemical reactions page
│   ├── drawflow.min.js     # Drawflow library
│   └── src/
├── start-server.sh         # Convenience script
└── README.md
```

## Testing

A test script is included to verify the API functionality:
```bash
./test-server.sh
```

This will:
1. Start the server
2. Save a test diagram
3. List diagrams for the test user
4. Verify the storage folder structure
5. Stop the server

## Dependencies

### API (DrillsandironAPI/package.json)
- @apollo/server: ^5.5.1
- express: ^4.18.2
- graphql: ^16.14.0
- cors: ^2.8.5
- body-parser: ^1.20.2
- uuid: ^9.0.0

### UI
- Drawflow (bundled as drawflow.min.js)
- Pure vanilla JavaScript (no framework dependencies)
