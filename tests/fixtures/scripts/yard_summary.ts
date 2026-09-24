// An org script: summarises the yard. Read-only, so running it twice must give the same answer.
export function run(input: { sample: number }): unknown {
  const rows = kosh.db.query("port_yard_inventory", { order_by: [{ field: "container_id" }] });
  const discharged = rows.filter((r: any) => r.status === "DISCHARGED").length;
  const picks: string[] = [];
  for (let i = 0; i < input.sample && rows.length > 0; i++) {
    picks.push(rows[Math.floor(Math.random() * rows.length)].container_id);
  }
  kosh.log("info", "summarised", { total: rows.length });
  return { total: rows.length, discharged, picks };
}
