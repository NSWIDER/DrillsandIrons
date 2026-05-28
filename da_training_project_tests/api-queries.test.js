const http = require('http');
const path = require('path');
const fs = require('fs');

const API_URL = 'http://localhost:8080/api';
const STORAGE_DIR = path.resolve(__dirname, '..', 'DrillsandironAPI', 'storage');

function graphqlRequest(query, variables = {}) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify({ query, variables });
    const url = new URL(API_URL);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data),
      },
    };
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(body) });
        } catch (e) {
          resolve({ status: res.statusCode, body });
        }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function cleanStorage() {
  if (fs.existsSync(STORAGE_DIR)) {
    fs.rmSync(STORAGE_DIR, { recursive: true, force: true });
  }
}

describe('GraphQL Queries - Retrieve Diagrams', () => {
  beforeEach(() => {
    cleanStorage();
  });

  afterAll(() => {
    cleanStorage();
  });

  async function saveDiagram(userName, diagramName, diagram, type) {
    const mutation = `
      mutation {
        diagram(
          userName: "${userName}",
          diagramName: "${diagramName}",
          diagram: ${JSON.stringify(diagram)},
          type: "${type}"
        )
      }
    `;
    const res = await graphqlRequest(mutation);
    return res.body.data.diagram;
  }

  describe('diagrams query (list by userName and pageName)', () => {
    test('returns empty list when no diagrams exist for user', async () => {
      const query = `{
        diagrams(userName: "nonexistent", type: "index") {
          guid
          diagramName
        }
      }`;
      const res = await graphqlRequest(query);
      expect(res.status).toBe(200);
      expect(res.body.errors).toBeUndefined();
      expect(res.body.data.diagrams).toEqual([]);
    });

    test('returns list of diagrams for a user and page', async () => {
      await saveDiagram('queryuser', 'Diagram A', '{"a": 1}', 'index');
      await saveDiagram('queryuser', 'Diagram B', '{"b": 2}', 'index');

      const query = `{
        diagrams(userName: "queryuser", type: "index") {
          guid
          diagramName
          userName
          type
        }
      }`;
      const res = await graphqlRequest(query);
      expect(res.status).toBe(200);
      expect(res.body.data.diagrams).toHaveLength(2);

      const names = res.body.data.diagrams.map(d => d.diagramName);
      expect(names).toContain('Diagram A');
      expect(names).toContain('Diagram B');
    });

    test('only returns diagrams for the specified page type', async () => {
      await saveDiagram('filteruser', 'Index Diagram', '{}', 'index');
      await saveDiagram('filteruser', 'Structure Diagram', '{}', 'structure');
      await saveDiagram('filteruser', 'Reactions Diagram', '{}', 'reactions');

      const query = `{
        diagrams(userName: "filteruser", type: "structure") {
          diagramName
        }
      }`;
      const res = await graphqlRequest(query);
      expect(res.body.data.diagrams).toHaveLength(1);
      expect(res.body.data.diagrams[0].diagramName).toBe('Structure Diagram');
    });

    test('only returns diagrams for the specified user', async () => {
      await saveDiagram('user1', 'User1 Diagram', '{}', 'index');
      await saveDiagram('user2', 'User2 Diagram', '{}', 'index');

      const query = `{
        diagrams(userName: "user1", type: "index") {
          diagramName
        }
      }`;
      const res = await graphqlRequest(query);
      expect(res.body.data.diagrams).toHaveLength(1);
      expect(res.body.data.diagrams[0].diagramName).toBe('User1 Diagram');
    });

    test('diagrams query returns diagramName for display in dropdown', async () => {
      const guid = await saveDiagram('displayuser', 'My Beautiful Flow', '{}', 'index');

      const query = `{
        diagrams(userName: "displayuser", type: "index") {
          guid
          diagramName
        }
      }`;
      const res = await graphqlRequest(query);
      const diagram = res.body.data.diagrams[0];
      expect(diagram.diagramName).toBe('My Beautiful Flow');
      expect(diagram.guid).toBe(guid);
    });
  });

  describe('diagram query (single diagram by GUID)', () => {
    test('returns a specific diagram by GUID', async () => {
      const guid = await saveDiagram('singleuser', 'Specific Diagram', '{"specific": true}', 'index');

      const query = `{
        diagram(guid: "${guid}") {
          guid
          userName
          diagramName
          diagram
          type
        }
      }`;
      const res = await graphqlRequest(query);
      expect(res.status).toBe(200);
      expect(res.body.errors).toBeUndefined();
      expect(res.body.data.diagram).toBeDefined();
      expect(res.body.data.diagram.guid).toBe(guid);
      expect(res.body.data.diagram.userName).toBe('singleuser');
      expect(res.body.data.diagram.diagramName).toBe('Specific Diagram');
      expect(res.body.data.diagram.type).toBe('index');
    });

    test('returned diagram includes the diagram JSON data', async () => {
      const diagramData = '{"nodes": [1, 2, 3], "edges": ["a", "b"]}';
      const guid = await saveDiagram('datauser', 'Data Diagram', diagramData, 'structure');

      const query = `{
        diagram(guid: "${guid}") {
          diagram
        }
      }`;
      const res = await graphqlRequest(query);
      const returnedDiagram = res.body.data.diagram.diagram;
      expect(returnedDiagram).toBeDefined();
      if (typeof returnedDiagram === 'string') {
        const parsed = JSON.parse(returnedDiagram);
        expect(parsed.nodes).toEqual([1, 2, 3]);
      } else {
        expect(returnedDiagram.nodes).toEqual([1, 2, 3]);
      }
    });

    test('returns null or error for non-existent GUID', async () => {
      const query = `{
        diagram(guid: "00000000-0000-0000-0000-000000000000") {
          guid
          diagramName
        }
      }`;
      const res = await graphqlRequest(query);
      expect(res.status).toBe(200);
      const diagramResult = res.body.data.diagram;
      expect(diagramResult === null || diagramResult === undefined || res.body.errors).toBeTruthy();
    });
  });
});
