# Event ticketing on MongoDB

A semester project for Advanced Databases (NoSQL): an online ticket service for concerts, theatre and sport in Kazakhstan.
The database has four collections: `venues`, `events` (with embedded ticket tiers), `customers` and `orders` (with embedded tickets).
All people, venues and events in the data are invented.

| Folder | Contents |
|---|---|
| `docs/a3/` | ERD and CRD from Assignment 3 |
| `docs/midterm/` | Midterm report, slides, UML diagrams, final CRD |
| `schema/` | collections with validators, inserts that must be rejected |
| `data/` | generator, generated JSON files, loading and checking scripts, `samples/` |
| `queries/midterm/` | `q01` to `q11`, one file per query |
| `app/` | Node.js application |

## Tools

| Tool | Version used | Needed for |
|---|---|---|
| MongoDB Community Server or Atlas | 9.0.9 | the database; it must be a **replica set**, because buying and cancelling use transactions |
| mongosh | 2.14.3 | schema, `insertMany`, queries |
| mongoimport (Database Tools) | 100.20.1 | loading customers and orders |
| Node.js | 24.20.0 (22.24 or later) | generator and application |

## Rebuild the database

Run every command from the project folder.

### 1. Start MongoDB as a replica set

An Atlas cluster already is a replica set, so with Atlas go to step 2.
For a local server, create an empty folder for the data and start `mongod` in its own terminal (on Windows it is usually in `C:\Program Files\MongoDB\Server\<version>\bin`):

```
mongod --replSet rs0 --port 27017 --bind_ip 127.0.0.1 --dbpath <empty folder>
```

Then, in a second terminal, once per new data folder:

```
mongosh --port 27017 --eval "rs.initiate({ _id: 'rs0', members: [{ _id: 0, host: '127.0.0.1:27017' }] })"
```

If port 27017 is already taken, use another port in both commands and in step 2.

### 2. Set the connection string

PowerShell:

```powershell
$env:MONGODB_URI = "mongodb://127.0.0.1:27017/ticketing?replicaSet=rs0"
```

In bash use `export MONGODB_URI="mongodb://127.0.0.1:27017/ticketing?replicaSet=rs0"`, and write `"$MONGODB_URI"` instead of `"$env:MONGODB_URI"` in the commands below.

### 3. Drop the old database and create the collections

The first command deletes the database `ticketing`.

```powershell
mongosh "$env:MONGODB_URI" --eval "db.dropDatabase()"
mongosh "$env:MONGODB_URI" --file schema/create_collections.js
```

### 4. Generate and load the data

The generator uses a fixed seed, so it always writes the same files. They are also in the repository.

```powershell
node data/generate.js
mongosh "$env:MONGODB_URI" --file data/load_with_insertmany.js
mongoimport --uri "$env:MONGODB_URI" --collection customers --file data/customers.json --jsonArray
mongoimport --uri "$env:MONGODB_URI" --collection orders --file data/orders.json --jsonArray
```

### 5. Check the result

```powershell
mongosh "$env:MONGODB_URI" --file data/check_data.js
mongosh "$env:MONGODB_URI" --file schema/rejected_inserts.js
```

Expected: 28 venues, 600 customers, 240 events, 2400 orders, and 0 on every line under "Problems".
All six inserts of the second script are rejected.

### 6. Run the queries

```powershell
mongosh "$env:MONGODB_URI" --file queries/midterm/q01_event_page.js
```

The other queries run the same way. Some of them change the data, and `q04`, `q06`, `q09` and `q10` show their full effect only once.
To start again, repeat steps 3 and 4.

| File | Operation | Main operators |
|---|---|---|
| `q01_event_page.js` | 1. Show an event page | `findOne`, projection |
| `q02_buy_tickets.js` | 2. Buy tickets | transaction, `$inc`, `insertOne` |
| `q03_search_events.js` | 3. Search events | `$in`, `$gt`, `$lte`, embedded field, sort, limit |
| `q04_scan_ticket.js` | 4. Scan a ticket | `$elemMatch`, `$set` |
| `q05_order_history.js` | 5. Show the order history | reference with a second query, `$ne` |
| `q06_cancel_order.js` | 6. Cancel an order | transaction, `$nor`, `$set`, `$inc` |
| `q07_sales_report.js` | 7. Show the sales report | aggregation |
| `q08_publish_series.js` | 8. Publish a series of dates | `insertMany` |
| `q09_rename_venue.js` | 9. Rename a venue and its copies | `updateOne`, `updateMany` |
| `q10_delete_draft.js` | 10. Delete a draft | `deleteOne` |
| `q11_low_price_search.js` | 3. Search with a price limit | `$and`, `$or`, `$not` |

### 7. Run the application

Copy `.env.example` to `.env`, check the connection string in it, and open the menu:

```powershell
npm install
npm run app
```

| Mode | What it can do (operation) |
|---|---|
| Customer | search events and buy tickets (1, 2, 3), see own orders (5), cancel an order (6) |
| Organizer | create an event or publish a draft (8), see own events, see the sales report (7), delete a draft (10) |

There are no passwords or access rights: the mode only decides which operations are offered.

One read and one write can also be run directly:

```powershell
npm run app -- event 6ae85a70e8b3f05d7c21a014
npm run app -- buy 6ae85a70e8b3f05d7c21a014 aigerim.sadykova@example.com PARTERRE=2 BALCONY=1
```

The first command reads an event page, the second one buys tickets in a transaction.
If PowerShell says that running scripts is disabled, type `npm.cmd` instead of `npm`.
The file `.env` is ignored by git and must not be committed.
