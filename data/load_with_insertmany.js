// Loads venues and events with insertMany. Customers and orders are loaded
// with mongoimport (see README).
// Run from the project folder:
//   mongosh "<connection string>" --file data/load_with_insertmany.js
const fs = require("fs");
for (const name of ["venues", "events"]) {
  const docs = EJSON.parse(fs.readFileSync(`data/${name}.json`, "utf8"));
  const result = db[name].insertMany(docs);
  print(`${name}: inserted ${Object.keys(result.insertedIds).length}`);
}
