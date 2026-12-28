// Q4 (operation 4). Can this ticket enter the hall? It is accepted only once.
const scan = (eventId, code) => db.orders.updateOne(
  { "event._id": eventId, tickets: { $elemMatch: { code, status: "valid" } } },
  { $set: { "tickets.$.status": "used", "tickets.$.usedAt": new Date() } }
).modifiedCount;

const tonight = ObjectId("6b0fd0f0e8b3f05d7c21a040");   // New Year Gala Concert
print("first scan, tickets accepted: ", scan(tonight, "TK-7Q2M9X4B"));
print("second scan, tickets accepted:", scan(tonight, "TK-7Q2M9X4B"));
