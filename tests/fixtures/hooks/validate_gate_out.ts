// Build spec 9.5 (settled example): gate-out needs an e-way bill, and discharges the linked yard
// inventory in the same transaction.
export function beforeStatusChange(event: kosh.StatusChangeEvent): void {
  if (event.to_status !== "gated_out") return;
  const trip = event.record;
  if (!trip.e_way_bill_id) {
    kosh.fail("E-Way Bill ID is required prior to Gate-Out transition.");
  }
  kosh.db.mutate("port_yard_inventory", {
    _id: trip.linked_inventory_id,
    status: "DISCHARGED",
  });
}
