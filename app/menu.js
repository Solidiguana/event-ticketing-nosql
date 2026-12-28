// Text menu with two modes: customer and organizer. There are no passwords or
// access rights here: the mode only decides which operations are offered.
const readline = require("readline");
const events = require("./events");
const orders = require("./orders");

const CITIES = ["Astana", "Almaty", "Shymkent"];
const CATEGORIES = ["concert", "theatre", "sport"];
const ZONE = "Asia/Almaty";   // dates are stored in UTC and shown in local time

class Closed extends Error {}
let lines;

async function ask(question) {
  process.stdout.write(question);
  const { value, done } = await lines.next();
  if (done) throw new Closed();
  return value.trim();
}

// Shows a numbered list and returns the chosen element, or null for "back".
async function choose(title, items, label = (x) => x, zero = "Back") {
  if (items.length === 0) {
    console.log("Nothing found.");
    return null;
  }
  console.log(`\n${title}`);
  items.forEach((item, i) => console.log(`  ${i + 1}. ${label(item)}`));
  console.log(`  0. ${zero}`);
  for (;;) {
    const answer = await ask("> ");
    if (answer === "0") return null;
    const item = /^\d+$/.test(answer) && items[Number(answer) - 1];
    if (item) return item;
    console.log(`Enter a number from 0 to ${items.length}.`);
  }
}

async function askNumber(question) {
  for (;;) {
    const answer = await ask(question);
    if (/^-?\d+$/.test(answer)) return Number(answer);
    console.log("Enter a whole number.");
  }
}

async function askDate(question) {
  for (;;) {
    const answer = await ask(question);
    const date = new Date(`${answer.replace(" ", "T")}:00+05:00`);
    if (/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(answer) && !isNaN(date)) return date;
    console.log("Use the format 2027-02-20 19:00.");
  }
}

const when = (date) => date.toLocaleString("en-GB", { timeZone: ZONE, dateStyle: "medium", timeStyle: "short" });
const money = (n) => `${n.toLocaleString("en-US")} tenge`;
const eventLine = (e) => `${e.title}, ${when(e.startsAt)}, ${e.venue.name}, ${e.venue.city}`;

function showTiers(tiers) {
  console.table(tiers.map(({ code, name, price, capacity, available }) => ({ code, name, price, capacity, available })));
}

// Collects the names of the fields and rules that a validator reported.
function validationProblems(node, field = "", found = []) {
  if (Array.isArray(node)) node.forEach((n) => validationProblems(n, field, found));
  else if (node && typeof node === "object") {
    const name = node.propertyName ? (field ? `${field}.${node.propertyName}` : node.propertyName) : field;
    if (node.operatorName === "$expr") found.push("a rule between fields ($expr)");
    else if (node.specifiedAs && name) found.push(`${name}: ${JSON.stringify(node.specifiedAs)}`);
    else ["clausesNotSatisfied", "schemaRulesNotSatisfied", "propertiesNotSatisfied", "details"]
      .forEach((key) => validationProblems(node[key], name, found));
  }
  return found;
}

// An error ends the current action, not the program.
async function attempt(action) {
  try {
    await action();
  } catch (error) {
    if (error instanceof Closed) throw error;
    if (error.code === 121) {
      console.log("MongoDB rejected the document. Broken rules:");
      validationProblems(error.errInfo?.details).forEach((p) => console.log(`  ${p}`));
    } else {
      console.log(`Error: ${error.message}`);
    }
  }
}

async function runActions(title, actions, zero) {
  for (;;) {
    const action = await choose(title, actions, ([name]) => name, zero);
    if (!action) return;
    await attempt(action[1]);
  }
}

// ---------- customer ----------
async function customerMode(db, client) {
  const email = (await ask("Your email (Enter for aigerim.sadykova@example.com): ")) || "aigerim.sadykova@example.com";
  const customer = await db.collection("customers").findOne({ email });
  if (!customer) return console.log(`No customer with the email ${email}.`);

  const searchAndBuy = async () => {
    const city = await choose("City", CITIES);
    if (!city) return;
    const category = await choose("Category", CATEGORIES);
    if (!category) return;
    const text = await ask("Part of the title (Enter for all): ");
    const found = await choose("Upcoming events, soonest first", await events.searchEvents(db, { city, category, text }), eventLine);
    if (!found) return;

    const page = await events.getEventPage(db, found._id);
    if (!page) return console.log("The event is no longer on sale.");
    console.log(`\n${eventLine(page)}`);
    if (page.description) console.log(page.description);
    showTiers(page.tiers);
    const tier = await choose("Tier to buy", page.tiers, (t) => `${t.name}, ${money(t.price)}, ${t.available} left`);
    if (!tier) return;
    const count = await askNumber("How many tickets (1-10): ");
    const order = await orders.buyTickets(db, client, { eventId: page._id, email, wanted: { [tier.code]: count } });
    console.log(`Order ${order.orderNumber}: ${order.tickets.length} tickets, ${money(order.totalAmount)}`);
    order.tickets.forEach((t) => console.log(`  ${t.code}  ${t.tierName}`));
  };

  const orderLine = (o) => `${o.orderNumber}, ${o.event.title}, ${when(o.event.startsAt)}, ${o.tickets.length} tickets, ${money(o.totalAmount)}, ${o.status}`;
  const showOrders = async () => {
    const list = await orders.getOrderHistory(db, customer._id);
    console.log(list.length ? "\nYour last orders" : "You have no orders.");
    list.forEach((o) => console.log(`  ${orderLine(o)}`));
  };
  const cancel = async () => {
    const list = (await orders.getOrderHistory(db, customer._id)).filter((o) => o.status === "paid" && o.event.startsAt > new Date());
    const order = await choose("Order to cancel", list, orderLine);
    if (!order) return;
    await orders.cancelOrder(db, client, { orderId: order._id, customerId: customer._id });
    console.log(`Order ${order.orderNumber} is cancelled, ${order.tickets.length} tickets are on sale again.`);
  };

  await runActions(`Customer: ${customer.fullName}`, [
    ["Search events and buy tickets", searchAndBuy], ["My orders", showOrders], ["Cancel an order", cancel]
  ]);
}

