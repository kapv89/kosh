// Cold-chain receipt at Sanand: delivery is refused unless every reefer reading stayed at or below
// 8 °C. The check runs in wasm (heavy compute); its seal is stored on the trip.
const LIMIT_CENTI_C = 800;

interface Envelope { ok: boolean; breaches: number; max: number; seal: string }

function envelope(blob: Uint8Array): Envelope {
  const input = new Uint8Array(4 + blob.length);
  new DataView(input.buffer).setInt32(0, LIMIT_CENTI_C, true);
  input.set(blob, 4);
  const out = kosh.wasm.call("telemetry_envelope", "check", input);
  const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
  let seal = "";
  for (let i = 9; i < out.length; i++) seal += out[i].toString(16).padStart(2, "0");
  return { ok: out[0] === 1, breaches: view.getUint32(1, true), max: view.getInt32(5, true), seal };
}

export function beforeStatusChange(event: kosh.StatusChangeEvent): void {
  if (event.to_status !== "delivered") return;
  const trip = event.record;
  if (!trip.reefer_telemetry) kosh.fail("Reefer telemetry must be attached before delivery.");
  const e = envelope(trip.reefer_telemetry);
  if (!e.ok) {
    kosh.fail(`Cold chain breached: ${e.breaches} reading(s) above 8 °C, peak ${(e.max / 100).toFixed(1)} °C.`);
  }
  kosh.log("info", "telemetry sealed", { seal: e.seal });
}
