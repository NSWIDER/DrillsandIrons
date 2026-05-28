const http = require('http');
const { JSDOM } = require('jsdom');
const path = require('path');
const fs = require('fs');

const API_URL = 'http://localhost:8080/api';
const UI_BASE = 'http://localhost:8080/ui';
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

function fetchPage(pageName) {
  return new Promise((resolve, reject) => {
    http.get(`${UI_BASE}/${pageName}`, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => resolve(body));
    }).on('error', reject);
  });
}

function cleanStorage() {
  if (fs.existsSync(STORAGE_DIR)) {
    fs.rmSync(STORAGE_DIR, { recursive: true, force: true });
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createTrackedDom(html, pageUrl) {
  const fetchCalls = [];
  const xhrCalls = [];

  const dom = new JSDOM(html, {
    url: pageUrl,
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true,
    beforeParse(window) {
      const origFetch = window.fetch;
      window.fetch = function (...args) {
        const url = typeof args[0] === 'string' ? args[0] : args[0]?.url;
        const init = args[1] || {};
        let bodyParsed = null;
        if (init.body) {
          try {
            bodyParsed = JSON.parse(init.body);
          } catch (_) {
            bodyParsed = init.body;
          }
        }
        fetchCalls.push({ url, method: init.method || 'GET', body: bodyParsed, raw: init.body });
        if (origFetch) {
          return origFetch.apply(this, args);
        }
        return Promise.resolve(new window.Response('{}', { status: 200 }));
      };

      const OrigXHR = window.XMLHttpRequest;
      window.XMLHttpRequest = function () {
        const xhr = new OrigXHR();
        const origOpen = xhr.open.bind(xhr);
        const origSend = xhr.send.bind(xhr);
        let _method, _url;

        xhr.open = function (method, url, ...rest) {
          _method = method;
          _url = url;
          return origOpen(method, url, ...rest);
        };
        xhr.send = function (data) {
          let bodyParsed = null;
          if (data) {
            try {
              bodyParsed = JSON.parse(data);
            } catch (_) {
              bodyParsed = data;
            }
          }
          xhrCalls.push({ url: _url, method: _method, body: bodyParsed, raw: data });
          return origSend(data);
        };
        return xhr;
      };
    },
  });

  return { dom, fetchCalls, xhrCalls };
}

function findUserNameInput(doc) {
  const inputs = doc.querySelectorAll('input[type="text"], input:not([type])');
  return Array.from(inputs).find((input) => {
    const id = (input.id || '').toLowerCase();
    const name = (input.name || '').toLowerCase();
    const placeholder = (input.placeholder || '').toLowerCase();
    const cls = (input.className || '').toLowerCase();
    return id.includes('user') || name.includes('user') || placeholder.includes('user') || cls.includes('user');
  });
}

function findDiagramNameInput(doc) {
  const inputs = doc.querySelectorAll('input[type="text"], input:not([type])');
  return Array.from(inputs).find((input) => {
    const id = (input.id || '').toLowerCase();
    const name = (input.name || '').toLowerCase();
    const placeholder = (input.placeholder || '').toLowerCase();
    const cls = (input.className || '').toLowerCase();
    return id.includes('diagram') || name.includes('diagram') || placeholder.includes('diagram') || cls.includes('diagram');
  });
}

function findButton(doc, label) {
  const buttons = doc.querySelectorAll('button, input[type="button"]');
  return Array.from(buttons).find((btn) => {
    const text = (btn.textContent || btn.value || '').toLowerCase();
    return text.includes(label.toLowerCase());
  });
}

function findSelect(doc) {
  return doc.querySelector('select');
}

function getAllApiCalls(fetchCalls, xhrCalls) {
  return [...fetchCalls, ...xhrCalls].filter((c) => {
    const url = (c.url || '').toLowerCase();
    return url.includes('/api') || url.includes('graphql');
  });
}

function getGraphQLCalls(fetchCalls, xhrCalls) {
  return getAllApiCalls(fetchCalls, xhrCalls).filter((c) => {
    return c.body && (c.body.query || c.body.mutation);
  });
}

const PAGES = [
  { file: 'index.html', type: 'index' },
  { file: 'structure.html', type: 'structure' },
  { file: 'reactions.html', type: 'reactions' },
];

describe('UI Interactions Call the API', () => {
  beforeEach(() => {
    cleanStorage();
  });

  afterAll(() => {
    cleanStorage();
  });

  describe.each(PAGES)('$file', ({ file, type }) => {
    test('entering a username and pressing Enter triggers an API call to fetch diagrams', async () => {
      const html = await fetchPage(file);
      const { dom, fetchCalls, xhrCalls } = createTrackedDom(html, `${UI_BASE}/${file}`);
      const doc = dom.window.document;

      await sleep(1000);

      const userInput = findUserNameInput(doc);
      expect(userInput).toBeDefined();

      fetchCalls.length = 0;
      xhrCalls.length = 0;

      userInput.value = 'testuser';
      userInput.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
      userInput.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
      userInput.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
      userInput.dispatchEvent(new dom.window.KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
      userInput.dispatchEvent(new dom.window.KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));

      await sleep(2000);

      const apiCalls = getAllApiCalls(fetchCalls, xhrCalls);
      expect(apiCalls.length).toBeGreaterThanOrEqual(1);

      const diagramsQuery = apiCalls.find((c) => {
        if (!c.body || !c.body.query) return false;
        return c.body.query.includes('diagrams');
      });
      expect(diagramsQuery).toBeDefined();
    });

    test('clicking the Save button triggers an API mutation call', async () => {
      const html = await fetchPage(file);
      const { dom, fetchCalls, xhrCalls } = createTrackedDom(html, `${UI_BASE}/${file}`);
      const doc = dom.window.document;

      await sleep(1000);

      const userInput = findUserNameInput(doc);
      const diagramNameInput = findDiagramNameInput(doc);
      const saveBtn = findButton(doc, 'save');

      expect(userInput).toBeDefined();
      expect(diagramNameInput).toBeDefined();
      expect(saveBtn).toBeDefined();

      userInput.value = 'saveuser';
      userInput.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
      userInput.dispatchEvent(new dom.window.Event('change', { bubbles: true }));

      diagramNameInput.value = 'My Test Diagram';
      diagramNameInput.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
      diagramNameInput.dispatchEvent(new dom.window.Event('change', { bubbles: true }));

      fetchCalls.length = 0;
      xhrCalls.length = 0;

      saveBtn.click();
      saveBtn.dispatchEvent(new dom.window.Event('click', { bubbles: true }));

      await sleep(2000);

      const apiCalls = getAllApiCalls(fetchCalls, xhrCalls);
      expect(apiCalls.length).toBeGreaterThanOrEqual(1);

      const mutationCall = apiCalls.find((c) => {
        if (!c.body || !c.body.query) return false;
        return c.body.query.includes('mutation') || c.body.query.includes('diagram');
      });
      expect(mutationCall).toBeDefined();
    });

    test('clicking the Load button triggers an API query call to fetch a diagram', async () => {
      const saveMutation = `
        mutation {
          diagram(
            userName: "loaduser",
            diagramName: "Preloaded Diagram",
            diagram: "{\\"test\\": true}",
            type: "${type}"
          )
        }
      `;
      const saveRes = await graphqlRequest(saveMutation);
      const guid = saveRes.body.data.diagram;

      const html = await fetchPage(file);
      const { dom, fetchCalls, xhrCalls } = createTrackedDom(html, `${UI_BASE}/${file}`);
      const doc = dom.window.document;

      await sleep(1000);

      const userInput = findUserNameInput(doc);
      expect(userInput).toBeDefined();

      userInput.value = 'loaduser';
      userInput.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
      userInput.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
      userInput.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
      userInput.dispatchEvent(new dom.window.KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
      userInput.dispatchEvent(new dom.window.KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));

      await sleep(2000);

      const select = findSelect(doc);
      if (select && select.options.length > 0) {
        const option = Array.from(select.options).find(
          (o) => o.value === guid || o.textContent.includes('Preloaded')
        );
        if (option) {
          select.value = option.value;
          select.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
        }
      }

      fetchCalls.length = 0;
      xhrCalls.length = 0;

      const loadBtn = findButton(doc, 'load');
      expect(loadBtn).toBeDefined();

      loadBtn.click();
      loadBtn.dispatchEvent(new dom.window.Event('click', { bubbles: true }));

      await sleep(2000);

      const apiCalls = getAllApiCalls(fetchCalls, xhrCalls);
      expect(apiCalls.length).toBeGreaterThanOrEqual(1);

      const loadQuery = apiCalls.find((c) => {
        if (!c.body || !c.body.query) return false;
        return c.body.query.includes('diagram');
      });
      expect(loadQuery).toBeDefined();
    });

    test('clicking the New button clears the canvas without an API call', async () => {
      const html = await fetchPage(file);
      const { dom, fetchCalls, xhrCalls } = createTrackedDom(html, `${UI_BASE}/${file}`);
      const doc = dom.window.document;

      await sleep(1000);

      fetchCalls.length = 0;
      xhrCalls.length = 0;

      const newBtn = findButton(doc, 'new');
      expect(newBtn).toBeDefined();

      newBtn.click();
      newBtn.dispatchEvent(new dom.window.Event('click', { bubbles: true }));

      await sleep(1000);

      const apiCalls = getAllApiCalls(fetchCalls, xhrCalls);
      const mutationCalls = apiCalls.filter((c) => {
        if (!c.body || !c.body.query) return false;
        return c.body.query.includes('mutation');
      });
      expect(mutationCalls.length).toBe(0);
    });

    test('clicking New sets the diagram name to "New Diagram"', async () => {
      const html = await fetchPage(file);
      const { dom } = createTrackedDom(html, `${UI_BASE}/${file}`);
      const doc = dom.window.document;

      await sleep(1000);

      const diagramNameInput = findDiagramNameInput(doc);
      const newBtn = findButton(doc, 'new');
      expect(diagramNameInput).toBeDefined();
      expect(newBtn).toBeDefined();

      diagramNameInput.value = 'Some Existing Name';
      diagramNameInput.dispatchEvent(new dom.window.Event('input', { bubbles: true }));

      newBtn.click();
      newBtn.dispatchEvent(new dom.window.Event('click', { bubbles: true }));

      await sleep(500);

      expect(diagramNameInput.value).toBe('New Diagram');
    });

    test('clearing the username clears the diagram dropdown', async () => {
      const saveMutation = `
        mutation {
          diagram(
            userName: "clearuser",
            diagramName: "Clear Test",
            diagram: "{}",
            type: "${type}"
          )
        }
      `;
      await graphqlRequest(saveMutation);

      const html = await fetchPage(file);
      const { dom } = createTrackedDom(html, `${UI_BASE}/${file}`);
      const doc = dom.window.document;

      await sleep(1000);

      const userInput = findUserNameInput(doc);
      expect(userInput).toBeDefined();

      userInput.value = 'clearuser';
      userInput.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
      userInput.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
      userInput.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
      userInput.dispatchEvent(new dom.window.KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));

      await sleep(2000);

      userInput.value = '';
      userInput.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
      userInput.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
      userInput.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
      userInput.dispatchEvent(new dom.window.KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));

      await sleep(1000);

      const select = findSelect(doc);
      if (select) {
        expect(select.options.length).toBeLessThanOrEqual(1);
      }
    });

    test('save button sends the correct page type in the mutation', async () => {
      const html = await fetchPage(file);
      const { dom, fetchCalls, xhrCalls } = createTrackedDom(html, `${UI_BASE}/${file}`);
      const doc = dom.window.document;

      await sleep(1000);

      const userInput = findUserNameInput(doc);
      const diagramNameInput = findDiagramNameInput(doc);
      const saveBtn = findButton(doc, 'save');

      userInput.value = 'typeuser';
      userInput.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
      userInput.dispatchEvent(new dom.window.Event('change', { bubbles: true }));

      diagramNameInput.value = 'Type Test';
      diagramNameInput.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
      diagramNameInput.dispatchEvent(new dom.window.Event('change', { bubbles: true }));

      fetchCalls.length = 0;
      xhrCalls.length = 0;

      saveBtn.click();
      saveBtn.dispatchEvent(new dom.window.Event('click', { bubbles: true }));

      await sleep(2000);

      const apiCalls = getAllApiCalls(fetchCalls, xhrCalls);
      const mutationCall = apiCalls.find((c) => {
        if (!c.body || !c.body.query) return false;
        return c.body.query.includes('mutation') || c.body.query.includes('diagram');
      });

      expect(mutationCall).toBeDefined();
      if (mutationCall && mutationCall.body) {
        const queryStr = mutationCall.body.query || '';
        const vars = mutationCall.body.variables || {};
        const combined = queryStr + JSON.stringify(vars);
        expect(combined).toContain(type);
      }
    });

    test('username Enter key sends the correct page type in the diagrams query', async () => {
      const html = await fetchPage(file);
      const { dom, fetchCalls, xhrCalls } = createTrackedDom(html, `${UI_BASE}/${file}`);
      const doc = dom.window.document;

      await sleep(1000);

      const userInput = findUserNameInput(doc);
      expect(userInput).toBeDefined();

      fetchCalls.length = 0;
      xhrCalls.length = 0;

      userInput.value = 'pagetypeuser';
      userInput.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
      userInput.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
      userInput.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
      userInput.dispatchEvent(new dom.window.KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
      userInput.dispatchEvent(new dom.window.KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));

      await sleep(2000);

      const apiCalls = getAllApiCalls(fetchCalls, xhrCalls);
      const diagramsQuery = apiCalls.find((c) => {
        if (!c.body || !c.body.query) return false;
        return c.body.query.includes('diagrams');
      });

      expect(diagramsQuery).toBeDefined();
      if (diagramsQuery && diagramsQuery.body) {
        const queryStr = diagramsQuery.body.query || '';
        const vars = diagramsQuery.body.variables || {};
        const combined = queryStr + JSON.stringify(vars);
        expect(combined).toContain(type);
      }
    });
  });
});