// ---------- organizer ----------
async function organizerMode(db) {
  const organizer = (await ask("Organizer name (Enter for Steppe Live): ")) || "Steppe Live";
  const line = (e) => `${eventLine(e)}, ${e.status}`;

  const create = async () => {
    const title = await ask("Title: ");
    const category = await choose("Category", CATEGORIES);
    if (!category) return;
    const city = await choose("City", CITIES);
    if (!city) return;
    const venue = await choose("Venue", await events.listVenues(db, city), (v) => `${v.name}, ${v.capacity} seats`);
    if (!venue) return;
    const startsAt = await askDate("Starts at (YYYY-MM-DD HH:MM, Astana time): ");
    const endsAt = await askDate("Ends at (YYYY-MM-DD HH:MM, Astana time): ");
    const tiers = [];
    const tierCount = await askNumber("How many ticket tiers (1-10): ");
    if (tierCount < 1 || tierCount > 10) return console.log("An event has from 1 to 10 tiers.");
    for (let i = 1; i <= tierCount; i++) {
      const name = await ask(`Tier ${i}, name: `);
      const price = await askNumber(`Tier ${i}, price in tenge: `);
      const capacity = await askNumber(`Tier ${i}, number of tickets: `);
      tiers.push({ code: name.toUpperCase().replace(/\s+/g, ""), name, price, capacity, available: capacity });
    }
    if (tiers.reduce((sum, t) => sum + t.capacity, 0) > venue.capacity) {
      return console.log(`${venue.name} has only ${venue.capacity} seats.`);
    }
    const publish = (await ask("Publish now? (y/n): ")).toLowerCase() === "y";
    const event = await events.createEvent(db, {
      title, category, organizer, startsAt, endsAt, status: publish ? "published" : "draft", venue, tiers
    });
    console.log(`Event created as ${event.status}, _id ${event._id}`);
  };
  const show = async () => {
    const list = await events.listOrganizerEvents(db, organizer);
    console.log(list.length ? "\nYour events, latest first" : "You have no events.");
    list.forEach((e) => console.log(`  ${line(e)}`));
  };
  const publish = async () => {
    const event = await choose("Draft to publish", await events.listOrganizerEvents(db, organizer, "draft"), line);
    if (event) console.log(await events.publishDraft(db, organizer, event._id) ? "The event is published." : "The draft was not found.");
  };
  const report = async () => {
    const event = await choose("Event", await events.listOrganizerEvents(db, organizer, "published"), line);
    if (!event) return;
    const rows = await orders.getSalesReport(db, event._id);
    if (rows.length === 0) return console.log("No tickets sold yet.");
    console.table(rows.map((r) => ({ tier: r._id, sold: r.sold, revenue: r.revenue })));
  };
  const remove = async () => {
    const event = await choose("Draft to delete", await events.listOrganizerEvents(db, organizer, "draft"), line);
    if (event) console.log(await events.deleteDraft(db, organizer, event._id) ? "The draft is deleted." : "The draft was not found.");
  };

  await runActions(`Organizer: ${organizer}`, [
    ["Create an event", create], ["My events", show], ["Publish a draft", publish], ["Sales report", report], ["Delete a draft", remove]
  ]);
}

async function runMenu(db, client) {
  const input = readline.createInterface({ input: process.stdin });
  lines = input[Symbol.asyncIterator]();
  try {
    await runActions("Event ticketing. Who are you?", [
      ["Customer", () => customerMode(db, client)], ["Organizer", () => organizerMode(db)]
    ], "Exit");
  } catch (error) {
    if (!(error instanceof Closed)) throw error;
  } finally {
    input.close();
  }
}

module.exports = { runMenu };
