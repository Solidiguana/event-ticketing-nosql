// Q6 (operation 6). Cancel an order and return its tickets to sale.
// An order with a scanned ticket cannot be cancelled.
const orderNumber = "ORD-2026-0071842";
const session = db.getMongo().startSession();
session.withTransaction(() => {
  const sdb = session.getDatabase(db.getName());
  const order = sdb.orders.findOneAndUpdate(
    { orderNumber, $nor: [{ status: "cancelled" }, { "tickets.status": "used" }] },
    { $set: { status: "cancelled", "tickets.$[].status": "cancelled", "payment.refundedAt": new Date() } },
    { returnDocument: "after" }
  );
  if (!order) throw new Error("The order is already cancelled, or a ticket was used");
  for (const t of order.tickets) {
    sdb.events.updateOne({ _id: order.event._id, "tiers.code": t.tierCode }, { $inc: { "tiers.$.available": 1 } });
  }
}, { writeConcern: { w: "majority" } });
session.endSession();
print(EJSON.stringify(db.orders.findOne({ orderNumber }, { _id: 0, status: 1, "tickets.status": 1, "payment.refundedAt": 1 })));
