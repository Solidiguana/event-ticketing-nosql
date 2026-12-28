// Q1 (operation 1). What does a customer see on the event page:
// the venue, the tiers, the prices and the tickets left?
const { tiers, ...event } = db.events.findOne(
  { _id: ObjectId("6ae85a70e8b3f05d7c21a014"), status: "published" },
  { _id: 0, title: 1, description: 1, startsAt: 1, endsAt: 1, venue: 1, tiers: 1 }
);
printjson(event);
console.table(tiers);
