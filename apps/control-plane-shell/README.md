# FLY Video Control Plane Shell

Small Tauri v2 launcher for the standalone local product. The shell is intentionally narrow:

- decide first-run / normal / recovery launch state using `src/bootstrap.ts`;
- start and supervise the localhost backend sidecar;
- remain resident after opening the browser UI;
- enable login-start by default with an operator-visible opt-out;
- open the same-machine browser UI instead of becoming the primary app window.

The deterministic video workflow remains in the TypeScript backend runtime. The Tauri layer owns packaging, startup, single-instance/residency, and browser entrypoint behavior.


## Prerequisite preflight

The Tauri shell build requires a local Rust/Cargo toolchain. The repo does not install Rust automatically. Run:

```bash
npm --prefix apps/control-plane-web run build
node scripts/release-control-plane.mjs
```

If `cargo` is missing, install Rust from https://rustup.rs/ and rerun the preflight before `npm --prefix apps/control-plane-shell run build`.
