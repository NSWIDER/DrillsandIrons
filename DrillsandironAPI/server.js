const express = require('express');
const { ApolloServer } = require('@apollo/server');
const { startStandaloneServer } = require('@apollo/server/standalone');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const typeDefs = `#graphql
  type Diagram {
    guid: String!
    userName: String!
    diagramName: String!
    diagram: String!
    type: String!
  }

  type DiagramMetadata {
    guid: String!
    userName: String!
    diagramName: String!
    type: String!
  }

  type Query {
    diagram(guid: String!): Diagram
    diagrams(userName: String!, type: String!): [DiagramMetadata!]!
  }

  type Mutation {
    diagram(guid: String, userName: String!, diagramName: String!, diagram: String!, type: String!): String!
  }
`;

const resolvers = {
  Query: {
    diagram: (_, { guid }) => {
      const storageDir = path.join(__dirname, 'storage');
      
      if (!fs.existsSync(storageDir)) {
        return null;
      }
      
      for (const userName of fs.readdirSync(storageDir)) {
        const userDir = path.join(storageDir, userName);
        if (!fs.statSync(userDir).isDirectory()) continue;
        
        for (const type of fs.readdirSync(userDir)) {
          const typeDir = path.join(userDir, type);
          if (!fs.statSync(typeDir).isDirectory()) continue;
          
          const diagramPath = path.join(typeDir, `${guid}.json`);
          const metadataPath = path.join(typeDir, `_${guid}.json`);
          
          if (fs.existsSync(diagramPath) && fs.existsSync(metadataPath)) {
            const diagramData = JSON.parse(fs.readFileSync(diagramPath, 'utf8'));
            const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
            
            return {
              guid: metadata.guid,
              userName: metadata.userName,
              diagramName: metadata.diagramName,
              diagram: JSON.stringify(diagramData),
              type: metadata.type
            };
          }
        }
      }
      
      return null;
    },
    
    diagrams: (_, { userName, type }) => {
      const typeDir = path.join(__dirname, 'storage', userName, type);
      
      if (!fs.existsSync(typeDir)) {
        return [];
      }
      
      const files = fs.readdirSync(typeDir);
      const metadataFiles = files.filter(f => f.startsWith('_') && f.endsWith('.json'));
      
      return metadataFiles.map(file => {
        const metadata = JSON.parse(fs.readFileSync(path.join(typeDir, file), 'utf8'));
        return {
          guid: metadata.guid,
          userName: metadata.userName,
          diagramName: metadata.diagramName,
          type: metadata.type
        };
      });
    }
  },
  
  Mutation: {
    diagram: (_, { guid, userName, diagramName, diagram, type }) => {
      const resultGuid = guid || uuidv4();
      const typeDir = path.join(__dirname, 'storage', userName, type);
      
      fs.mkdirSync(typeDir, { recursive: true });
      
      const diagramPath = path.join(typeDir, `${resultGuid}.json`);
      const metadataPath = path.join(typeDir, `_${resultGuid}.json`);
      
      const diagramData = JSON.parse(diagram);
      fs.writeFileSync(diagramPath, JSON.stringify(diagramData, null, 2));
      
      const metadata = {
        guid: resultGuid,
        userName,
        diagramName,
        type
      };
      fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2));
      
      return resultGuid;
    }
  }
};

async function startServer() {
  const app = express();
  
  app.use(cors());
  app.use('/ui', express.static(path.join(__dirname, '..', 'DrillsandironUI')));
  
  const httpServer = require('http').createServer(app);
  
  const apolloServer = new ApolloServer({
    typeDefs,
    resolvers,
  });
  
  await apolloServer.start();
  
  app.use('/api', express.json({ limit: '50mb' }), async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    
    if (req.method === 'OPTIONS') {
      res.status(200).end();
      return;
    }
    
    const { query, variables } = req.body;
    
    try {
      const result = await apolloServer.executeOperation({
        query,
        variables
      });
      
      res.json(result.body.singleResult);
    } catch (error) {
      res.status(500).json({ errors: [{ message: error.message }] });
    }
  });
  
  httpServer.listen(8080, () => {
    console.log('Server running on http://localhost:8080');
    console.log('GraphQL API: http://localhost:8080/api');
    console.log('UI: http://localhost:8080/ui');
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
