// Creates the four collections with strict validators and the unique indexes.
// Run:  mongosh "<connection string>" --file schema/create_collections.js
// Safe to run again: an existing collection only gets its validator updated.

// A list of codes must not contain the same code twice.
const noDuplicates = (path) => ({
  $eq: [{ $size: path }, { $size: { $setUnion: [path, []] } }]
});

// The $expr rules read arrays, so they are skipped when the field is not an
// array. In that case $jsonSchema has already rejected the document.
const ifArray = (path, rule) => ({ $cond: [{ $isArray: path }, rule, true] });

const validators = {
  venues: {
    $jsonSchema: {
      bsonType: "object",
      required: ["name", "city", "address", "type", "capacity"],
      properties: {
        name: { bsonType: "string", minLength: 2, maxLength: 100 },
        city: { bsonType: "string", minLength: 2, maxLength: 50 },
        address: { bsonType: "string", minLength: 5, maxLength: 200 },
        type: { enum: ["concert_hall", "theatre", "stadium", "arena"] },
        capacity: { bsonType: "int", minimum: 20, maximum: 30000 }
      }
    }
  },

  customers: {
    $jsonSchema: {
      bsonType: "object",
      required: ["fullName", "email", "phone", "createdAt"],
      properties: {
        fullName: { bsonType: "string", minLength: 2, maxLength: 100 },
        email: { bsonType: "string", pattern: "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$" },
        phone: { bsonType: "string", pattern: "^\\+7[0-9]{10}$" },
        city: { bsonType: "string", minLength: 2, maxLength: 50 },
        createdAt: { bsonType: "date" }
      }
    }
  },

  events: {
    $jsonSchema: {
      bsonType: "object",
      required: ["title", "category", "organizer", "startsAt", "endsAt", "status", "venue", "tiers"],
      properties: {
        title: { bsonType: "string", minLength: 3, maxLength: 150 },
        category: { enum: ["concert", "theatre", "sport"] },
        description: { bsonType: "string", maxLength: 2000 },
        organizer: { bsonType: "string", minLength: 2, maxLength: 100 },
        startsAt: { bsonType: "date" },
        endsAt: { bsonType: "date" },
        status: { enum: ["draft", "published", "cancelled"] },
        venue: {
          bsonType: "object",
          required: ["_id", "name", "city", "address"],
          properties: {
            _id: { bsonType: "objectId" },
            name: { bsonType: "string", minLength: 2, maxLength: 100 },
            city: { bsonType: "string", minLength: 2, maxLength: 50 },
            address: { bsonType: "string", minLength: 5, maxLength: 200 }
          }
        },
        tiers: {
          bsonType: "array",
          minItems: 1,
          maxItems: 10,
          items: {
            bsonType: "object",
            required: ["code", "name", "price", "capacity", "available"],
            properties: {
              code: { bsonType: "string", minLength: 1 },
              name: { bsonType: "string", minLength: 1 },
              price: { bsonType: "int", minimum: 0, maximum: 1000000 },
              capacity: { bsonType: "int", minimum: 1, maximum: 30000 },
              available: { bsonType: "int", minimum: 0 }
            }
          }
        }
      }
    },
    $expr: {
      $and: [
        { $gt: ["$endsAt", "$startsAt"] },
        ifArray("$tiers", noDuplicates("$tiers.code")),
        ifArray("$tiers", {
          $allElementsTrue: {
            $map: { input: "$tiers", as: "t", in: { $lte: ["$$t.available", "$$t.capacity"] } }
          }
        })
      ]
    }
  },

  orders: {
    $jsonSchema: {
      bsonType: "object",
      required: ["orderNumber", "customerId", "event", "status", "totalAmount", "payment", "tickets", "createdAt"],
      properties: {
        orderNumber: { bsonType: "string", pattern: "^ORD-[0-9]{4}-[0-9]{7}$" },
        customerId: { bsonType: "objectId" },
        event: {
          bsonType: "object",
          required: ["_id", "title", "startsAt"],
          properties: {
            _id: { bsonType: "objectId" },
            title: { bsonType: "string", minLength: 3, maxLength: 150 },
            startsAt: { bsonType: "date" }
          }
        },
        status: { enum: ["paid", "cancelled"] },
        totalAmount: { bsonType: "int", minimum: 0 },
        payment: {
          bsonType: "object",
          required: ["method", "transactionId", "paidAt"],
          properties: {
            method: { enum: ["card", "qr"] },
            transactionId: { bsonType: "string", minLength: 1 },
            paidAt: { bsonType: "date" },
            refundedAt: { bsonType: "date" }
          }
        },
        tickets: {
          bsonType: "array",
          minItems: 1,
          maxItems: 10,
          items: {
            bsonType: "object",
            required: ["code", "tierCode", "tierName", "price", "attendeeName", "status"],
            properties: {
              code: { bsonType: "string", pattern: "^TK-[A-Z0-9]{8}$" },
              tierCode: { bsonType: "string", minLength: 1 },
              tierName: { bsonType: "string", minLength: 1 },
              price: { bsonType: "int", minimum: 0, maximum: 1000000 },
              attendeeName: { bsonType: "string", minLength: 2, maxLength: 100 },
              status: { enum: ["valid", "used", "cancelled"] },
              usedAt: { bsonType: "date" }
            }
          }
        },
        createdAt: { bsonType: "date" }
      }
    },
    $expr: {
      $and: [
        // the total is the sum of the ticket prices
        ifArray("$tickets", { $eq: ["$totalAmount", { $sum: "$tickets.price" }] }),
        ifArray("$tickets", noDuplicates("$tickets.code")),
        // usedAt is present on scanned tickets and only on them
        ifArray("$tickets", {
          $allElementsTrue: {
            $map: {
              input: "$tickets",
              as: "t",
              in: { $eq: [{ $eq: ["$$t.status", "used"] }, { $eq: [{ $type: "$$t.usedAt" }, "date"] }] }
            }
          }
        }),
        // only a cancelled order can have a refund date
        { $or: [{ $eq: ["$status", "cancelled"] }, { $eq: [{ $type: "$payment.refundedAt" }, "missing"] }] }
      ]
    }
  }
};

const existing = db.getCollectionNames();
for (const [name, validator] of Object.entries(validators)) {
  const options = { validator, validationLevel: "strict", validationAction: "error" };
  if (existing.includes(name)) {
    db.runCommand({ collMod: name, ...options });
    print(`${name}: validator updated`);
  } else {
    db.createCollection(name, options);
    print(`${name}: created`);
  }
}

// Uniqueness cannot be written in a validator, because a validator sees one
// document at a time. The indexes for speed are added in the Endterm.
db.venues.createIndex({ city: 1, name: 1 }, { unique: true });
db.customers.createIndex({ email: 1 }, { unique: true });
db.orders.createIndex({ orderNumber: 1 }, { unique: true });
db.orders.createIndex({ "tickets.code": 1 }, { unique: true });
print("unique indexes: ready");
