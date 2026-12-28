// Q10 (operation 10). Delete a draft that was never published.
// The status in the filter protects published events.
const draft = ObjectId("6b2b8f10e8b3f05d7c21a041");       // Spring Jazz Night
const published = ObjectId("6ae85a70e8b3f05d7c21a014");   // Winter Jazz Night
const removeDraft = (_id) => db.events.deleteOne({ _id, status: "draft" }).deletedCount;
print("draft deleted:          ", removeDraft(draft));
print("published event deleted:", removeDraft(published));
