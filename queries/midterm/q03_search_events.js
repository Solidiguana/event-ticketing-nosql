// Q3 (operation 3). Which concerts and theatre plays in Astana can I still
// visit until the end of January 2027? Soonest first, at most 5.
db.events.find(
  { status: "published",
    "venue.city": "Astana",
    category: { $in: ["concert", "theatre"] },
    startsAt: { $gt: ISODate("2026-12-28T06:00:00Z"), $lte: ISODate("2027-01-31T18:59:59Z") } },
  { _id: 0, title: 1, category: 1, startsAt: 1, "venue.name": 1 }
).sort({ startsAt: 1 }).limit(5).forEach((e) => print(EJSON.stringify(e)));
