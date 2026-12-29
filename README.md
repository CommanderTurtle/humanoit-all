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

## Possible future direction: Blood kernels

Nothing is ported yet; the JavaScript in this repository stays the source of truth. [Blood](https://github.com/anomalyco/blood) is a young compiled language that builds native code and WebAssembly, and one geometry kernel was trialled against it: the chest tangent-plane rasterizer `formGrid` in [`src/epic/breast-form.js`](src/epic/breast-form.js). A Blood port produces the same grid as this code cell for cell (every filled cell, its winning triangle and its barycentrics, to f32 rounding) while taking **2.1× to 2.3× less time as a `wasm32` module in V8** and **2.8× to 3.6× less as a native build**, over patches of 12,800 to 180,000 triangles.

The duel lives in a sibling checkout, `blood-pilot/` (kept out of this repository): `blood build formgrid.main -o pilot && ./pilot 150 101 grid.txt`, then `node pilot-harness.mjs 150 101 grid.txt` for the JavaScript half and the correctness gate, and `node wasm-harness.mjs 150` for the module V8 would run. Before this earns a place in the editor, profile a real character rebuild — that kernel is the cheap setup pass, not the cost of a slider drag.

What it costs to try: `wasm32` builds are single-threaded (`Tasks.width() == 1`), builds need Clang 16+ and `wasm-ld` from `lld`, Blood is pre-alpha (`0.0.26`, no back-compat promise before 1.0), and rendering, shaders and the UI stay JavaScript either way. Blood's own WebAssembly benchmark leaves its speed numbers out until they are measured again, so the figures above are ours on this machine, not an upstream claim.

---

## Upstream Attribution & License

`humanoit-all` is a fork of **[Humanoit](https://github.com/azakhary/humanoit)**, originally created by **Avetis Zakharyan** and released under the [MIT License](LICENSE). All upstream copyright notices, MIT license terms, and third-party notices in [LICENSES.md](LICENSES.md) are preserved intact.

Sections 1–6 come from **[intosica/humanoit-intosica](https://github.com/intosica/humanoit-intosica)**; section 7 comes from **[caneraktandmr-dot/humanoit](https://github.com/caneraktandmr-dot/humanoit)**. Both are MIT-licensed community forks of the same upstream, and their commit history is kept in this branch so authorship stays with the original contributors.
