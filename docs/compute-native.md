# Native shape compute (the Blood sidecar)

The editor can hand three shipped kernels - the chest tangent-plane grid
(`formGrid`), the arm profile warp (`armSections`) and the soft-body tissue
solver (`soft-body.js`'s playback integration) - to a native Blood process on
the same computer. JavaScript stays the source of truth: every call site falls
back to the shipped kernels whenever the engine is absent, refuses, or answers
late, and no shipped behaviour depends on the engine being there.

## Run it

```sh
npm run compute:build    # blood build . --lto thin -o compute-server  (needs blood 0.0.26, Clang 16+)
npm run compute          # starts 127.0.0.1:5881  - Ctrl-C stops it
npm run dev              # the editor's own server proxies /compute/* to it
npm run compute:status   # ask the engine what it is
npm run compute:gate     # byte-compare the engine against the shipped JavaScript
```

`gate.mjs` boots its own engine, so it needs nothing running first. It is the
contract: grid cell-for-cell, arms bit-for-bit over 90k vertices, tissue
settle equal to the shipped `pair.reset`, and 600 frames of a moving torso
streamed through the same client the page uses.

Environment: `HUMANOIT_COMPUTE_PORT` (default 5881) sets the port for the
engine and both proxies; `BLOOD_BIN` points `compute:build` at another blood;
`HUMANOIT_COMPUTE_DEBUG=1` (page console) echoes engine refusals;
`HUMANOIT_COMPUTE_NATIVE=off` keeps the page off the tissue stream entirely.

## Who talks to it

The page only ever calls same-origin `/compute/...`.

- Local editor: the dev server mounts `services/compute-native.mjs`, which
  requires loopback, same-origin and an exact method/path, then streams the
  body to the engine and relays the answer (503 if the engine is not running,
  504 if it is too slow - the page reads both as "stay in JavaScript").
- Hosted pages: Companion exposes the same four routes (see the pairing
  consent, "Native shape compute") and `src/compute/native.js` reaches them
  through `localFetch`, exactly like the motion provider.
- Tooling and tests: `src/compute/native.js` also runs under Node, talking to
  `http://127.0.0.1:$HUMANOIT_COMPUTE_PORT` directly.

## Wire format

One request is one frame; the engine keeps no session (the tissue solver's
state travels in the request and the answer, so a restart costs one frame of
JavaScript). Both directions use the same layout, little-endian:

```
'HMC1' | kernel u8 | pad 3 | count u32 | pad 4 | directory[count] | payloads...
directory entry: id u32 | elements u32 | kind u8 (0=i32,1=f64,2=f32) | pad 7
```

payloads are 8-byte aligned, in directory order. Answers carry `1000+kernel`
as a liveness echo plus result arrays: `101..` per kernel - grid: tri/bary/
mid; arms: warped positions and joints; tissue: node positions, velocities.
Kernel ids and field ids are documented next to each builder in
`src/compute/native.js` and each handler in `compute/main.blood`.

## Where the work moved

- `cageMotion` (soft-body playback) streams every frame: the request carries
  the substeps the tab interpolated plus the solver state; the answer is the
  state one frame on, and adopting it skips the tab's own integration. Late
  answers are dropped, so smooth playback never waits and never double-steps;
  the rendered tissue lags exactly one frame. Seeks, pauses, contact-track
  restores and node tests keep the JavaScript path (the stream is page-only).
- `patches()` (breasts.js) warms `patch.grid` per fitted mesh; whoever
  answers first - engine or the synchronous builder - keeps the patch.
- `nativeArmSections` is the engine endpoint for the arm warp; no shipped
  call site uses it yet, on purpose: the synchronous interactive rebuild
  chain would pay a ~6 ms round trip (90k vertices) to replace a 1.2 ms
  JavaScript kernel. The right first callers are the async batch loops -
  the iterative appearance solve and lineup/bake previews.

Measured round trips on a 24-core box, loopback, warm engine: grid 2.3 ms
(n=150) / 5.8 ms (n=300); arms 6.0 ms (90k vertices); tissue 0.33 ms per
streamed frame. The numbers the engine saves are render-thread milliseconds
during animation and core-seconds in batch jobs (grid and arms fan out over
the task pool by default), not per-call latency.
