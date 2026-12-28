const { ObjectId } = require("mongodb");

// Operation 1: everything the event page shows, from one document.
function getEventPage(db, eventId) {
  return db.collection("events").findOne(
    { _id: new ObjectId(eventId), status: "published" },
    { projection: { title: 1, description: 1, startsAt: 1, endsAt: 1, venue: 1, tiers: 1 } }
  );
}

// Operation 3: published events that have not started yet, soonest first.
function searchEvents(db, { city, category, text }) {
  const title = text && { title: { $regex: text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } };
  return db.collection("events").find(
    { status: "published", ...(city && { "venue.city": city }), ...(category && { category }), ...title, startsAt: { $gt: new Date() } },
    { projection: { title: 1, startsAt: 1, venue: 1, tiers: 1 } }
  ).sort({ startsAt: 1 }).limit(10).toArray();
}

function listVenues(db, city) {
  return db.collection("venues").find({ city }).sort({ name: 1 }).toArray();
}

// Operation 8: the event gets a copy of the venue's name, city and address.
async function createEvent(db, { venue, ...event }) {
  const doc = { ...event, venue: { _id: venue._id, name: venue.name, city: venue.city, address: venue.address } };
  await db.collection("events").insertOne(doc);
  return doc;
}

function listOrganizerEvents(db, organizer, status) {
  return db.collection("events").find({ organizer, ...(status && { status }) })
    .sort({ startsAt: -1 }).limit(10).toArray();
}

async function publishDraft(db, organizer, eventId) {
  const result = await db.collection("events").updateOne(
    { _id: eventId, organizer, status: "draft" }, { $set: { status: "published" } }
  );
  return result.modifiedCount === 1;
}

// Operation 10: the status in the filter protects published events.
async function deleteDraft(db, organizer, eventId) {
  const result = await db.collection("events").deleteOne({ _id: eventId, organizer, status: "draft" });
  return result.deletedCount === 1;
}

module.exports = { getEventPage, searchEvents, listVenues, createEvent, listOrganizerEvents, publishDraft, deleteDraft };
