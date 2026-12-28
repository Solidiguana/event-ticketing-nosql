// Q7 (operation 7). How many tickets of each tier did the organizer sell
// for this event, and what is the revenue?
db.orders.aggregate([
  { $match: { "event._id": ObjectId("6ae85a70e8b3f05d7c21a014"), status: "paid" } },
  { $unwind: "$tickets" },
  { $group: { _id: "$tickets.tierName", sold: { $sum: 1 }, revenue: { $sum: "$tickets.price" } } },
  { $sort: { revenue: -1 } }
]).forEach((r) => print(EJSON.stringify(r)));
