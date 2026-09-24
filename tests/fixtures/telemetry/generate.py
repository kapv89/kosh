#!/usr/bin/env python3
"""Deterministically generates the reefer telemetry fixtures (build spec 17.2).

Each file is 10,000 readings of (timestamp_ms: u64 LE, temp_centi_c: i32 LE), one per 30 s from
the Mundra gate-out. clean.bin stays between 2.0 and 7.9 °C; breached.bin is the same trace with one
9.0 °C excursion two-thirds of the way to Sanand.
"""
import pathlib
import struct

here = pathlib.Path(__file__).parent
start = 1_758_000_000_000
state = 12345


def next_temp():
    global state
    state = (1103515245 * state + 12345) % (1 << 31)
    return 200 + state % 591  # 2.00 .. 7.90 °C


readings = [(start + i * 30_000, next_temp()) for i in range(10_000)]
pack = lambda rs: b"".join(struct.pack("<Qi", t, c) for t, c in rs)
(here / "clean.bin").write_bytes(pack(readings))
breached = list(readings)
breached[6_666] = (breached[6_666][0], 900)
(here / "breached.bin").write_bytes(pack(breached))
