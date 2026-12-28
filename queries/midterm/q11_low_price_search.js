// Q11 (operation 3). Which concerts or sport events in Almaty or Shymkent
// have no tier above 15,000 tenge and still have tickets? At most 5.
db.events.find(
  { $and: [
      { $or: [{ "venue.city": "Almaty" }, { "venue.city": "Shymkent" }] },
      { $or: [{ category: "concert" }, { category: "sport" }] }
    ],
    status: "published",
    startsAt: { $gt: ISODate("2026-12-28T06:00:00Z") },
    "tiers.price": { $not: { $gt: 15000 } },
    "tiers.available": { $gt: 0 } },
  { _id: 0, title: 1, startsAt: 1, "venue.city": 1, "tiers.price": 1 }
).sort({ startsAt: 1 }).limit(5).forEach((e) => print(EJSON.stringify(e)));
