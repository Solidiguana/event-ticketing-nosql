// Q2 (operation 2). Buy 2 Parterre tickets and 1 Balcony ticket, so that
// the order is never lost and no tier is oversold.
const customer = db.customers.findOne({ email: "aigerim.sadykova@example.com" });
const eventId = ObjectId("6ae85a70e8b3f05d7c21a014");
const newCode = () => "TK-" + require("crypto").randomBytes(4).toString("hex").toUpperCase();
const now = new Date();
let order;

const session = db.getMongo().startSession();
session.withTransaction(() => {
  const sdb = session.getDatabase(db.getName());
  const event = sdb.events.findOneAndUpdate(
    { _id: eventId, status: "published",
      tiers: { $all: [
        { $elemMatch: { code: "PARTERRE", available: { $gte: 2 } } },
        { $elemMatch: { code: "BALCONY", available: { $gte: 1 } } } ] } },
    { $inc: { "tiers.$[p].available": -2, "tiers.$[b].available": -1 } },
    { arrayFilters: [{ "p.code": "PARTERRE" }, { "b.code": "BALCONY" }], returnDocument: "after" }
  );
  if (!event) throw new Error("Not enough tickets");

  const ticket = (code, attendeeName) => {
    const tier = event.tiers.find((t) => t.code === code);
    return { code: newCode(), tierCode: code, tierName: tier.name, price: tier.price, attendeeName, status: "valid" };
  };
  const tickets = [ticket("PARTERRE", customer.fullName), ticket("PARTERRE", "Daniyar Omarov"), ticket("BALCONY", "Madina Omarova")];
  order = {
    orderNumber: `ORD-${now.getFullYear()}-${String(now.getTime()).slice(-7)}`,
    customerId: customer._id,
    event: { _id: event._id, title: event.title, startsAt: event.startsAt },
    status: "paid",
    totalAmount: tickets.reduce((sum, t) => sum + t.price, 0),
    payment: { method: "card", transactionId: `PAY-${now.getTime()}`, paidAt: now },
    tickets, createdAt: now
  };
  sdb.orders.insertOne(order);
}, { writeConcern: { w: "majority" } });
session.endSession();

print(`${order.orderNumber}: ${order.tickets.length} tickets, ${order.totalAmount} tenge`);
db.events.findOne({ _id: eventId }).tiers.forEach((t) => print(`  ${t.code}: ${t.available} left`));
