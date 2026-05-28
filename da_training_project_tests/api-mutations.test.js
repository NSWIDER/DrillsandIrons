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

describe('GraphQL Mutation - Save Diagrams', () => {
  beforeEach(() => {
    cleanStorage();
  });

  afterAll(() => {
    cleanStorage();
  });

  test('saving a new diagram returns a GUID', async () => {
    const mutation = `
      mutation {
        diagram(
          userName: "testuser",
          diagramName: "My Diagram",
          diagram: "{\\"nodes\\": []}",
          type: "index"
        )
      }
    `;
    const res = await graphqlRequest(mutation);
    expect(res.status).toBe(200);
    expect(res.body.errors).toBeUndefined();
    expect(res.body.data.diagram).toBeDefined();
    expect(typeof res.body.data.diagram).toBe('string');
    expect(res.body.data.diagram.length).toBeGreaterThan(0);
  });

  test('saving a new diagram generates a GUID server-side', async () => {
    const mutation = `
      mutation {
        diagram(
          userName: "testuser",
          diagramName: "My Diagram",
          diagram: "{\\"nodes\\": []}",
          type: "index"
        )
      }
    `;
    const res = await graphqlRequest(mutation);
    const guid = res.body.data.diagram;
    const guidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    expect(guid).toMatch(guidRegex);
  });

  test('saving an existing diagram with GUID returns same GUID', async () => {
    const createMutation = `
      mutation {
        diagram(
          userName: "testuser",
          diagramName: "My Diagram",
          diagram: "{\\"nodes\\": []}",
          type: "index"
        )
      }
    `;
    const createRes = await graphqlRequest(createMutation);
    const guid = createRes.body.data.diagram;

    const updateMutation = `
      mutation {
        diagram(
          guid: "${guid}",
          userName: "testuser",
          diagramName: "Updated Diagram",
          diagram: "{\\"nodes\\": [1, 2, 3]}",
          type: "index"
        )
      }
    `;
    const updateRes = await graphqlRequest(updateMutation);
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.errors).toBeUndefined();
    expect(updateRes.body.data.diagram).toBe(guid);
  });

  test('diagram is stored in correct folder structure: storage/userName/pageName/(guid).json', async () => {
    const mutation = `
      mutation {
        diagram(
          userName: "alice",
          diagramName: "Test Diagram",
          diagram: "{\\"test\\": true}",
          type: "structure"
        )
      }
    `;
    const res = await graphqlRequest(mutation);
    const guid = res.body.data.diagram;

    const diagramPath = path.join(STORAGE_DIR, 'alice', 'structure', `${guid}.json`);
    expect(fs.existsSync(diagramPath)).toBe(true);

    const content = JSON.parse(fs.readFileSync(diagramPath, 'utf-8'));
    expect(content).toBeDefined();
  });

  test('metadata file is stored alongside diagram with _ prefix: _(guid).json', async () => {
    const mutation = `
      mutation {
        diagram(
          userName: "alice",
          diagramName: "Test Diagram",
          diagram: "{\\"test\\": true}",
          type: "structure"
        )
      }
    `;
    const res = await graphqlRequest(mutation);
    const guid = res.body.data.diagram;

    const metadataPath = path.join(STORAGE_DIR, 'alice', 'structure', `_${guid}.json`);
    expect(fs.existsSync(metadataPath)).toBe(true);
  });

  test('metadata file contains userName, diagramName, type, and guid', async () => {
    const mutation = `
      mutation {
        diagram(
          userName: "bob",
          diagramName: "Reactions Flow",
          diagram: "{\\"flow\\": []}",
          type: "reactions"
        )
      }
    `;
    const res = await graphqlRequest(mutation);
    const guid = res.body.data.diagram;

    const metadataPath = path.join(STORAGE_DIR, 'bob', 'reactions', `_${guid}.json`);
    const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf-8'));

    expect(metadata.userName).toBe('bob');
    expect(metadata.diagramName).toBe('Reactions Flow');
    expect(metadata.type).toBe('reactions');
    expect(metadata.guid).toBe(guid);
  });

  test('diagram JSON file contains the diagram data', async () => {
    const diagramData = '{"nodes": [1,2,3], "connections": []}';
    const mutation = `
      mutation {
        diagram(
          userName: "testuser",
          diagramName: "Data Check",
          diagram: ${JSON.stringify(diagramData)},
          type: "index"
        )
      }
    `;
    const res = await graphqlRequest(mutation);
    const guid = res.body.data.diagram;

    const diagramPath = path.join(STORAGE_DIR, 'testuser', 'index', `${guid}.json`);
    const content = fs.readFileSync(diagramPath, 'utf-8');
    const parsed = JSON.parse(content);
    expect(parsed).toBeDefined();
  });

  test('updating a diagram overwrites the existing file', async () => {
    const createMutation = `
      mutation {
        diagram(
          userName: "testuser",
          diagramName: "Original",
          diagram: "{\\"version\\": 1}",
          type: "index"
        )
      }
    `;
    const createRes = await graphqlRequest(createMutation);
    const guid = createRes.body.data.diagram;

    const updateMutation = `
      mutation {
        diagram(
          guid: "${guid}",
          userName: "testuser",
          diagramName: "Updated",
          diagram: "{\\"version\\": 2}",
          type: "index"
        )
      }
    `;
    await graphqlRequest(updateMutation);

    const diagramPath = path.join(STORAGE_DIR, 'testuser', 'index', `${guid}.json`);
    const content = fs.readFileSync(diagramPath, 'utf-8');
    expect(content).toContain('2');

    const metadataPath = path.join(STORAGE_DIR, 'testuser', 'index', `_${guid}.json`);
    const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf-8'));
    expect(metadata.diagramName).toBe('Updated');
  });

  test('saving diagrams for different page types stores them in separate folders', async () => {
    const pages = ['index', 'structure', 'reactions'];
    const guids = [];

    for (const page of pages) {
      const mutation = `
        mutation {
          diagram(
            userName: "multiuser",
            diagramName: "Diagram on ${page}",
            diagram: "{\\"page\\": \\"${page}\\"}",
            type: "${page}"
          )
        }
      `;
      const res = await graphqlRequest(mutation);
      guids.push({ page, guid: res.body.data.diagram });
    }

    for (const { page, guid } of guids) {
      const diagramPath = path.join(STORAGE_DIR, 'multiuser', page, `${guid}.json`);
      expect(fs.existsSync(diagramPath)).toBe(true);
    }
  });
});
