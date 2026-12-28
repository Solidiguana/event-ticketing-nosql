// Q9 (operation 9). Rename a venue and update the copy of its name in every
// event. Both steps can be repeated safely if the second one fails.
const venueId = ObjectId("6a869b64e8b3f05d7c21a001");
const newName = "Esil Grand Hall";
const step1 = db.venues.updateOne({ _id: venueId }, { $set: { name: newName } });
const step2 = db.events.updateMany(
  { "venue._id": venueId, "venue.name": { $ne: newName } },
  { $set: { "venue.name": newName } }
);
print("venues updated:", step1.modifiedCount, "| events updated:", step2.modifiedCount);
print("events with the old name:", db.events.countDocuments({ "venue._id": venueId, "venue.name": { $ne: newName } }));
