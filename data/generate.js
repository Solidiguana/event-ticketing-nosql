// Generates the data set as Extended JSON files in data/.
// Run:  node data/generate.js
// The random numbers start from a fixed seed, so every run gives the same files.
// All people, venues and events are invented.
const fs = require("fs");
const path = require("path");

// ---------- random helpers ----------
let state = 20261228;
function rnd() {                       // mulberry32
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (list) => list[int(0, list.length - 1)];
function weighted(items, weights) {
  let r = rnd() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < items.length; i++) if ((r -= weights[i]) < 0) return items[i];
  return items[items.length - 1];
}

const MIN = 60 * 1000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const at = (s) => new Date(s).getTime();
const NOW = at("2026-12-28T06:00:00Z");      // the moment the data set describes
const LAUNCH = at("2026-08-24T04:00:00Z");   // the service opened four months ago

const date = (ms) => ({ $date: new Date(Math.floor(ms / 1000) * 1000).toISOString().replace(".000Z", "Z") });
let counter = 0x21b000;
const oid = (ms) => ({ $oid: Math.floor(ms / 1000).toString(16).padStart(8, "0") + "e8b3f05d7c" + (counter++).toString(16) });

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const usedCodes = new Set(["TK-8F3K2M9Q", "TK-4X7P1W6D", "TK-2R9H5C8N", "TK-7Q2M9X4B", "TK-5H8T3W6K"]);
function ticketCode() {
  let code;
  do code = "TK-" + Array.from({ length: 8 }, () => ALPHABET[int(0, 31)]).join(""); while (usedCodes.has(code));
  usedCodes.add(code);
  return code;
}

// ---------- venues ----------
const venues = [{
  _id: { $oid: "6a869b64e8b3f05d7c21a001" }, name: "Esil Concert Hall", city: "Astana",
  address: "10 Turan Avenue", type: "concert_hall", capacity: 3000
}];
const venueNames = {
  concert_hall: ["Dala Concert Hall", "Samal Music Hall", "Altyn Hall"],
  theatre: ["Tulpar Theatre", "Zhuldyz Drama Theatre", "Small Stage Theatre"],
  arena: ["Barys Ice Arena", "Sunkar Arena"],
  stadium: ["Central City Stadium"]
};
const capacities = { concert_hall: [600, 3000], theatre: [200, 900], arena: [4000, 12000], stadium: [18000, 30000] };
const streets = ["Abay Avenue", "Satpayev Street", "Dostyk Avenue", "Kunayev Street", "Tole Bi Street", "Respublika Avenue"];
for (const city of ["Astana", "Almaty", "Shymkent"]) {
  for (const [type, names] of Object.entries(venueNames)) {
    for (const name of names) {
      const [lo, hi] = capacities[type];
      venues.push({
        _id: oid(LAUNCH - int(1, 5) * DAY), name, city, address: `${int(1, 120)} ${pick(streets)}`,
        type, capacity: Math.round(int(lo, hi) / 50) * 50
      });
    }
  }
}

// ---------- events ----------
const titles = {
  concert: ["Winter Jazz", "Steppe Rock", "Symphony No. 5", "Dombra and Strings", "Acoustic Evening", "Indie Weekend",
    "Piano Classics", "Film Music Live", "Folk Heritage", "Electronic Lights", "Chamber Music Hour", "Voices of Almaty"],
  theatre: ["The Seagull", "Hamlet", "Kozy Korpesh and Bayan Sulu", "The Cherry Orchard", "Romeo and Juliet",
    "The Government Inspector", "Abai", "A Midsummer Night's Dream"],
  sport: ["Ice Hockey: Capital Derby", "Futsal Cup", "Boxing Night", "Basketball League Match", "Football: City Derby",
    "Volleyball Super Cup", "Judo Open"]
};
const suffixes = {
  concert: ["", " Live", ": Season Opening", ": Special Guests", ": Second Show"],
  theatre: ["", ": Premiere", ": Evening Performance", ": Matinee"],
  sport: ["", ": Quarter-final", ": Semi-final", ": Final"]
};
const organizers = ["Steppe Live", "Nomad Events", "City Stage", "Altyn Production", "Arena Group", "Drama House", "Qala Concerts"];
const venueTypes = { concert: ["concert_hall", "arena"], theatre: ["theatre"], sport: ["arena", "stadium"] };
const tierSets = [
  [["PARTERRE", "Parterre", 0.45, 1], ["BALCONY", "Balcony", 0.55, 0.55]],
  [["VIP", "VIP", 0.08, 2.4], ["PARTERRE", "Parterre", 0.42, 1], ["BALCONY", "Balcony", 0.5, 0.55]],
  [["VIP", "VIP", 0.06, 2.4], ["PARTERRE", "Parterre", 0.4, 1], ["BALCONY", "Balcony", 0.44, 0.55], ["STUDENT", "Student", 0.1, 0.35]],
  [["VIP", "VIP", 0.05, 2.6], ["FANZONE", "Fan zone", 0.25, 1.2], ["PARTERRE", "Parterre", 0.3, 1], ["BALCONY", "Balcony", 0.3, 0.55], ["STUDENT", "Student", 0.1, 0.35]]
];
const basePrices = { concert: [8000, 26000], theatre: [5000, 15000], sport: [3000, 14000] };
const venueCopy = (v) => ({ _id: v._id, name: v.name, city: v.city, address: v.address });

