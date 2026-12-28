// Command line entry point. See README for examples.
const { withDatabase } = require("./db");
const { getEventPage } = require("./events");
const { buyTickets } = require("./orders");
const { runMenu } = require("./menu");

const usage = `Usage:
  npm run app                       open the menu
  npm run app -- event <eventId>
  npm run app -- buy <eventId> <email> <TIER=count> [<TIER=count> ...]`;

async function main([command, eventId, email, ...tiers]) {
  if (!command) {
    await withDatabase(runMenu);
  } else if (command === "event" && eventId) {
    const event = await withDatabase((db) => getEventPage(db, eventId));
    if (!event) throw new Error("There is no published event with this id");
    console.log(`${event.title}, ${event.startsAt.toISOString()}`);
    console.log(`${event.venue.name}, ${event.venue.address}, ${event.venue.city}`);
    console.table(event.tiers);
  } else if (command === "buy" && eventId && email && tiers.length) {
    const wanted = Object.fromEntries(tiers.map((t) => t.split("=")).map(([code, n]) => [code, Number(n)]));
    const order = await withDatabase((db, client) => buyTickets(db, client, { eventId, email, wanted }));
    console.log(`Order ${order.orderNumber}: ${order.tickets.length} tickets, ${order.totalAmount} tenge`);
    order.tickets.forEach((t) => console.log(`  ${t.code}  ${t.tierName}  ${t.price}`));
  } else {
    console.log(usage);
  }
}

main(process.argv.slice(2)).catch((error) => {
  console.error("Error:", error.message);
  process.exitCode = 1;
});
