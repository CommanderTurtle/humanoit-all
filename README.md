<h1 align="center">🦄 humanoit-all</h1>

<p align="center">A character-creation fork of <a href="https://github.com/azakhary/humanoit">Humanoit</a> that carries the community work of <a href="https://github.com/intosica/humanoit-intosica">intosica</a> (game-mod–ready parametric anatomy, realistic breast &amp; surface sculpting, stretch-compensated UVs, posture refinement) and <a href="https://github.com/caneraktandmr-dot/humanoit">caneraktandmr-dot</a> (Studio+ tools, a BDO-style creator shell, expression-driven acting and local-LLM character chat)—without needing Blender.</p>

<div align="center">

[![Code license MIT](https://img.shields.io/badge/code-MIT-7C3AED?style=flat-square)](LICENSE)
[![Upstream Humanoit](https://img.shields.io/badge/fork_of-azakhary%2Fhumanoit-8B5CF6?style=flat-square)](https://github.com/azakhary/humanoit)
[![Editor built with Three.js](https://img.shields.io/badge/editor-Three.js-6D28D9?style=flat-square)](#run-locally)
[![Node.js 22.12 or newer](https://img.shields.io/badge/Node.js-22.12%2B-5B21B6?style=flat-square)](#run-locally)
[![GLB and OBJ export](https://img.shields.io/badge/export-GLB_%C2%B7_OBJ-A78BFA?style=flat-square)](#run-locally)

[Deutsch](docs/de.md) · [简体中文](docs/zh-CN.md) · [Türkçe](docs/tr.md) · [Bahasa Indonesia](docs/id.md) · [Editor guide](docs/editor.md) · [Contribute](CONTRIBUTING.md)

</div>

## What makes `humanoit-all` different from upstream Humanoit

`humanoit-all` builds on upstream Humanoit's browser-based Three.js character, hair, and pattern-clothing editor with a dedicated focus on **high-control parametric body and anatomy sculpting for external game mods** (e.g., Unreal, Unity, Blender, Skyrim/SSE workflows) directly inside the browser, plus the community Studio+ and chat tooling described in section 7:

### 1. Rebuilt Parametric Breast & Torso Shaping (`src/epic/breasts.js`, `src/epic/breast-physics.js`)
- **Unified $C^2$-smooth teardrop deformer (`Size` up to `300%`)**: replaces the split/mesa profile with a single continuously curved teardrop surface featuring upper-pole tapering, a full semicircular lower pole, a curved inframammary U-arc, asymmetric outward/medial ribcage rounding, and an anatomical axillary/deltoid fade (keeping arm drag ≤ 0.2 mm and eliminating boxy front silhouettes and self-intersections across all slider limits).
- **Coupled `Breast tilt` + inline `Split` toggle for `Lower splay`** (`src/app/breast-panel.js`): one intuitive slider tilts the upper slope inward while rounding and fanning the lower pole out (or lifts into a perky push-up contour). Checking the inline **Split** checkmark right beside `Breast tilt` decouples pitch from **`Lower splay`** without snapping the current shape.
- **Expanded shape sliders**: `Upper slope`, `Upper slope width` (narrows or broadens the upper mammary slopes), `Breast rotation` (rotates the breast globe outward/inward along the ribcage), `Inner slope`, `Side fullness`, `Under-breast depth` (with smooth inframammary crease tuck), `Direction`, `Cleavage` (mid/lower-bowl gathering), and `Gravity` (with realistic upper-pole settling), plus expanded soft-body physics cages and size-scaled dynamic footprints.
- **Globe-math nipple & areola tracking**: instead of staying anchored to a fixed world ray, the nipple and areola follow a dynamic 3D `(yaw, pitch)` pole computed from `Breast rotation`, `Breast tilt`, `Lower splay`, `Gravity`, `Direction`, `Cleavage`, and pole fullness—gliding smoothly across the curved 3D breast globe while manual `Nipple position`, `Nipple spacing`, and `Nipple tilt` layer cleanly on top.

### 2. High-Detail Areola, Nipple & Crease Controls (`src/studio/anatomy-mesh.js`, `src/studio/fabric.js`)
- **Localized viewport subdivision**: Phong-smoothed subdivision to 3 mm over the chest and pelvic regions, and below 1 mm around the nipple, for smooth anatomical relief without altering base rig IDs or export topology.
- **Full independent parameter set**: `Areola size`, `Areola puffiness`, `Areola cone`, `Areola crease` (circular periareolar sulcus indentation & inner rim lip), `Areola edge` (soft feathered blend to crisp sculpted border), `Areola colour`, `Areola darkness`, `Nipple size`, `Nipple height` (including inverted), `Nipple crease` (base collar indentation groove), `Nipple shape`, `Nipple tilt`, `Nipple arousal`, `Nipple position`, and `Nipple spacing`, plus `Labia fullness` and `Mons` controls under Glutes.
- **Shader micro-normals & export baking**: periareolar and nipple-base crease slopes and cavity occlusion render live in the viewport and bake cleanly into exported normal and albedo maps (`src/studio/bake.js`).

### 3. Breast UV Relaxation & Anisotropic Tangent-Plane Mapping (`src/studio/anatomy-mesh.js`, `src/studio/figure.js`, `src/studio/bake.js`)
- **3D-metric breast UV relaxation (`relaxBreastUVs`)**: inverse-stretch-weighted Laplacian UV relaxation with rest-UV residual preservation and a strict 2D triangle-orientation guard. Neutral breasts stay bit-identical; enlarged breasts redistribute UV space smoothly across stretched triangles with zero UV flips or seam tears in both viewport rendering and GLB/OBJ export baking.
- **Curvature & stretch-compensated anatomy coordinates**: areolae and nipples use local 3D tangent-plane coordinates compensated for breast curvature and anisotropic `(stretchU, stretchV)` so they stay circular and centered at the 45:55 anatomical apex at every size and slider combination.

### 4. Dynamic Garment Clearance (`src/studio/anatomy-mesh.js`, `src/clothing/tailored.js`)
- **`clearNipples`**: analytical, zero-simulation clearance pass that lifts close-fitting tailored tops smoothly over raised, tilted, or aroused nipples and large bust sizes (verified clear up to `Size 250%` across editor, release, and Dynamic poses).
- **Fabric over tight curves**: stretch tops are fitted to the rounded skin and keep the middle of wide fabric faces off it, not just their corners (`src/clothing/stretch-fit.js`).

### 5. Upper-Body Posture, Wrist Contour & Head/Neck Proportions (`src/epic/upper-body.js`, `src/epic/posture.js`, `src/epic/proportions.js`)
- Always-active thoracic/shoulder-blade posture easing and collarbone opening in Dynamic standing playback, smoothed dorsal/palmar wrist transition, independent `Head size` (`headScale`), `Upper neck width` (`neckTop`), and `Neck length` (`neckLength`) sliders, and soft-porcelain toe curl fix.

### 6. Purple/Violet UI Rebrand
- Rebranded interface with a cohesive **purple/violet dark theme** (`#7C3AED` / `#6D28D9` / `#A78BFA` / `#C4B5FD`) and **🦄** unicorn icon & favicon across all editor views.

### 7. Studio+, creator shell, acting and chat (`src/app/character-studio.js`, `src/app/bdo-shell.js`, `services/portrait-acting-studio.mjs`)
- **Character Studio**: prompt-to-shape sculpting, A/B compare of two character states, image-palette driven colour picking, a 3D lineup preview and shareable character-card JSON, plus a Forma bridge and saved favourite recipes.
- **Mesh/UV inspector** for reading the live mesh, UV islands and rig ids behind an edit.
- **AI 3D Lab** and **AI Pose Gallery** clients for reference-driven posing, wired into the editor pose bridge.
- **BDO-style creator shell**: theme switcher, cinematic photo mode (<kbd>F9</kbd>, Turkish/English labels), categorized pose library and copyable preset links. See [docs/bdo-creator.md](docs/bdo-creator.md).
- **Portrait Acting**: expression takes from a live acting track (or an offline mock) mapped onto face blendshapes, with emotion-based facial expressions and idle animations during conversation.
- **Character chat** against any OpenAI-compatible endpoint, `http://localhost:11434/v1/chat/completions` (Ollama) included, so answers can stay local.
- **Turntable video** (4-second WebM) and **static USDZ** exports next to the existing GLB/OBJ paths.

---

## Run locally

Use **Node.js 22.12 or newer**. Character runtime assets remain private and are never committed to this repository.

```sh
npm ci
npm run setup:local
npm run dev
```

Open [http://localhost:5848](http://localhost:5848/) in desktop Chrome or Edge. See [local setup](docs/local-setup.md), [package setup](docs/packages.md), and [editor guide](docs/editor.md) for full details.

### Verification scripts

```sh
npm run packages:audit -- --source-only
node --test tests/studio/anatomy-mesh.test.mjs tests/platform/editor-locale.test.mjs
npm run build:web
```

---

## Blood kernels: three ports, measured

The local editor can run shipped shape work through a native [Blood](https://github.com/anomalyco/blood) sidecar - see *The compute engine, wired* below. The JavaScript in this repository stays the source of truth: every kernel answers from JavaScript whenever the engine is off, absent or refused, and the shipped behaviour does not depend on it being there. Three kernels have been ported and measured - the chest shape rasterizer, the per-frame tissue solver and the whole-body profile warp - each one gated on reproducing the shipped code before any speed is quoted, each table below timed in one minute on a 24-core box with one core on each side unless a row says otherwise. This machine is a desktop, not a benchmark rig: repeat runs move these ratios by ±30%, most of it on the high-thread rows, so read the single-core rows as the reliable part and the threaded rows as what the pool can give when nothing else is running. The native rows are the driver's default build (x86-64-v3, i.e. an AVX2-class machine) and the wasm row default SIMD-128, which Blood's perf guide documents as the shipped target defaults; the one ISA switch tested - a `BLOOD_CPU=generic` rebuild of the tissue solver - moved its timings inside that drift band, so that port's ratios do not lean on the default target.

### The shape pass: `formGrid`

[`experiments/blood-formgrid/`](experiments/blood-formgrid/) ports the chest tangent-plane rasterizer in [`src/epic/breast-form.js`](src/epic/breast-form.js) — a loop-for-loop port plus a threaded split of the same scan. The gate is that it produces the same grid as the JavaScript: same filled cells, same winning triangle per cell, same barycentrics to float32 rounding (`differing_tri=0`):

| rebuild | `n=150` (45k tris, editor mesh) | `n=300` (180k tris) |
|---|---|---|
| JavaScript (V8) | 1.61 ms | 4.29 ms |
| Blood `wasm32` in V8, one core | 0.55 ms (2.9×) | 1.95 ms (2.2×) |
| Blood native, one core | 0.45 ms (3.6×) | 1.09 ms (3.9×) |
| Blood native, 4 threads | 0.20 ms (8.2×) | 0.49 ms (8.8×) |
| Blood native, 8 threads | 0.25 ms (6.6×) | 0.28 ms (15.0×) |
| Blood native, 24 threads | 0.37 ms (4.4×) | 0.25 ms (16.8×) |

Threading buys about 2.2× at editor size and 3.8× on the dense patch on top of the native port, and stops paying past ~8 threads at editor size — at 45k triangles the useful work is ~6k cell writes, the rest is per-triangle reject tests that a contiguous index range splits unevenly, and every part adds `O(cells)` to the reset and merge. On the dense patch 8 to 24 threads stay level. The pool dispatch is what sets the floor: the same work through one pooled call against no pool at all costs ~27 µs here (`parts=1` versus `parts=0` at 45k triangles), and the tissue run below brackets it nearer 6 µs per dispatch, so neither kernel is worth splitting finer than a few chunks a frame. Re-running the gate at any part count costs nothing: `mismatch=0` is printed per row.

Order is part of the result. Handing the parts round-robin chunk ranges balanced the load better but reordered the scan inside a part, which flips which of two near-equal-height triangles owns a cell (83 cells of 4,080 at `n=300`, heights equal below float32 rounding). The merge is bit-exact only while each part owns one contiguous triangle range, so the shipped split is the contiguous one.

Both patches are synthetic — `n` seeds a parametric chest dome, `tissue-pilot` a parametric cage — so these are kernel ratios, not frame-time claims, and `formGrid` is the cheap setup pass of a shape rebuild either way. The real fitted meshes are not reachable on this machine: `scripts/qa/shape.mjs`, the only Node entry that yields a real character, loads its body from `~/Humanoit/PrivateAssets`, which `npm run setup:local` links and the repository does not carry. On a machine that has them the same qa scripts drive these kernels against a fitted character, and the dump files are the seam to hand them over. What the numbers do say is that the ports are faithful and that the ported language is not the bottleneck — the draw calls and texture uploads around them are, and those stay three.js either way.

### The profile warp: `armSections`

[`experiments/blood-arms/`](experiments/blood-arms/) ports [`src/epic/refine.js`](src/epic/refine.js) — the arm-profile warp that runs on the same interactive rebuild path as the chest grid, over every vertex of the body, gated by the anchor mask and the region weights. [`arms-harness.mjs`](experiments/blood-arms/arms-harness.mjs) calls the shipped `armSections` unmodified on the same synthetic body mask (90,000 vertices, ~11,000 of them actually warped) and compares positions in float32, which is what both sides store them in: **270,072 floats compared, 0 differing, `max_abs_delta=0`** — bit for bit, not approximately; the shipped `Math.hypot` and the port's `std.f64.sqrt` rounded to the same float32 every single time, so the expected 1-ulp storage disagreement never appeared. Time per call, medians:

| | JavaScript | Blood, one core | 4 threads | 8 threads | 16 threads | 24 threads |
|---|---|---|---|---|---|---|
| ms | 1.20 | 0.80 (1.5×) | 0.22 (5.4×) | 0.13 (9.5×) | 0.09 (14.1×) | 0.08 (16.0×) |

This one answers the 24-core question, and not the way the landing page would suggest. The port's single-core win is only 1.5×, because the kernel is not arithmetic-bound: every call streams about 4.7 MB of anchor, region and vertex data and moves it in 0.80 ms, around 5.9 GB/s, which is roughly what one core of this machine can pull from memory. The language is not the bottleneck here and never was. What the port buys is the ability to fan that stream out at all, which V8 cannot do without `worker_threads` and a copy of every buffer per message: 8 chunks give 9.5×, 24 give 16.0× (best rep 18.8×), and every chunk reproduces the single-threaded warp float for float because no vertex depends on another — one character's own rebuild splitting across the pool, not a lineup, which is the thing the tissue solver below cannot do. It also puts two measured numbers, not guesses, into what to port next: the warp costs ~1.2 ms per shape change against the solver's ~0.3 ms per animation frame, four times the cost per call but only paid when the shape changes, so which one matters depends on whether the lag you are chasing is a slider drag or a playback stutter.

So the three kernels together say the same thing three ways: native code is 1.5–4× faster per core on this box, and threading multiplies that by however much *independent* work the kernel happens to have — about two ways for one character's tissue cages, eight for a dense chest patch, and all twenty-four for a whole-body vertex stream.

### The animation path: the tissue solver

The lag the editor shows is not the slider pass, it is playback: `src/epic/tissue.js` (a 91-line tetrahedral XPBD solver) runs per frame per body cage through [`src/epic/soft-body.js`](src/epic/soft-body.js), solving four cages per character — chest left and right, glutes left and right — three substeps per 60 Hz frame, with a medial contact pass between the two cages of each pair. The scratch vectors are pre-allocated (`tissue.js:30-31`), so this is not a GC story: the cost is layout and serialisation. A particle is a `Vector3` object, so the sweeps chase pointers over scattered small allocations instead of walking one flat buffer, and each cage solves its 48 elements three times over in a single serial pass.

[`experiments/blood-tissue/`](experiments/blood-tissue/) ports it to flat float64 buffers (`tissue.blood`) and drives it the way the shipped playback does (`main.blood`), against the shipped `tissue.js` itself in `tissue-harness.mjs`. The gate: after 600 frames — 1,800 substeps — the port's particle positions match the shipped solver to `max_abs_delta=2.43e-16` metres, about one ulp at these magnitudes, and every task-pool width reproduces the single-threaded run float for float (`mismatch=0`). The residual is not an artifact of the default `x86-64-v3` target, and the knob demonstrably took effect: the default build's disassembly is full of 256-bit AVX registers, the `BLOOD_CPU=generic` rebuild's contains none, yet the two builds' particle dumps are byte-for-byte identical — and neither binary contains a single `vfmadd` (`objdump -d | grep -c vfmadd` reads 0 on both, on any Clang), so FMA contraction was never on offer. What survives is arithmetic: the same 832 of 1,296 floats differ in both runs, because V8 and the native build round the same expressions in low bits differently and a 1,800-substep chain amplifies it. Time per 60 Hz frame, medians:

| cages (characters) | JavaScript | Blood, one core | Blood, 4 threads | Blood, 8 threads |
|---|---|---|---|---|
| 4 (1) | 299 µs | 74 µs (4.0×) | 74 µs | 75 µs |
| 8 (2) | 560 µs | 210 µs (2.7×) | 94 µs (6.0×) | 96 µs |
| 16 (4) | 1112 µs | 419 µs (2.7×) | 187 µs (5.9×) | 247 µs |
| 32 (8) | 2267 µs | 836 µs (2.7×) | 278 µs (8.2×) | 312 µs |

Two honest caveats in that table. First, the single-core port is the reliable part: 2.7–4.0× on the frame's CPU cost at every width. Second, one character cannot be threaded much, and the reason is the data layout rather than the pool: a character contributes two cages to `lefts` and two to `rights`, and the contact pass between the two cages of a pair is serial, so a single figure splits at best two ways per phase — that is the flat 4-cage row, 74 µs at any width. Across characters the same code does scale: at eight of them (32 cages) 4 threads give 8.2× against JavaScript, and the distance from the ideal quarter-time, 278 µs measured against 209 µs ideal, is about 6 µs per pool dispatch, twelve of them a frame. That is where a lineup preview or a batch bake would live; a single scene's playback does not need the pool at all.

So the port is a real cut to the solver's share of a frame: one character's four cages go from 299 µs to 74 µs (4.0×) on one core, four characters from 1.11 ms to 0.42 ms (2.7×), and `wasm32` would carry the same single-core number into the browser, since `Tasks.width() == 1` there caps it at the one-core row either way.

### The compute engine, wired (`compute/`)

The three ports live in one library (`shared/`) that both the pilots and a server binary build against: `compute/main.blood` answers `POST /compute/grid|arms|tissue` and `GET /compute/status` on `127.0.0.1:5881` with raw float buffers - `'HMC1'`, kernel id, a table of `(id, length, kind)`, 8-aligned payloads - no JSON, no sessions; the tissue solver's state travels with every request and answer, so an engine restart costs one frame of JavaScript. The page only ever calls same-origin `/compute/*`: the dev server (`services/compute-native.mjs`) and Companion pass the bytes through, exactly like the motion provider, and `src/compute/native.js` falls back to the JavaScript kernels on any 4xx/5xx, timeout or absence.

What is wired where the win is real:

- **Soft-body playback** (`cageMotion` in `src/epic/soft-body.js`). Each playback frame ships its interpolated substeps and solver state to the engine; the answer is that state one frame on, and adopting it skips the tab's own integration - during smooth playback the page never runs the solver, it writes ~1k floats and paints. One answer in flight, late answers dropped, seeks and seeks-back (`restore`) stay in JavaScript, and an engine that vanishes mid-playback just... stops helping. The rendered motion lags exactly one frame, which is what soft-body follow-through already is.
- **The chest grid** warms `patch.grid` on the engine whenever a fitted mesh is first assembled (`warmFormGrid` from `src/epic/breasts.js`); the synchronous builder keeps the patch whichever answer arrives first.
- **The arm warp** has a live engine endpoint (`nativeArmSections`) but no shipped call site yet, deliberately: the arm path runs inside the synchronous rebuild chain, and awaiting a ~6 ms round trip to replace a 1.2 ms JavaScript kernel there is a loss, not a win. The callers that would pay for it - the iterative appearance solve and lineup/bake previews - are the async batch loops to wire it into.

`npm run compute:build && npm run compute` starts the engine (build: `blood build . --lto thin -o compute-server`); `npm run dev` mounts the proxy. `npm run compute:gate` boots its own engine and byte-compares it against the shipped JavaScript: grid cell-for-cell, arms bit-for-bit over 90k vertices, tissue settle equal to the shipped `pair.reset` to the last ulp, and a 600-frame moving-torso stream agreeing to `max_pos_delta=5.7e-9 / max_vel_delta=5.7e-7`. Measured round trips on this box, loopback, warm engine: grid 2.3 ms (`n=150`) to 5.8 ms (`n=300`), arms 6.0 ms at 90k vertices, tissue 0.33 ms per streamed frame. So the honest framing: single-call latency is *higher* than the in-process JavaScript kernel - the engine pays encode, decode and a proxy hop - and the value is that the work leaves the render thread during animation (where the editor's lag actually lives) and fans out over cores in batch jobs (`parts` defaults to the pool width, not the browser's one wasm thread).

Knobs: `HUMANOIT_COMPUTE_PORT` (5881), `BLOOD_BIN`, `HUMANOIT_COMPUTE_DEBUG=1` echoes engine refusals in the console, and `HUMANOIT_COMPUTE_NATIVE=off` keeps the page off the engine entirely. Hosted pages reach the engine through Companion (it appears in the pairing consent as *Native shape compute*); pages without Companion never notice it. Protocol and ops detail: [docs/compute-native.md](docs/compute-native.md).

Reproduce all three pilots (`blood` 0.0.26, Clang 16+, `wasm-ld` from `lld`); binaries, `grid.wasm`, `grid.txt`, `tissue.txt` and `arms.txt` are generated, not checked in:

```sh
export PATH="$HOME/.blood/bin:$PATH"
cd experiments/blood-formgrid
blood build formgrid.main -o pilot-par && ./pilot-par 150 41 grid.txt   # reference grid + thread table
node pilot-harness.mjs 150 41 grid.txt                                  # JS half + cell-for-cell gate
blood build formgrid.root --target wasm32-unknown-unknown --emit cdylib -o grid.wasm
node wasm-harness.mjs 150 61                                              # the module V8 would run
cd ../blood-tissue
blood build tissue.main -o tissue-pilot && ./tissue-pilot 4 600 tissue.txt
node tissue-harness.mjs 4 600 tissue.txt                                # JS half + float-for-float gate
cd ../blood-arms
blood build arms.main -o arms-pilot && ./arms-pilot 90000 41 arms.txt
node arms-harness.mjs 90000 41 arms.txt                                 # JS half + bit-for-bit gate
cd ../../compute
blood build . --lto thin -o compute-server                              # the sidecar both servers spawn
node gate.mjs                                                           # engine vs shipped JS, byte for byte
```
Each harness exits non-zero when the port disagrees with the shipped code, or when the dump it is handed was produced for a different problem size, so a green run is the proof rather than a line to read. A fourth argument to `tissue-pilot` prints a per-stage trace of one particle - placement, integration, solve, contact, finish - which is how a wrong cross product in the shape gradients got found: the two sides agreed until the solve, and disagreed after it.

What it costs to try: `wasm32` builds are single-threaded (`Tasks.width() == 1`), so the browser path caps at the wasm row above; builds need Clang 16+ and `wasm-ld` from `lld`, and native builds want an x86-64-v3-class CPU (AVX2; Blood's perf guide documents the target defaults and `BLOOD_CPU=generic` for older machines); Blood is pre-alpha (`0.0.26`, no back-compat promise before 1.0); and rendering, shaders and the UI stay JavaScript either way. Blood's own WebAssembly benchmark leaves its speed numbers out until they are measured again, so the figures above are ours on this machine, not an upstream claim.

---

## Upstream Attribution & License

`humanoit-all` is a fork of **[Humanoit](https://github.com/azakhary/humanoit)**, originally created by **Avetis Zakharyan** and released under the [MIT License](LICENSE). All upstream copyright notices, MIT license terms, and third-party notices in [LICENSES.md](LICENSES.md) are preserved intact.

Sections 1–6 come from **[intosica/humanoit-intosica](https://github.com/intosica/humanoit-intosica)**; section 7 comes from **[caneraktandmr-dot/humanoit](https://github.com/caneraktandmr-dot/humanoit)**. Both are MIT-licensed community forks of the same upstream, and their commit history is kept in this branch so authorship stays with the original contributors.