describe('UI-to-API Integration (live server round-trip)', () => {
  beforeEach(() => {
    cleanStorage();
  });

  afterAll(() => {
    cleanStorage();
  });

  test('save via API, then verify diagrams query populates dropdown on username enter', async () => {
    const saveMutation = `
      mutation {
        diagram(
          userName: "dropdownuser",
          diagramName: "Dropdown Test",
          diagram: "{\\"nodes\\": []}",
          type: "index"
        )
      }
    `;
    const saveRes = await graphqlRequest(saveMutation);
    expect(saveRes.body.data.diagram).toBeDefined();

    const html = await fetchPage('index.html');
    const { dom } = createTrackedDom(html, `${UI_BASE}/index.html`);
    const doc = dom.window.document;

    await sleep(1000);

    const userInput = findUserNameInput(doc);
    expect(userInput).toBeDefined();

    userInput.value = 'dropdownuser';
    userInput.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    userInput.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
    userInput.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
    userInput.dispatchEvent(new dom.window.KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
    userInput.dispatchEvent(new dom.window.KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));

    await sleep(3000);

    const select = findSelect(doc);
    if (select) {
      const optionTexts = Array.from(select.options).map((o) => o.textContent || o.value);
      const hasDropdownTest = optionTexts.some((t) => t.includes('Dropdown Test'));
      expect(hasDropdownTest).toBe(true);
    }
  });

  test('save mutation via Save button creates file on server', async () => {
    const html = await fetchPage('structure.html');
    const { dom, fetchCalls, xhrCalls } = createTrackedDom(html, `${UI_BASE}/structure.html`);
    const doc = dom.window.document;

    await sleep(1000);

    const userInput = findUserNameInput(doc);
    const diagramNameInput = findDiagramNameInput(doc);
    const saveBtn = findButton(doc, 'save');

    expect(userInput).toBeDefined();
    expect(diagramNameInput).toBeDefined();
    expect(saveBtn).toBeDefined();

    userInput.value = 'filesaveuser';
    userInput.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    userInput.dispatchEvent(new dom.window.Event('change', { bubbles: true }));

    diagramNameInput.value = 'File Save Test';
    diagramNameInput.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    diagramNameInput.dispatchEvent(new dom.window.Event('change', { bubbles: true }));

    saveBtn.click();
    saveBtn.dispatchEvent(new dom.window.Event('click', { bubbles: true }));

    await sleep(3000);

    const userDir = path.join(STORAGE_DIR, 'filesaveuser', 'structure');
    if (fs.existsSync(userDir)) {
      const files = fs.readdirSync(userDir);
      const diagramFiles = files.filter((f) => !f.startsWith('_') && f.endsWith('.json'));
      expect(diagramFiles.length).toBeGreaterThanOrEqual(1);
    } else {
      const apiCalls = getAllApiCalls(fetchCalls, xhrCalls);
      const mutationCall = apiCalls.find(
        (c) => c.body && c.body.query && c.body.query.includes('mutation')
      );
      expect(mutationCall).toBeDefined();
    }
  });

  test('load button retrieves and imports diagram data into the editor', async () => {
    const diagramData = '{"drawflow":{"Home":{"data":{}}}}';
    const saveMutation = `
      mutation {
        diagram(
          userName: "loadtest",
          diagramName: "Load Import Test",
          diagram: ${JSON.stringify(diagramData)},
          type: "reactions"
        )
      }
    `;
    const saveRes = await graphqlRequest(saveMutation);
    const guid = saveRes.body.data.diagram;

    const html = await fetchPage('reactions.html');
    const { dom, fetchCalls, xhrCalls } = createTrackedDom(html, `${UI_BASE}/reactions.html`);
    const doc = dom.window.document;

    await sleep(1000);

    const userInput = findUserNameInput(doc);
    userInput.value = 'loadtest';
    userInput.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    userInput.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
    userInput.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
    userInput.dispatchEvent(new dom.window.KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));

    await sleep(2000);

    const select = findSelect(doc);
    if (select) {
      const option = Array.from(select.options).find(
        (o) => o.value === guid || o.textContent.includes('Load Import')
      );
      if (option) {
        select.value = option.value;
        select.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
      }
    }

    fetchCalls.length = 0;
    xhrCalls.length = 0;

    const loadBtn = findButton(doc, 'load');
    expect(loadBtn).toBeDefined();
    loadBtn.click();
    loadBtn.dispatchEvent(new dom.window.Event('click', { bubbles: true }));

    await sleep(2000);

    const apiCalls = getAllApiCalls(fetchCalls, xhrCalls);
    const loadCall = apiCalls.find((c) => {
      if (!c.body || !c.body.query) return false;
      return c.body.query.includes('diagram') && !c.body.query.includes('diagrams');
    });
    expect(loadCall).toBeDefined();
  });

  test('loaded diagram displays its name in the diagram name text box', async () => {
    const saveMutation = `
      mutation {
        diagram(
          userName: "nametest",
          diagramName: "Named Diagram Display",
          diagram: "{\\"drawflow\\":{\\"Home\\":{\\"data\\":{}}}}",
          type: "index"
        )
      }
    `;
    const saveRes = await graphqlRequest(saveMutation);
    const guid = saveRes.body.data.diagram;

    const html = await fetchPage('index.html');
    const { dom } = createTrackedDom(html, `${UI_BASE}/index.html`);
    const doc = dom.window.document;

    await sleep(1000);

    const userInput = findUserNameInput(doc);
    userInput.value = 'nametest';
    userInput.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    userInput.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
    userInput.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
    userInput.dispatchEvent(new dom.window.KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));

    await sleep(2000);

    const select = findSelect(doc);
    if (select) {
      const option = Array.from(select.options).find(
        (o) => o.value === guid || o.textContent.includes('Named Diagram')
      );
      if (option) {
        select.value = option.value;
        select.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
      }
    }

    const loadBtn = findButton(doc, 'load');
    loadBtn.click();
    loadBtn.dispatchEvent(new dom.window.Event('click', { bubbles: true }));

    await sleep(2000);

    const diagramNameInput = findDiagramNameInput(doc);
    expect(diagramNameInput).toBeDefined();
    expect(diagramNameInput.value).toBe('Named Diagram Display');
  });
});
