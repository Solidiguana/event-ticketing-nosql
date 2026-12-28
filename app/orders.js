const crypto = require("crypto");
const { ObjectId } = require("mongodb");

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const randomCode = (length) => Array.from({ length }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join("");

// Operation 2: reduce the remaining tickets and create the order in one transaction.
// wanted is an object such as { PARTERRE: 2, BALCONY: 1 }.
async function buyTickets(db, client, { eventId, email, wanted }) {
  const customer = await db.collection("customers").findOne({ email });
  if (!customer) throw new Error(`No customer with the email ${email}`);

  const tiers = Object.entries(wanted);
  const total = tiers.reduce((sum, [, n]) => sum + n, 0);
  if (tiers.some(([, n]) => !Number.isInteger(n) || n < 1) || total < 1 || total > 10) {
    throw new Error("An order holds from 1 to 10 tickets");
  }

  return client.withSession((session) => session.withTransaction(async () => {
    const event = await db.collection("events").findOneAndUpdate(
      { _id: new ObjectId(eventId), status: "published",
        tiers: { $all: tiers.map(([code, n]) => ({ $elemMatch: { code, available: { $gte: n } } })) } },
      { $inc: Object.fromEntries(tiers.map(([, n], i) => [`tiers.$[t${i}].available`, -n])) },
      { arrayFilters: tiers.map(([code], i) => ({ [`t${i}.code`]: code })), returnDocument: "after", session }
    );
    if (!event) throw new Error("The event is not on sale, or there are not enough tickets");

    const now = new Date();
    const tickets = tiers.flatMap(([code, n]) => {
      const tier = event.tiers.find((t) => t.code === code);
      return Array.from({ length: n }, () => ({
        code: `TK-${randomCode(8)}`, tierCode: code, tierName: tier.name, price: tier.price,
        attendeeName: customer.fullName, status: "valid"
      }));
    });
    const order = {
      orderNumber: `ORD-${now.getFullYear()}-${String(crypto.randomInt(10_000_000)).padStart(7, "0")}`,
      customerId: customer._id,
      event: { _id: event._id, title: event.title, startsAt: event.startsAt },
      status: "paid",
      totalAmount: tickets.reduce((sum, t) => sum + t.price, 0),
      payment: { method: "card", transactionId: `PAY-${randomCode(8)}`, paidAt: now },
      tickets,
      createdAt: now
    };
    await db.collection("orders").insertOne(order, { session });
    return order;
  }, { writeConcern: { w: "majority" } }));
}

// Operation 5: the latest orders of one customer.
function getOrderHistory(db, customerId) {
  return db.collection("orders").find({ customerId }).sort({ createdAt: -1 }).limit(10).toArray();
}

// Operation 6: cancel the order and return its tickets to sale in one transaction.
async function cancelOrder(db, client, { orderId, customerId }) {
  return client.withSession((session) => session.withTransaction(async () => {
    const order = await db.collection("orders").findOneAndUpdate(
      { _id: orderId, customerId, "event.startsAt": { $gt: new Date() },
        $nor: [{ status: "cancelled" }, { "tickets.status": "used" }] },
      { $set: { status: "cancelled", "tickets.$[].status": "cancelled", "payment.refundedAt": new Date() } },
      { returnDocument: "after", session }
    );
    if (!order) throw new Error("This order cannot be cancelled: it is already cancelled, a ticket was used, or the event has started");
    for (const ticket of order.tickets) {
      await db.collection("events").updateOne(
        { _id: order.event._id, "tiers.code": ticket.tierCode }, { $inc: { "tiers.$.available": 1 } }, { session }
      );
    }
    return order;
  }, { writeConcern: { w: "majority" } }));
}

// Operation 7: tickets sold and revenue by tier.
function getSalesReport(db, eventId) {
  return db.collection("orders").aggregate([
    { $match: { "event._id": eventId, status: "paid" } },
    { $unwind: "$tickets" },
    { $group: { _id: "$tickets.tierName", sold: { $sum: 1 }, revenue: { $sum: "$tickets.price" } } },
    { $sort: { revenue: -1 } }
  ]).toArray();
}

module.exports = { buyTickets, getOrderHistory, cancelOrder, getSalesReport };
