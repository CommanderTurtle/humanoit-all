// The JavaScript half of the tissue duel: the shipped `src/epic/tissue.js`
// solver, the shipped contact pair and the shipped substep sequence from
// `src/epic/soft-body.js`, timed frame by frame and gated float for float
// against the Blood run. Run the port first: `./tissue-pilot 4 600 tissue.txt`.
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {tissue} from '../../src/epic/tissue.js'

const N = 8, L = 9, FIXED = 9
// Units and material, as breast-physics.js configures them at the middle of
// the editor's sliders.
const DT = 1 / 180, MU = 550, GRAVITY = 9.81, SUPPORT = 675, DAMPING = 20
const NEAR = .095, TIGHT = .035
// `velocity.multiplyScalar(1 - drag)` in soft-body.js.
const DAMP = 1 - (1 - Math.exp(-DAMPING * DT))

const [charsArg = '4', framesArg = '600', file = 'tissue.txt'] = process.argv.slice(2)
const chars = +charsArg, frames = +framesArg

// The prism split from soft-body.js: two layers of eight prisms, each cut into
// three tetrahedra, shared faces split by vertex order.
const indices = []
for (let layer = 0; layer < 2; layer++) for (let j = 0; j < N; j++) {
  const a = layer * L, b = a + 1 + j, c = a + 1 + (j + 1) % N
  const i = Math.min(b, c), k = Math.max(b, c)
  indices.push([a, i, k, k + L], [a, i, i + L, k + L], [a, a + L, i + L, k + L])
}

// Three rings of nine nodes, mirrored about the midline: the same literals the
// Blood port pushes, so both sides start from the same rest shape.
function rest(sign) {
  const radius = [.038, .033, .022], height = [0, .045, .09], depth = [0, .02, .035]
  const k = Math.SQRT1_2
  const dx = [1, k, 0, -k, -1, -k, 0, k], dz = [0, k, 1, k, 0, -k, -1, -k]
  const cx = sign * .055, nodes = []
  for (let ring = 0; ring < 3; ring++) {
    nodes.push(new Vector3(cx, height[ring], depth[ring]))
    for (let j = 0; j < 8; j++) {
      nodes.push(new Vector3(cx - sign * dx[j] * radius[ring], height[ring], depth[ring] + dz[j] * radius[ring]))
    }
  }
  return nodes
}

function cage(sign) { return tissue(rest(sign), indices, FIXED) }

// The contact list soft-body.js:pair builds once per pair.
function contacts(left, right) {
  const list = [], axis = new Vector3()
  for (const a of left.nodes.slice(FIXED)) for (const b of right.nodes.slice(FIXED)) {
    const distance = a.rest.distanceTo(b.rest)
    if (distance < NEAR) list.push({a, b, r: Math.min(TIGHT, distance * .98)})
  }
  return list
}

function place_world(world, left = -1, right = 1) {
  for (const s of world.lefts) place(s, left)
  for (const s of world.rights) place(s, right)
}

function place(sim, sign) {
  for (const p of sim.nodes) {
    p.pos.copy(p.rest)
    p.velocity.setScalar(0)
    if (p.pinned) continue
    p.pos.x += sign * .004
    p.pos.y += .012
  }
}

// solver.step's integration: damp, fall, advance, support toward rest. The
// torso follow term is zero with a still frame, and the wall and tether
// projections are the part left in JavaScript.
function integrate(sim, dt) {
  const kk = SUPPORT * dt * dt, f = kk / (1 + kk)
  for (const p of sim.nodes) {
    if (p.pinned) continue
    p.old.copy(p.pos)
    p.velocity.multiplyScalar(DAMP)
    p.velocity.y -= dt * GRAVITY
    p.pos.addScaledVector(p.velocity, dt)
    p.pos.lerp(p.rest, f)
  }
}

function finish(sim, dt) {
  sim.preserveVolume()
  for (const p of sim.nodes) if (!p.pinned) p.velocity.subVectors(p.pos, p.old).divideScalar(dt)
}

function substep(lefts, rights, pairs) {
  for (const s of lefts) integrate(s, DT), s.step(DT, MU, 3)
  for (const s of rights) integrate(s, DT), s.step(DT, MU, 3)
  const axis = new Vector3()
  for (let p = 0; p < pairs.length; p++) {
    const a = lefts[p], b = rights[p]
    for (const {a: pa, b: pb, r} of pairs[p]) {
      const length = axis.subVectors(pa.pos, pb.pos).length()
      if (length >= r || length < 1e-8) continue
      const scale = (r - length) / (length * (pa.inv + pb.inv))
      pa.pos.addScaledVector(axis, scale * pa.inv)
      pb.pos.addScaledVector(axis, -scale * pb.inv)
    }
  }
  for (const s of lefts) finish(s, DT)
  for (const s of rights) finish(s, DT)
}

