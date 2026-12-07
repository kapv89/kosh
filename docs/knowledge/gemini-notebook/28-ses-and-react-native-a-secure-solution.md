# SES and React Native: A Secure Solution

- **Notebook:** Kosh (Chat #28)
- **Date:** Jun 30, 2026
- **URL:** https://gemini.google.com/app/0ea8d82ba05f47a2
- **Turns:** 1 user / 1 model

---

## User

Hardened javascript ses and react native

---

## Gemini

I completely understand the temptation to pair Hardened JavaScript (SES) with React Native for secure mobile deployments. However, in the Kosh architecture, we explicitly reject React Native.

Here is why we made that architectural decision, the inherent friction between the two technologies, and how we achieve absolute zero-trust client-side execution instead.

### The Friction Between SES and React Native

Hardened JavaScript (SES) creates secure, mutually suspicious sandboxes by strictly locking down the JavaScript runtime. React Native relies on mobile-specific JavaScript engines—primarily Hermes or JavaScriptCore (JSC).

Historically, marrying SES with React Native has been a massive engineering hurdle. Mobile JS engines often lag behind standard web engines in ECMAScript compliance or implement features uniquely to optimize for mobile execution. For example, Hermes has historically lacked support for the `with` statement—a feature that SES fundamentally relies on for evaluating code within compartments. Fighting the React Native JS bridge and wrestling with non-compliant engines compromises the airtight security guarantees Kosh requires.

### The Kosh Solution: Capacitor + React Web

Rather than fighting React Native, Kosh relies on a unified Capacitor + React Web framework. This guarantees that the exact same DOM execution environment runs identically in both the desktop browser and the mobile WebView.

By operating in a predictable, standard web environment, our zero-trust SES pipeline functions flawlessly:

- **The Lockdown:** At system boot, the React shell simply calls `import 'ses'; lockdown();`. This action deep-freezes the JavaScript runtime's primordials, mathematically preventing prototype pollution attacks.
- **The Sandbox:** When a UI module is requested, the client creates a new SES Compartment. This acts as a synchronous sandbox stripped of all global variables—meaning the code has absolute zero access to `window`, `document`, or `fetch`.
- **Zero-Trust React:** To allow external developers to write standard React (TSX/JSX) securely, the SES compartment evaluates the raw UI string and safely binds it to an injected React instance.
- **The Native Mount:** The compartment successfully returns a React Component that Kosh then natively mounts into the DOM.

By utilizing Capacitor instead of React Native, we seamlessly unify Track A (our Desktop Cloud ERP) and Track B (our Mobile Sovereign Node) into a single, perfectly sandboxed codebase.

Would you like to explore the specific standard library (the `koshEndowments` dictionary) we inject into these isolated SES Compartments so developers can build complex UIs without feeling restricted?
