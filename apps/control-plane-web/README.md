# FLY Video Control Plane Web

Browser-first operator UI for the local control plane. The v1 UI is a React/Vite same-machine app: Vite uses the project-root `index.html`, which loads `/src/main.tsx` and talks to the localhost API owned by the packaged shell/runtime.

Core screens:

- Setup and auth readiness
- Detection controls
- Current local-ready / queued / uploading jobs
- Local job history with retry and details actions
- Wipe eligibility guidance


## Local validation

```bash
npm --prefix apps/control-plane-web run build
npm --prefix apps/control-plane-web run dev
# open http://127.0.0.1:5173/
```
