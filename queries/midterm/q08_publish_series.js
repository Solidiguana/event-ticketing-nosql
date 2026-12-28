// Q8 (operation 8). Publish the same play on three dates at once.
// The venue is read first, and its name, city and address are copied.
const v = db.venues.findOne({ city: "Astana", name: "Tulpar Theatre" });
const dates = ["2027-03-05T13:00:00Z", "2027-03-06T13:00:00Z", "2027-03-07T13:00:00Z"];
const result = db.events.insertMany(dates.map((d) => ({
  title: "Hamlet: Spring Series", category: "theatre", organizer: "Drama House",
  startsAt: new Date(d), endsAt: new Date(new Date(d).getTime() + 2.5 * 3600 * 1000),
  status: "published",
  venue: { _id: v._id, name: v.name, city: v.city, address: v.address },
  tiers: [
    { code: "PARTERRE", name: "Parterre", price: 9000, capacity: 150, available: 150 },
    { code: "BALCONY", name: "Balcony", price: 5000, capacity: 50, available: 50 }
  ]
})));
print("events published:", Object.keys(result.insertedIds).length);
