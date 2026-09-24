// KOSH-OPEN(#18): local RPC over a WebSocket carrying KFP frames, with the browser's device key in
// the shell's IndexedDB. This conflicts with spec/ui (03-auth.md, 02-nodes-and-apps.md), where the
// web app's private key belongs to its host node and the browser holds only an auth token.
// Resolve before M5.
export const SHELL_VERSION = "0.1.0";
