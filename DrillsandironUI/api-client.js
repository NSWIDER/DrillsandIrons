async function graphqlRequest(query, variables = {}) {
  const response = await fetch('http://localhost:8080/api', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query,
      variables
    })
  });
  
  const result = await response.json();
  
  if (result.errors) {
    throw new Error(result.errors[0].message);
  }
  
  return result.data;
}

async function loadDiagramsList(userName, pageName) {
  const query = `
    query GetDiagrams($userName: String!, $type: String!) {
      diagrams(userName: $userName, type: $type) {
        guid
        diagramName
      }
    }
  `;
  
  const data = await graphqlRequest(query, { userName, type: pageName });
  return data.diagrams;
}

async function loadDiagram(guid) {
  const query = `
    query GetDiagram($guid: String!) {
      diagram(guid: $guid) {
        guid
        diagramName
        diagram
      }
    }
  `;
  
  const data = await graphqlRequest(query, { guid });
  return data.diagram;
}

async function saveDiagram(guid, userName, diagramName, diagram, pageName) {
  const mutation = `
    mutation SaveDiagram($guid: String, $userName: String!, $diagramName: String!, $diagram: String!, $type: String!) {
      diagram(guid: $guid, userName: $userName, diagramName: $diagramName, diagram: $diagram, type: $type)
    }
  `;
  
  const data = await graphqlRequest(mutation, {
    guid: guid || null,
    userName,
    diagramName,
    diagram,
    type: pageName
  });
  
  return data.diagram;
}

let currentUserName = '';
let currentGuid = null;
let currentPageName = '';

async function onUserNameChange(userName, pageName, editor, diagramsSelectElement, diagramNameElement) {
  currentUserName = userName;
  currentPageName = pageName;
  currentGuid = null;
  
  diagramsSelectElement.innerHTML = '<option value="">-- Select a diagram --</option>';
  
  if (!userName.trim()) {
    editor.clear();
    diagramNameElement.value = 'New Diagram';
    return;
  }
  
  try {
    const diagrams = await loadDiagramsList(userName, pageName);
    
    diagrams.forEach(diagram => {
      const option = document.createElement('option');
      option.value = diagram.guid;
      option.textContent = diagram.diagramName;
      diagramsSelectElement.appendChild(option);
    });
  } catch (error) {
    console.error('Error loading diagrams:', error);
    alert('Failed to load diagrams: ' + error.message);
  }
}

async function onLoadDiagram(guid, editor, diagramNameElement) {
  if (!guid) return;
  
  try {
    const diagram = await loadDiagram(guid);
    
    if (diagram) {
      currentGuid = diagram.guid;
      diagramNameElement.value = diagram.diagramName;
      
      editor.clear();
      editor.import(JSON.parse(diagram.diagram));
    }
  } catch (error) {
    console.error('Error loading diagram:', error);
    alert('Failed to load diagram: ' + error.message);
  }
}

async function onSaveDiagram(editor, userNameElement, diagramNameElement, pageName) {
  const userName = userNameElement.value.trim();
  const diagramName = diagramNameElement.value.trim();
  
  if (!userName) {
    alert('Please enter your name first');
    return;
  }
  
  if (!diagramName) {
    alert('Please enter a diagram name');
    return;
  }
  
  try {
    const diagramData = editor.export();
    const diagramJson = JSON.stringify(diagramData);
    
    const guid = await saveDiagram(currentGuid, userName, diagramName, diagramJson, pageName);
    currentGuid = guid;
    
    alert('Diagram saved successfully!');
    
    await onUserNameChange(userName, pageName, editor, 
      document.getElementById('diagrams-list'), 
      document.getElementById('diagram-name'));
  } catch (error) {
    console.error('Error saving diagram:', error);
    alert('Failed to save diagram: ' + error.message);
  }
}

function onNewDiagram(editor, diagramNameElement) {
  currentGuid = null;
  diagramNameElement.value = 'New Diagram';
  editor.clear();
}