const events = [];
const meta = new Map();   // event -> publication time, popularity, tickets sold per tier
function addEvent(doc, published, popularity) {
  events.push(doc);
  meta.set(doc, { published, popularity, sold: {} });
  return doc;
}

const esil = venues[0];
const jazz = addEvent({
  _id: { $oid: "6ae85a70e8b3f05d7c21a014" }, title: "Winter Jazz Night", category: "concert",
  description: "An evening of live jazz with three bands from Astana and Almaty. Doors open one hour before the start.",
  organizer: "Steppe Live", startsAt: date(at("2027-01-23T14:00:00Z")), endsAt: date(at("2027-01-23T17:00:00Z")),
  status: "published", venue: venueCopy(esil),
  tiers: [
    { code: "VIP", name: "VIP", price: 45000, capacity: 200, available: 200 },
    { code: "PARTERRE", name: "Parterre", price: 25000, capacity: 1300, available: 1300 },
    { code: "BALCONY", name: "Balcony", price: 12000, capacity: 1500, available: 1500 }
  ]
}, at("2026-11-02T06:00:00Z"), 1);

const gala = addEvent({
  _id: { $oid: "6b0fd0f0e8b3f05d7c21a040" }, title: "New Year Gala Concert", category: "concert",
  description: "The last concert of the year, with a symphony orchestra and guest singers.",
  organizer: "Steppe Live", startsAt: date(at("2026-12-28T14:00:00Z")), endsAt: date(at("2026-12-28T16:30:00Z")),
  status: "published", venue: venueCopy(esil),
  tiers: [
    { code: "PARTERRE", name: "Parterre", price: 20000, capacity: 1400, available: 1400 },
    { code: "BALCONY", name: "Balcony", price: 10000, capacity: 1600, available: 1600 }
  ]
}, at("2026-12-02T05:00:00Z"), 0.5);

addEvent({
  _id: { $oid: "6b2b8f10e8b3f05d7c21a041" }, title: "Spring Jazz Night", category: "concert",
  organizer: "Steppe Live", startsAt: date(at("2027-04-10T13:00:00Z")), endsAt: date(at("2027-04-10T16:00:00Z")),
  status: "draft", venue: venueCopy(esil),
  tiers: [{ code: "PARTERRE", name: "Parterre", price: 22000, capacity: 1500, available: 1500 }]
}, null, 0);

