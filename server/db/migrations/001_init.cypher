// Grafo della conoscenza: documenti, entità e loro proiezione.
CREATE CONSTRAINT entity_key IF NOT EXISTS FOR (e:Entity) REQUIRE e.key IS UNIQUE;
CREATE CONSTRAINT document_id IF NOT EXISTS FOR (d:Document) REQUIRE d.id IS UNIQUE;
CREATE CONSTRAINT meta_id IF NOT EXISTS FOR (m:Meta) REQUIRE m.id IS UNIQUE;
CREATE INDEX entity_merged_into IF NOT EXISTS FOR (e:Entity) ON (e.mergedInto);
CREATE INDEX relates_doc IF NOT EXISTS FOR ()-[r:RELATES]-() ON (r.doc);
MERGE (m:Meta {id: 'engbrain'}) ON CREATE SET m.rev = 0;
