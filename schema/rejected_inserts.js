// Shows that the validators work: every insert below must be rejected.
// Run after the data is loaded. Nothing is written to the database.
const event = db.events.findOne({ title: "Winter Jazz Night", status: "published" });
const order = db.orders.findOne({ orderNumber: "ORD-2026-0071842" });
if (!event || !order) throw new Error("Load the data first");
delete event._id;
delete order._id;

function mustFail(label, collection, doc) {
  try {
    const id = db[collection].insertOne(doc).insertedId;
    db[collection].deleteOne({ _id: id });
    print(`NOT REJECTED: ${label}`);
  } catch (e) {
    print(`\n${label}\n  ${e.message} (code ${e.code})`);
    return e;
  }
}

// 1. The insert shown in the report: a negative price inside the tiers array.
const e1 = mustFail("Negative ticket price", "events", {
  ...event, tiers: [{ code: "VIP", name: "VIP", price: -500, capacity: 200, available: 200 }]
});
// The validator has two parts, $jsonSchema and $expr, so the details list the parts that failed.
const failed = e1.errInfo.details.clausesNotSatisfied.find((c) => c.details.operatorName === "$jsonSchema");
print(EJSON.stringify(failed.details.schemaRulesNotSatisfied, null, 2));

// 2-6. Other limits promised in Assignment 3.
mustFail("More tickets available than the capacity", "events", {
  ...event, tiers: [{ code: "VIP", name: "VIP", price: 500, capacity: 200, available: 201 }]
});
mustFail("Event ends before it starts", "events", { ...event, endsAt: new Date("2020-01-01") });
mustFail("Eleven tickets in one order", "orders", {
  ...order, orderNumber: "ORD-2026-9999999", totalAmount: 11000,
  tickets: Array.from({ length: 11 }, (_, i) => ({
    code: "TK-REJECT" + String(i).padStart(2, "0"), tierCode: "VIP", tierName: "VIP",
    price: 1000, attendeeName: "Test Guest", status: "valid"
  }))
});
mustFail("Total does not match the tickets", "orders", { ...order, orderNumber: "ORD-2026-9999999", totalAmount: 1 });
mustFail("Date stored as a string", "events", { ...event, startsAt: "2027-01-23T14:00:00Z" });