while (events.length < 240) {
  const category = weighted(["concert", "theatre", "sport"], [5, 3, 2]);
  const venue = pick(venues.filter((v) => venueTypes[category].includes(v.type)));
  const day = LAUNCH + int(12, 215) * DAY;
  const startsAt = Math.floor(day / DAY) * DAY + pick([7, 12, 13, 14, 14, 15]) * HOUR;
  const published = Math.max(LAUNCH + int(0, 72) * HOUR, startsAt - int(25, 80) * DAY - int(0, 9) * HOUR);
  const future = startsAt > NOW;
  if (published > NOW - 2 * DAY) continue;
  const status = future ? weighted(["published", "draft", "cancelled"], [90, 7, 3]) : weighted(["published", "cancelled"], [96, 4]);
  const base = int(basePrices[category][0] / 500, basePrices[category][1] / 500) * 500;
  const doc = {
    _id: oid(published), title: pick(titles[category]) + pick(suffixes[category]), category,
    organizer: pick(organizers), startsAt: date(startsAt), endsAt: date(startsAt + int(3, 7) * 30 * MIN),
    status, venue: venueCopy(venue),
    tiers: pick(tierSets).map(([code, name, share, factor]) => {
      const capacity = Math.max(10, Math.round(venue.capacity * share));
      return { code, name, price: Math.round(base * factor / 500) * 500, capacity, available: capacity };
    })
  };
  if (rnd() < 0.7) doc.description = `${doc.title} at ${venue.name}, ${venue.city}. Organized by ${doc.organizer}.`;
  addEvent(doc, status === "draft" ? null : published, 0);
}
// A few events are very popular and most are not (Zipf-like weights).
events.filter((e) => e.status !== "draft" && e !== jazz && e !== gala)
  .map((e) => [rnd(), e]).sort((a, b) => a[0] - b[0])
  .forEach(([, e], i) => { meta.get(e).popularity = 1 / Math.pow(i + 2, 0.8); });

// ---------- customers ----------
const firstNames = ["Aigerim", "Daniyar", "Madina", "Arman", "Dana", "Yerlan", "Aliya", "Timur", "Saule", "Nurlan", "Kamila",
  "Ruslan", "Zarina", "Askar", "Asel", "Bolat", "Inkar", "Sanzhar", "Tomiris", "Alikhan", "Elena", "Sergey", "Olga", "Viktor"];
const lastNames = ["Akhmet", "Serik", "Nurgali", "Kenes", "Bekov", "Zhaksy", "Tulegen", "Kassym", "Ospan", "Amir", "Sadyk",
  "Omar", "Ibragim", "Dauren", "Kim", "Lee", "Petrenko", "Volkov", "Yesen", "Rakhim"];
const personName = () => `${pick(firstNames)} ${pick(lastNames)}`;
const customers = [];
for (let i = 0; i < 600; i++) {
  const fullName = i === 0 ? "Aigerim Sadykova" : personName();
  customers.push({
    fullName,
    email: i === 0 ? "aigerim.sadykova@example.com" : `${fullName.toLowerCase().replace(" ", ".")}${i}@example.com`,
    phone: i === 0 ? "+77015550142" : "+7701555" + String(1000 + i),
    city: weighted(["Astana", "Almaty", "Shymkent", null], [40, 35, 15, 10]),
    firstOrder: Infinity
  });
}
customers[0].city = "Astana";
const AIGERIM_JOINED = at("2026-10-04T08:12:30Z");
const customerWeights = customers.map((_, i) => 1 / Math.pow(i + 3, 0.45));

// ---------- orders ----------
const orders = [];
function addOrder(customer, event, createdAt, wanted) {
  const { sold } = meta.get(event);
  const tickets = [];
  for (const [code, count, codes] of wanted) {
    const tier = event.tiers.find((t) => t.code === code);
    const free = tier.capacity - (sold[code] || 0);
    if (free < count) return null;
  }
  for (const [code, count, codes] of wanted) {
    const tier = event.tiers.find((t) => t.code === code);
    sold[code] = (sold[code] || 0) + count;
    for (let i = 0; i < count; i++) {
      tickets.push({
        code: codes ? codes[i] : ticketCode(), tierCode: tier.code, tierName: tier.name, price: tier.price,
        attendeeName: tickets.length === 0 ? customer.fullName : personName(), status: "valid"
      });
    }
  }
  customer.firstOrder = Math.min(customer.firstOrder, createdAt);
  const order = {
    created: createdAt, customer, event, tickets,
    method: weighted(["card", "qr"], [55, 45]), transactionId: "PAY-" + Math.floor(rnd() * 0xffffffff).toString(16).toUpperCase().padStart(8, "0")
  };
  orders.push(order);
  return order;
}

// The sample order of Assignment 3 and an order for the event of the evening.
const sample = addOrder(customers[0], jazz, at("2026-12-20T13:41:07Z"),
  [["PARTERRE", 2, ["TK-8F3K2M9Q", "TK-4X7P1W6D"]], ["BALCONY", 1, ["TK-2R9H5C8N"]]]);