function build_world() {
  const lefts = [], rights = [], linked = []
  for (let c = 0; c < chars; c++) for (let pair = 0; pair < 2; pair++) {
    const l = cage(-1), r = cage(1)
    lefts.push(l); rights.push(r)
    linked.push(contacts(l, r))
  }
  return {lefts, rights, linked}
}

let world = build_world()
const times = []

if (process.argv[4]) {
  // The same phase trace `tissue-pilot … trace` prints: one node, one substep.
  place_world(world)
  const p = world.lefts[0].nodes[FIXED]
  const at = label => console.log(`trace ${label} ${p.pos.x} ${p.pos.y} ${p.pos.z}`)
  at('place')
  integrate(world.lefts[0], DT)
  at('integrate')
  world.lefts[0].step(DT, MU, 3)
  at('step')
  const axis = new Vector3()
  for (const {a, b, r} of world.linked[0]) {
    const length = axis.subVectors(a.pos, b.pos).length()
    if (length >= r || length < 1e-8) continue
    const scale = (r - length) / (length * (a.inv + b.inv))
    a.pos.addScaledVector(axis, scale * a.inv)
    b.pos.addScaledVector(axis, -scale * b.inv)
  }
  at('contact')
  finish(world.lefts[0], DT)
  at('finish')
}
// Warm, then time 60 Hz playback frame by frame: three 1/180 substeps each,
// the division cageMotion uses for a 60 Hz frame.
place_world(world, -1, 1)
for (let f = 0; f < 20; f++) for (let s = 0; s < 3; s++) substep(world.lefts, world.rights, world.linked)
place_world(world, -1, 1)
for (let f = 0; f < frames; f++) {
  const t = process.hrtime.bigint()
  for (let s = 0; s < 3; s++) substep(world.lefts, world.rights, world.linked)
  times.push(Number(process.hrtime.bigint() - t))
}
times.sort((a, b) => a - b)
const dump = [...world.lefts, ...world.rights].flatMap(s => s.nodes.flatMap(p => [p.pos.x, p.pos.y, p.pos.z]))
console.log(`js     frames=${frames} chars=${chars} cages=${world.lefts.length + world.rights.length} damp=${DAMP.toPrecision(17)} volumeRatio=${world.lefts[0].stats().volumeRatio}`)
console.log(`js     median_ns=${times[frames >> 1]} best_ns=${times[0]}`)

let text
try { text = readFileSync(file, 'utf8').split('\n') }
catch { throw Error(`${file} is missing: run \`./tissue-pilot ${chars} ${frames} ${file}\` first`) }
const head = text[0]
const rows = text.slice(1).filter(line => line.trim() !== '')
const from = (line, key) => {
  const m = new RegExp(`${key}=(\\d+)`).exec(line)
  if (!m) throw Error(`${file} head has no ${key}: ${line}`)
  return +m[1]
}
for (const [key, value] of [['frames', frames], ['chars', chars], ['cages', 4 * chars]]) {
  const got = from(head, key)
  if (got !== value) throw Error(`${file} was dumped for ${key}=${got}, not ${value}; re-run ./tissue-pilot ${chars} ${frames} ${file}`)
}
const declared = from(head, 'contacts')
if (world.linked[0].length !== declared) throw Error(`${file} expects ${declared} contacts per pair, the harness builds ${world.linked[0].length}`)
if (rows.length !== dump.length) throw Error(`${file} holds ${rows.length} floats, the harness produced ${dump.length}`)
let diff = 0, max = 0, bad = 0
for (let i = 0; i < dump.length; i++) {
  const parsed = Number(rows[i])
  if (!Number.isFinite(parsed)) { bad++; continue }
  if (parsed !== dump[i]) diff++
  max = Math.max(max, Math.abs(parsed - dump[i]))
}
console.log(`match  floats=${dump.length} differing=${diff} max_abs_delta=${max.toExponential(2)} unparsed=${bad} contacts=${declared}`)
// Bit-exact is the bar, and the residual is measured, not assumed away: neither
// tissue binary emits vfmadd (objdump counts 0 in both) and a BLOOD_CPU=generic
// rebuild dumps byte-identical particles, so any slip here is V8-vs-native
// rounding order amplified through the substep chain - only its size is gated.
process.exitCode = bad || max > 1e-12 ? 1 : 0
