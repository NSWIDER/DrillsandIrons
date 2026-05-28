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

describe('End-to-End Workflow Tests', () => {
  beforeEach(() => {
    cleanStorage();
  });

  afterAll(() => {
    cleanStorage();
  });

  test('full workflow: create diagram, list diagrams, load diagram', async () => {
    const diagramData = '{"drawflow":{"Home":{"data":{"1":{"id":1,"name":"welcome"}}}}}';
    const createMutation = `
      mutation {
        diagram(
          userName: "e2euser",
          diagramName: "E2E Test Diagram",
          diagram: ${JSON.stringify(diagramData)},
          type: "index"
        )
      }
    `;
    const createRes = await graphqlRequest(createMutation);
    expect(createRes.body.errors).toBeUndefined();
    const guid = createRes.body.data.diagram;
    expect(guid).toBeDefined();

    const listQuery = `{
      diagrams(userName: "e2euser", type: "index") {
        guid
        diagramName
      }
    }`;
    const listRes = await graphqlRequest(listQuery);
    expect(listRes.body.data.diagrams).toHaveLength(1);
    expect(listRes.body.data.diagrams[0].guid).toBe(guid);
    expect(listRes.body.data.diagrams[0].diagramName).toBe('E2E Test Diagram');

    const loadQuery = `{
      diagram(guid: "${guid}") {
        guid
        userName
        diagramName
        diagram
        type
      }
    }`;
    const loadRes = await graphqlRequest(loadQuery);
    expect(loadRes.body.data.diagram.guid).toBe(guid);
    expect(loadRes.body.data.diagram.userName).toBe('e2euser');
    expect(loadRes.body.data.diagram.diagramName).toBe('E2E Test Diagram');
    expect(loadRes.body.data.diagram.type).toBe('index');
    const returnedDiagram = loadRes.body.data.diagram.diagram;
    if (typeof returnedDiagram === 'string') {
      expect(JSON.parse(returnedDiagram)).toEqual(JSON.parse(diagramData));
    } else {
      expect(returnedDiagram).toEqual(JSON.parse(diagramData));
    }
  });

  test('create and update diagram, verify updated content', async () => {
    const createMutation = `
      mutation {
        diagram(
          userName: "updateuser",
          diagramName: "Version 1",
          diagram: "{\\"v\\": 1}",
          type: "structure"
        )
      }
    `;
    const createRes = await graphqlRequest(createMutation);
    const guid = createRes.body.data.diagram;

    const updateMutation = `
      mutation {
        diagram(
          guid: "${guid}",
          userName: "updateuser",
          diagramName: "Version 2",
          diagram: "{\\"v\\": 2}",
          type: "structure"
        )
      }
    `;
    const updateRes = await graphqlRequest(updateMutation);
    expect(updateRes.body.data.diagram).toBe(guid);

    const loadQuery = `{
      diagram(guid: "${guid}") {
        diagramName
        diagram
      }
    }`;
    const loadRes = await graphqlRequest(loadQuery);
    expect(loadRes.body.data.diagram.diagramName).toBe('Version 2');
  });

  test('multiple users can save diagrams independently', async () => {
    const users = ['alice', 'bob', 'charlie'];
    const guids = {};

    for (const user of users) {
      const mutation = `
        mutation {
          diagram(
            userName: "${user}",
            diagramName: "${user}'s diagram",
            diagram: "{\\"owner\\": \\"${user}\\"}",
            type: "index"
          )
        }
      `;
      const res = await graphqlRequest(mutation);
      guids[user] = res.body.data.diagram;
    }

    for (const user of users) {
      const query = `{
        diagrams(userName: "${user}", type: "index") {
          guid
          diagramName
        }
      }`;
      const res = await graphqlRequest(query);
      expect(res.body.data.diagrams).toHaveLength(1);
      expect(res.body.data.diagrams[0].guid).toBe(guids[user]);
    }
  });

  test('diagrams are segregated by page type', async () => {
    const pages = ['index', 'structure', 'reactions'];
    
    for (const page of pages) {
      const mutation = `
        mutation {
          diagram(
            userName: "pageuser",
            diagramName: "${page} diagram",
            diagram: "{}",
            type: "${page}"
          )
        }
      `;
      await graphqlRequest(mutation);
    }

    for (const page of pages) {
      const query = `{
        diagrams(userName: "pageuser", type: "${page}") {
          diagramName
        }
      }`;
      const res = await graphqlRequest(query);
      expect(res.body.data.diagrams).toHaveLength(1);
      expect(res.body.data.diagrams[0].diagramName).toBe(`${page} diagram`);
    }
  });

  test('user can save multiple diagrams on the same page', async () => {
    const diagramNames = ['Flow A', 'Flow B', 'Flow C'];

    for (const name of diagramNames) {
      const mutation = `
        mutation {
          diagram(
            userName: "multidiagram",
            diagramName: "${name}",
            diagram: "{}",
            type: "reactions"
          )
        }
      `;
      await graphqlRequest(mutation);
    }

    const query = `{
      diagrams(userName: "multidiagram", type: "reactions") {
        diagramName
      }
    }`;
    const res = await graphqlRequest(query);
    expect(res.body.data.diagrams).toHaveLength(3);
    const names = res.body.data.diagrams.map(d => d.diagramName);
    for (const name of diagramNames) {
      expect(names).toContain(name);
    }
  });

  test('mutation returns GUID as a string type', async () => {
    const mutation = `
      mutation {
        diagram(
          userName: "typecheck",
          diagramName: "Type Test",
          diagram: "{}",
          type: "index"
        )
      }
    `;
    const res = await graphqlRequest(mutation);
    expect(typeof res.body.data.diagram).toBe('string');
  });

  test('storage directory structure is created automatically', async () => {
    const mutation = `
      mutation {
        diagram(
          userName: "newuser",
          diagramName: "First Diagram",
          diagram: "{}",
          type: "structure"
        )
      }
    `;
    await graphqlRequest(mutation);

    expect(fs.existsSync(path.join(STORAGE_DIR, 'newuser'))).toBe(true);
    expect(fs.existsSync(path.join(STORAGE_DIR, 'newuser', 'structure'))).toBe(true);
  });

  test('Express serves static UI files alongside GraphQL API', async () => {
    const uiRes = await new Promise((resolve, reject) => {
      http.get('http://localhost:8080/ui/index.html', (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => resolve({ status: res.statusCode, body }));
      }).on('error', reject);
    });
    expect(uiRes.status).toBe(200);
    expect(uiRes.body).toContain('html');

    const apiRes = await graphqlRequest('{ __typename }');
    expect(apiRes.status).toBe(200);
  });

  test('new diagram without GUID gets a unique server-generated GUID', async () => {
    const guids = new Set();
    for (let i = 0; i < 5; i++) {
      const mutation = `
        mutation {
          diagram(
            userName: "uniquetest",
            diagramName: "Diagram ${i}",
            diagram: "{}",
            type: "index"
          )
        }
      `;
      const res = await graphqlRequest(mutation);
      guids.add(res.body.data.diagram);
    }
    expect(guids.size).toBe(5);
  });

  test('diagram type field corresponds to the HTML page name', async () => {
    const guid = await (async () => {
      const mutation = `
        mutation {
          diagram(
            userName: "pagename_test",
            diagramName: "Page Check",
            diagram: "{}",
            type: "reactions"
          )
        }
      `;
      const res = await graphqlRequest(mutation);
      return res.body.data.diagram;
    })();

    const query = `{
      diagram(guid: "${guid}") {
        type
      }
    }`;
    const res = await graphqlRequest(query);
    expect(res.body.data.diagram.type).toBe('reactions');
  });
});
