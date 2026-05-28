const http = require('http');
const path = require('path');
const fs = require('fs');

const API_URL = 'http://localhost:8080/api';
const UI_URL = 'http://localhost:8080/ui';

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

function httpGet(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => resolve({ status: res.statusCode, body }));
    }).on('error', reject);
  });
}

describe('GraphQL API Schema and Server Configuration', () => {
  
  describe('Server endpoints', () => {
    test('GraphQL endpoint responds at /api', async () => {
      const res = await graphqlRequest('{ __typename }');
      expect(res.status).toBe(200);
      expect(res.body.data).toBeDefined();
    });

    test('Static UI files are served from /ui', async () => {
      const res = await httpGet(`${UI_URL}/index.html`);
      expect(res.status).toBe(200);
      expect(res.body).toContain('html');
    });

    test('Server runs on localhost:8080', async () => {
      const res = await graphqlRequest('{ __typename }');
      expect(res.status).toBe(200);
    });
  });

  describe('GraphQL schema - Type definitions', () => {
    test('diagram type exists with correct fields', async () => {
      const introspection = `{
        __type(name: "diagram") {
          name
          fields {
            name
            type {
              name
              kind
              ofType {
                name
                kind
              }
            }
          }
        }
      }`;
      const res = await graphqlRequest(introspection);
      expect(res.status).toBe(200);
      const diagramType = res.body.data.__type;
      expect(diagramType).not.toBeNull();
      expect(diagramType.name).toBe('diagram');
      
      const fieldNames = diagramType.fields.map(f => f.name);
      expect(fieldNames).toContain('guid');
      expect(fieldNames).toContain('userName');
      expect(fieldNames).toContain('diagramName');
      expect(fieldNames).toContain('diagram');
      expect(fieldNames).toContain('type');
    });

    test('diagram field "diagram" is JSON type', async () => {
      const introspection = `{
        __type(name: "diagram") {
          fields {
            name
            type {
              name
              kind
              ofType {
                name
                kind
              }
            }
          }
        }
      }`;
      const res = await graphqlRequest(introspection);
      const fields = res.body.data.__type.fields;
      const diagramField = fields.find(f => f.name === 'diagram');
      expect(diagramField).toBeDefined();
      const typeName = diagramField.type.name || (diagramField.type.ofType && diagramField.type.ofType.name);
      expect(typeName).toBe('JSON');
    });
  });

  describe('GraphQL schema - Queries', () => {
    test('query "diagram" exists (single diagram by GUID)', async () => {
      const introspection = `{
        __schema {
          queryType {
            fields {
              name
              args {
                name
              }
            }
          }
        }
      }`;
      const res = await graphqlRequest(introspection);
      const queryFields = res.body.data.__schema.queryType.fields;
      const diagramQuery = queryFields.find(f => f.name === 'diagram');
      expect(diagramQuery).toBeDefined();
      const argNames = diagramQuery.args.map(a => a.name);
      expect(argNames).toContain('guid');
    });

    test('query "diagrams" exists (list by userName and pageName)', async () => {
      const introspection = `{
        __schema {
          queryType {
            fields {
              name
              args {
                name
              }
            }
          }
        }
      }`;
      const res = await graphqlRequest(introspection);
      const queryFields = res.body.data.__schema.queryType.fields;
      const diagramsQuery = queryFields.find(f => f.name === 'diagrams');
      expect(diagramsQuery).toBeDefined();
      const argNames = diagramsQuery.args.map(a => a.name);
      expect(argNames).toContain('userName');
      expect(argNames).toContain('type');
    });
  });

  describe('GraphQL schema - Mutations', () => {
    test('mutation "diagram" exists', async () => {
      const introspection = `{
        __schema {
          mutationType {
            fields {
              name
              args {
                name
              }
            }
          }
        }
      }`;
      const res = await graphqlRequest(introspection);
      const mutationFields = res.body.data.__schema.mutationType.fields;
      const diagramMutation = mutationFields.find(f => f.name === 'diagram');
      expect(diagramMutation).toBeDefined();
    });

    test('mutation "diagram" has correct arguments', async () => {
      const introspection = `{
        __schema {
          mutationType {
            fields {
              name
              args {
                name
                type {
                  name
                  kind
                  ofType {
                    name
                  }
                }
              }
            }
          }
        }
      }`;
      const res = await graphqlRequest(introspection);
      const mutationFields = res.body.data.__schema.mutationType.fields;
      const diagramMutation = mutationFields.find(f => f.name === 'diagram');
      const argNames = diagramMutation.args.map(a => a.name);
      expect(argNames).toContain('guid');
      expect(argNames).toContain('userName');
      expect(argNames).toContain('diagramName');
      expect(argNames).toContain('diagram');
      expect(argNames).toContain('type');
    });

    test('mutation "diagram" GUID argument is optional', async () => {
      const introspection = `{
        __schema {
          mutationType {
            fields {
              name
              args {
                name
                type {
                  name
                  kind
                  ofType {
                    name
                  }
                }
              }
            }
          }
        }
      }`;
      const res = await graphqlRequest(introspection);
      const mutationFields = res.body.data.__schema.mutationType.fields;
      const diagramMutation = mutationFields.find(f => f.name === 'diagram');
      const guidArg = diagramMutation.args.find(a => a.name === 'guid');
      expect(guidArg.type.kind).not.toBe('NON_NULL');
    });

    test('there is exactly one mutation', async () => {
      const introspection = `{
        __schema {
          mutationType {
            fields {
              name
            }
          }
        }
      }`;
      const res = await graphqlRequest(introspection);
      const mutationFields = res.body.data.__schema.mutationType.fields;
      expect(mutationFields.length).toBe(1);
      expect(mutationFields[0].name).toBe('diagram');
    });
  });
});
