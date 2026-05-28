const http = require('http');
const { JSDOM } = require('jsdom');

const UI_BASE = 'http://localhost:8080/ui';

function fetchPage(pageName) {
  return new Promise((resolve, reject) => {
    http.get(`${UI_BASE}/${pageName}`, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => resolve(body));
    }).on('error', reject);
  });
}

const PAGES = ['index.html', 'structure.html', 'reactions.html'];

describe('UI Header Elements', () => {
  const pageDoms = {};

  beforeAll(async () => {
    for (const page of PAGES) {
      const html = await fetchPage(page);
      pageDoms[page] = new JSDOM(html);
    }
  });

  describe.each(PAGES)('Page: %s', (page) => {
    test('has a User Name text input', () => {
      const doc = pageDoms[page].window.document;
      const inputs = doc.querySelectorAll('input[type="text"], input:not([type])');
      const userNameInput = Array.from(inputs).find(input => {
        const id = (input.id || '').toLowerCase();
        const name = (input.name || '').toLowerCase();
        const placeholder = (input.placeholder || '').toLowerCase();
        const ariaLabel = (input.getAttribute('aria-label') || '').toLowerCase();
        return id.includes('user') || name.includes('user') || 
               placeholder.includes('user') || ariaLabel.includes('user');
      });
      expect(userNameInput).toBeDefined();
    });

    test('has a Diagram Name text input', () => {
      const doc = pageDoms[page].window.document;
      const inputs = doc.querySelectorAll('input[type="text"], input:not([type])');
      const diagramNameInput = Array.from(inputs).find(input => {
        const id = (input.id || '').toLowerCase();
        const name = (input.name || '').toLowerCase();
        const placeholder = (input.placeholder || '').toLowerCase();
        const ariaLabel = (input.getAttribute('aria-label') || '').toLowerCase();
        return id.includes('diagram') || name.includes('diagram') || 
               placeholder.includes('diagram') || ariaLabel.includes('diagram');
      });
      expect(diagramNameInput).toBeDefined();
    });

    test('has a dropdown/select for saved diagrams', () => {
      const doc = pageDoms[page].window.document;
      const selects = doc.querySelectorAll('select');
      const datalists = doc.querySelectorAll('datalist');
      expect(selects.length + datalists.length).toBeGreaterThanOrEqual(1);
    });

    test('has a Load button', () => {
      const doc = pageDoms[page].window.document;
      const buttons = doc.querySelectorAll('button, input[type="button"]');
      const loadButton = Array.from(buttons).find(btn => {
        const text = (btn.textContent || btn.value || '').toLowerCase();
        return text.includes('load');
      });
      expect(loadButton).toBeDefined();
    });

    test('has a Save button', () => {
      const doc = pageDoms[page].window.document;
      const buttons = doc.querySelectorAll('button, input[type="button"]');
      const saveButton = Array.from(buttons).find(btn => {
        const text = (btn.textContent || btn.value || '').toLowerCase();
        return text.includes('save');
      });
      expect(saveButton).toBeDefined();
    });

    test('has a New button', () => {
      const doc = pageDoms[page].window.document;
      const buttons = doc.querySelectorAll('button, input[type="button"]');
      const newButton = Array.from(buttons).find(btn => {
        const text = (btn.textContent || btn.value || '').toLowerCase();
        return text.includes('new');
      });
      expect(newButton).toBeDefined();
    });

    test('header controls are in the header/titlebar area', () => {
      const doc = pageDoms[page].window.document;
      const header = doc.querySelector('header, .header, .titlebar, [class*="header"], [class*="title-bar"], nav');
      expect(header).not.toBeNull();

      if (header) {
        const inputs = header.querySelectorAll('input[type="text"], input:not([type])');
        const selects = header.querySelectorAll('select, datalist');
        const buttons = header.querySelectorAll('button, input[type="button"]');
        expect(inputs.length).toBeGreaterThanOrEqual(1);
        expect(buttons.length).toBeGreaterThanOrEqual(1);
      }
    });
  });
});
