//! Cold-chain telemetry envelope check (build spec 9.6, M3).
//!
//! ABI (the Kosh wasm calling convention): the host calls `alloc(len)` for an input buffer,
//! writes the input there, calls `check(ptr, len)`, and reads the output from the returned
//! `(ptr << 32) | len`.
//!
//! Input:  limit_centi_c: i32 LE, then N × (timestamp_ms: u64 LE, temp_centi_c: i32 LE).
//! Output: ok: u8, breaches: u32 LE, max_centi_c: i32 LE, seal: [u8; 32] — BLAKE2s-256 over the
//!         whole input, so the result can be tied to exactly the readings it judged.

use blake2::{digest::consts::U32, Blake2s, Digest};

#[no_mangle]
pub extern "C" fn alloc(len: i32) -> i32 {
    let mut v = Vec::<u8>::with_capacity(len.max(0) as usize);
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p as i32
}

fn out(bytes: Vec<u8>) -> i64 {
    let p = bytes.as_ptr() as i64;
    let l = bytes.len() as i64;
    std::mem::forget(bytes);
    (p << 32) | l
}

#[no_mangle]
pub extern "C" fn check(ptr: i32, len: i32) -> i64 {
    // SAFETY: the host wrote `len` bytes at `ptr`, a buffer it obtained from `alloc`.
    let input = unsafe { std::slice::from_raw_parts(ptr as *const u8, len.max(0) as usize) };
    if input.len() < 4 || (input.len() - 4) % 12 != 0 {
        return out(Vec::new());
    }
    let limit = i32::from_le_bytes(input[0..4].try_into().unwrap());
    let mut breaches: u32 = 0;
    let mut max = i32::MIN;
    for rec in input[4..].chunks_exact(12) {
        let temp = i32::from_le_bytes(rec[8..12].try_into().unwrap());
        if temp > limit {
            breaches += 1;
        }
        max = max.max(temp);
    }
    let mut o = Vec::with_capacity(41);
    o.push(u8::from(breaches == 0));
    o.extend_from_slice(&breaches.to_le_bytes());
    o.extend_from_slice(&max.to_le_bytes());
    o.extend_from_slice(&Blake2s::<U32>::digest(input));
    out(o)
}