sample.fixedId = "6b27daf3e8b3f05d7c21a033";
sample.transactionId = "PAY-9F42C7D1";
sample.method = "card";
sample.tickets[1].attendeeName = "Daniyar Omarov";
sample.tickets[2].attendeeName = "Madina Omarova";
const tonight = addOrder(customers[1], gala, at("2026-12-10T09:20:00Z"), [["PARTERRE", 2, ["TK-7Q2M9X4B", "TK-5H8T3W6K"]]]);

const onSale = events.filter((e) => meta.get(e).published !== null);
const popularity = onSale.map((e) => meta.get(e).popularity);
while (orders.length < 2400) {
  const event = weighted(onSale, popularity);
  const { published } = meta.get(event);
  const end = Math.min(NOW - HOUR, at(event.startsAt.$date) - 2 * HOUR);
  // Sales are fastest right after publication, and people buy in the daytime.
  let created = published + Math.pow(rnd(), 2.2) * (end - published);
  created = Math.floor(created / DAY) * DAY + int(3, 17) * HOUR + int(0, 3599) * 1000;
  if (created < published || created > end) continue;
  const customer = weighted(customers, customerWeights);
  if (customer === customers[0] && created < AIGERIM_JOINED + HOUR) continue;
  const count = weighted([1, 2, 3, 4, 5, 6, 8, 10], [24, 42, 13, 12, 4, 3, 1.2, 0.8]);
  const tier = weighted(event.tiers, event.tiers.map((t) => t.capacity));
  addOrder(customer, event, created, [[tier.code, count]]);
}
orders.sort((a, b) => a.created - b.created);

// Customers register shortly before their first order.
for (const c of customers) {
  const joined = c === customers[0] ? AIGERIM_JOINED
    : c.firstOrder === Infinity ? LAUNCH + int(1, 120) * DAY + int(0, 600) * MIN
    : Math.max(LAUNCH - 3 * DAY, c.firstOrder - Math.floor(Math.pow(rnd(), 3) * 20 * DAY) - 10 * MIN);
  c.joined = joined;
  c._id = c === customers[0] ? { $oid: "6ac20a6ee8b3f05d7c21a02f" } : oid(joined);
}

const samplePosition = orders.indexOf(sample);
const orderDocs = orders.map((o, i) => {
  const number = i <= samplePosition ? Math.round(71842 * (i + 1) / (samplePosition + 1)) : 71842 + (i - samplePosition) * 31;
  const start = at(o.event.startsAt.$date);
  const cancelled = o.event.status === "cancelled" || (o !== sample && o !== tonight && rnd() < 0.03);
  const payment = { method: o.method, transactionId: o.transactionId, paidAt: date(o.created) };
  if (cancelled) {
    const latest = Math.min(NOW - 10 * MIN, start - HOUR);
    payment.refundedAt = date(o.created + (0.05 + 0.9 * rnd()) * Math.max(latest - o.created, 5 * MIN));
  }
  for (const t of o.tickets) {
    if (cancelled) {
      t.status = "cancelled";
      meta.get(o.event).sold[t.tierCode] -= 1;      // the seat is on sale again
    } else if (start < NOW && rnd() < 0.93) {
      t.status = "used";
      t.usedAt = date(start - int(-15, 50) * MIN);
    }
  }
  return {
    _id: o.fixedId ? { $oid: o.fixedId } : oid(o.created),
    orderNumber: "ORD-2026-" + String(number).padStart(7, "0"),
    customerId: o.customer._id,
    event: { _id: o.event._id, title: o.event.title, startsAt: o.event.startsAt },
    status: cancelled ? "cancelled" : "paid",
    totalAmount: o.tickets.reduce((s, t) => s + t.price, 0),
    payment, tickets: o.tickets, createdAt: date(o.created)
  };
});
for (const e of events) for (const t of e.tiers) t.available = t.capacity - (meta.get(e).sold[t.code] || 0);

const customerDocs = customers.map(({ _id, fullName, email, phone, city, joined }) =>
  ({ _id, fullName, email, phone, ...(city && { city }), createdAt: date(joined) }));

// ---------- files ----------
for (const [name, docs] of Object.entries({ venues, customers: customerDocs, events, orders: orderDocs })) {
  fs.writeFileSync(path.join(__dirname, `${name}.json`), "[\n" + docs.map((d) => JSON.stringify(d)).join(",\n") + "\n]\n");
  console.log(`${name}.json: ${docs.length} documents`);
}
