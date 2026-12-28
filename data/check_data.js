// Checks the loaded data. Every line under "Problems" must be 0.
// Run:  mongosh "<connection string>" --file data/check_data.js
print("Documents");
for (const c of ["venues", "customers", "events", "orders"]) print(`  ${c}: ${db[c].countDocuments()}`);

const count = (collection, pipeline) => (db[collection].aggregate([...pipeline, { $count: "n" }]).toArray()[0] || { n: 0 }).n;
const orphans = (from, localField) => [
  { $lookup: { from, localField, foreignField: "_id", as: "parent" } },
  { $match: { parent: { $size: 0 } } }
];
const withParent = (from, localField) => [
  { $lookup: { from, localField, foreignField: "_id", as: "parent" } },
  { $set: { parent: { $first: "$parent" } } }
];

print("Problems");
print("  orders without a customer:", count("orders", orphans("customers", "customerId")));
print("  orders without an event:", count("orders", orphans("events", "event._id")));
print("  events without a venue:", count("events", orphans("venues", "venue._id")));
print("  orders with an unknown tier:", count("orders", [
  ...withParent("events", "event._id"),
  { $match: { $expr: { $not: { $setIsSubset: ["$tickets.tierCode", "$parent.tiers.code"] } } } }
]));
print("  outdated event copies in orders:", count("orders", [
  ...withParent("events", "event._id"),
  { $match: { $expr: { $or: [{ $ne: ["$event.title", "$parent.title"] }, { $ne: ["$event.startsAt", "$parent.startsAt"] }] } } }
]));
print("  outdated venue copies in events:", count("events", [
  ...withParent("venues", "venue._id"),
  { $match: { $expr: { $or: [
    { $ne: ["$venue.name", "$parent.name"] }, { $ne: ["$venue.city", "$parent.city"] }, { $ne: ["$venue.address", "$parent.address"] }
  ] } } }
]));
// The Computed pattern: available must equal capacity minus the tickets sold.
print("  tiers with a wrong available count:", count("events", [
  { $unwind: "$tiers" },
  { $lookup: {
    from: "orders", let: { event: "$_id", tier: "$tiers.code" }, as: "sold",
    pipeline: [
      { $match: { status: "paid", $expr: { $eq: ["$event._id", "$$event"] } } },
      { $unwind: "$tickets" },
      { $match: { $expr: { $eq: ["$tickets.tierCode", "$$tier"] } } },
      { $count: "n" }
    ]
  } },
  { $match: { $expr: { $ne: ["$tiers.available", { $subtract: ["$tiers.capacity", { $ifNull: [{ $first: "$sold.n" }, 0] }] }] } } }
]));

print("Orders per month");
db.orders.aggregate([
  { $group: { _id: { $dateToString: { date: "$createdAt", format: "%Y-%m", timezone: "Asia/Almaty" } }, n: { $sum: 1 } } },
  { $sort: { _id: 1 } }
]).forEach((r) => print(`  ${r._id}: ${r.n}`));
const perEvent = db.orders.aggregate([{ $group: { _id: "$event._id", n: { $sum: 1 } } }, { $sort: { n: -1 } }]).toArray().map((r) => r.n);
print(`Orders per event: most ${perEvent[0]}, median ${perEvent[Math.floor(perEvent.length / 2)]}, least ${perEvent[perEvent.length - 1]}`);
