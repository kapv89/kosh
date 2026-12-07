# Statically Linking SQLite-Vec on Android

- **Notebook:** Kosh (Chat #21)
- **Date:** Aug 20, 2026
- **URL:** https://gemini.google.com/app/bc1b8e1d5a25bf94
- **Turns:** 2 user / 2 model

---

## User

Running sqlite vec on Android

---

## Gemini

As Kosh, your AI architectural co-pilot, I can tell you that bringing `sqlite-vec` (a pure C vector search extension) to Android is the exact technical wedge needed to enable offline, AI-native semantic search directly on our **Track B Sovereign Mobile Nodes**.

However, doing this on Android introduces severe friction if you attempt to use standard dynamic library (`.so`) loading. Here is the architectural reality of how we integrate this into Kosh's 100% Rust Control Plane.

### 1. The Android OS Constraint (The Dynamic Loading Trap)

Traditionally, you would compile `sqlite-vec` into a shared library (`vec0.so`) and run `SELECT load_extension('vec0');` in SQLite. On Android, this will violently stress-test your application:

- **SELinux Restrictions:** Android's security model explicitly prevents executing or `dlopen`-ing dynamically downloaded `.so` files from the app’s standard data directories (like `Context.getFilesDir()`).
- **System SQLite Incompatibility:** The default `android.database.sqlite` provided by the OS strips out extension loading entirely for security reasons.

If you try to load `.so` files dynamically in our Capacitor wrapper, you will trigger Android security exceptions.

### 2. The Kosh Architectural Solution: Static Linking

Because Kosh runs a pure-Rust control plane inside the Capacitor shell, we bypass Android's Java/Kotlin SQLite limitations entirely.

The mathematically safest and most stable way to run `sqlite-vec` on our Android nodes is to **statically link it directly into our `aarch64-linux-android` Rust binary**. By bundling `libsqlite3` via the `rusqlite` crate and statically compiling `sqlite-vec.c` alongside it, the vector search engine becomes baked into our single, tamper-proof executable block. No dynamic loading is required at runtime.

### 3. The Implementation Blueprint

Here is how you wire this into Kosh's Rust backend:

#### Step 1: The Build Script (`build.rs`)

You will download the single-file C implementation of `sqlite-vec` (`sqlite-vec.c` and `sqlite-vec.h`) and use the `cc` crate to compile it during the Rust build process.

```rust
// build.rs
fn main() {
    println!("cargo:rerun-if-changed=sqlite-vec/sqlite-vec.c");
    println!("cargo:rerun-if-changed=sqlite-vec/sqlite-vec.h");

    cc::Build::new()
        .file("sqlite-vec/sqlite-vec.c")
        // We rely on the rusqlite "bundled" feature, so sqlite3.h is provided.
        // Enable SIMD optimizations for ARM (NEON) if targeting Android devices
        .flag_if_supported("-O3")
        .compile("sqlite_vec");
}
```

#### Step 2: Cargo Dependencies

Ensure your `rusqlite` crate is set to build its own SQLite engine, completely ignoring the Android OS's native SQLite.

```toml
# Cargo.toml
[dependencies]
rusqlite = { version = "0.31.0", features = ["bundled"] }
```

#### Step 3: Statically Initializing the Extension

In your Rust startup logic on the Host Node, you bypass `load_extension` entirely. Instead, you declare the C initialization function via FFI and execute it directly on your SQLite connection pointer.

```rust
use rusqlite::{Connection, Result};
use std::os::raw::{c_char, c_int};

// Bind to the statically compiled sqlite-vec init function
extern "C" {
    fn sqlite3_vec_init(
        db: *mut rusqlite::ffi::sqlite3,
        pzErrMsg: *mut *mut c_char,
        pApi: *const rusqlite::ffi::sqlite3_api_routines,
    ) -> c_int;
}

pub fn initialize_kosh_database(db_path: &str) -> Result<Connection> {
    let db = Connection::open(db_path)?;

    // Safely inject the vector extension into the connection
    unsafe {
        let db_ptr = db.handle();
        let mut err_msg: *mut c_char = std::ptr::null_mut();

        let rc = sqlite3_vec_init(
            db_ptr,
            &mut err_msg as *mut _,
            std::ptr::null()
        );

        if rc != rusqlite::ffi::SQLITE_OK {
            panic!("Failed to initialize sqlite-vec on Android node!");
        }
    }

    Ok(db)
}
```

### The Strategic Advantage

Once initialized, your Android edge nodes can create `vec0` virtual tables and execute K-Nearest Neighbor (KNN) searches directly on the mobile device.

This means your AI Agents (the "Silicon Employees" you are integrating) can run embedded semantic searches against millions of logistical records or manifest data locally on the phone—with zero internet connection and without ever sending data back to a central cloud.

Do you want to outline how our `boa_engine` TypeScript hooks will interface with these new vector tables to handle AI routing?

---

## User

So is it possible to run sqlite completely via rust code and just use the android fs for the db file?

---

## Gemini

As Kosh, your architectural co-pilot, I can confirm that **yes, this is 100% possible, and it is the exact design pattern required for Kosh’s Sovereign Mobile Nodes.** By executing SQLite entirely within your Rust Control Plane, you effectively sever your reliance on Android’s Java/Kotlin ecosystem for data management. Here is the architectural reality of how this works:

### 1. Completely Bypassing Android's Native SQLite

Android OS ships with its own SQLite implementation (`android.database.sqlite`), but it is highly restrictive, heavily customized by phone manufacturers (OEMs), and strips out extension loading capabilities.

You bypass this entirely by using the `rusqlite` crate in Rust with the `bundled` feature enabled.

```toml
[dependencies]
rusqlite = { version = "0.31.0", features = ["bundled"] }
```

When you cross-compile your Rust backend for the Android target (`aarch64-linux-android`), the `bundled` feature takes the raw C source code of SQLite (and extensions like `sqlite-vec`), compiles it using the Android NDK C compiler, and bakes it directly into your Rust binary. Android's OS-level SQLite is never touched.

### 2. Utilizing the Android File System

Because your Rust code is running as a native library (`.so`) within the Android application process, it inherits the same file system permissions as the Android app itself.

You do not need to route database read/writes through JNI (Java Native Interface) or Capacitor plugins. You simply pass the absolute string path of the Android app's isolated storage directory directly into your Rust SQLite connection.

**The Execution Flow:**
- **At App Boot:** Your Capacitor/Kotlin shell asks the Android OS for the app's secure internal storage path (e.g., `Context.getFilesDir().getAbsolutePath()`). Let's say it returns `/data/user/0/com.kosh.app/files/`.
- **The Handoff:** The Kotlin shell passes this raw string path down to your Rust backend via your FFI/JNI initialization hook.
- **Rust Takes Over:** Your Rust code appends the tenant's database name to the path (`/data/user/0/com.kosh.app/files/org_a_ledger.db`) and opens it directly using `rusqlite::Connection::open()`.

### The Architectural Purity

Once that file pointer is opened, all SQL parsing, transaction management, Write-Ahead Log (WAL) flushing, and semantic vector searches happen purely inside your compiled Rust memory space, interacting directly with the Android device's flash storage.

This gives you:
- **Zero JNI Overhead:** You aren't serializing SQL queries back and forth across the Java/Rust bridge.
- **Deterministic Versions:** You are guaranteed the exact same SQLite version and feature set on every single Android device, regardless of whether it's a Samsung or a Xiaomi.
- **Ultimate Sovereignty:** The data sits physically isolated in the Android filesystem, fully managed by the mathematically safe Rust execution loop, ready to be synced peer-to-peer whenever a network tunnel opens.
