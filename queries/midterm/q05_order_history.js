// Q5 (operation 5). What are the last three orders of this customer that
// were not cancelled? The reference customerId is followed with a second query.
const customer = db.customers.findOne({ email: "aigerim.sadykova@example.com" }, { fullName: 1 });
db.orders.find(
  { customerId: customer._id, status: { $ne: "cancelled" } },
  { _id: 0, orderNumber: 1, "event.title": 1, "event.startsAt": 1, totalAmount: 1, "tickets.code": 1 }
).sort({ createdAt: -1 }).limit(3).forEach((o) => print(EJSON.stringify(o)));
