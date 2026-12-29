// The JavaScript half of the arm duel: the shipped `src/epic/refine.js:armSections`
// unmodified, on a synthetic body mask built with the same literals the Blood
// pilot pushes. Positions are float32 storage on both sides, so the gate is the
// size of the difference in float32 terms, and the timing loop rebuilds from the
// fitted base every rep exactly as a detail-slider change does.
import {readFileSync} from 'node:fs'
import {armSections} from '../../src/epic/refine.js'

const [vertsArg = '90000', repsArg = '31', file = 'arms.txt'] = process.argv.slice(2)
const verts = +vertsArg, reps = +repsArg

// The same 32-bit generator, the same draws per vertex, the same order.
let seed = 20261229
const next = () => {
  seed = (Math.imul(seed, 1103515245) + 12345) >>> 0
  return seed / 4294967296
}

const jointNames = ['hips', 'spine_03', 'spine_04', 'spine_05', 'neck_01', 'head',
  'upperarm_l', 'upperarm_twist-01_l', 'lowerarm_l', 'lowerarm_twist-01_l', 'wrist_l', 'hand_l',
  'upperarm_r', 'upperarm_twist-01_r', 'lowerarm_r', 'lowerarm_twist-01_r', 'wrist_r', 'hand_r',
  'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r']

// Rest joints: arms down at the sides, mirrored. The section frames are read
// from these; the warp is applied to the posed skeleton below.
const rest = new Float32Array(jointNames.length * 3)
const chain = [[6, 0.26, 1.30, 0], [7, 0.28, 1.20, 0], [8, 0.30, 1.06, 0.01], [9, 0.31, 0.98, 0.01], [10, 0.32, 0.84, 0.02], [11, 0.33, 0.78, 0.02],
  [12, -0.26, 1.30, 0], [13, -0.28, 1.20, 0], [14, -0.30, 1.06, 0.01], [15, -0.31, 0.98, 0.01], [16, -0.32, 0.84, 0.02], [17, -0.33, 0.78, 0.02],
  [0, 0, 0.95, 0], [1, 0, 1.10, 0], [2, 0, 1.20, 0], [3, 0, 1.28, 0], [4, 0, 1.42, 0.01], [5, 0, 1.55, 0.02],
  [18, 0.10, 0.92, 0], [19, 0.11, 0.55, 0], [20, 0.12, 0.08, 0.02], [21, -0.10, 0.92, 0], [22, -0.11, 0.55, 0], [23, -0.12, 0.08, 0.02]]
for (const [j, x, y, z] of chain) rest.set([x, y, z], 3 * j)

// A walk frame: the chain dropped and rolled a little.
const base = new Float32Array(rest)
const posed = new Float32Array(rest.length)
for (let j = 0; j < jointNames.length; j++) {
  const lean = j >= 6 && j <= 11 ? 0.02 : j >= 12 && j <= 17 ? -0.015 : 0
  posed[3 * j] = base[3 * j] + lean
  posed[3 * j + 1] = base[3 * j + 1] - 0.01
  posed[3 * j + 2] = base[3 * j + 2] + 0.005
}

// The body mask: two thirds of the vertices carry a side, a twelfth of those
// clear both anchor gates, and the region weights are spread across the clamp.
const anchor = new Float32Array(verts * 3)
const positions = new Float32Array(verts * 3)
const regions = {bicep: new Float32Array(verts), elbow: new Float32Array(verts), forearm: new Float32Array(verts), wrist: new Float32Array(verts)}
for (let v = 0; v < verts; v++) {
  const side = v % 3 === 0 ? 1 : v % 3 === 1 ? -1 : 0
  const r1 = next(), r2 = next(), r3 = next(), r4 = next(), r5 = next(), r6 = next()
  anchor[3 * v] = side * (0.10 + 0.06 * r1)
  anchor[3 * v + 1] = 0.80 + 0.20 * r2
  anchor[3 * v + 2] = 0.5
  positions[3 * v] = side * (0.24 + 0.06 * r3)
  positions[3 * v + 1] = 1.32 - 0.55 * r4
  positions[3 * v + 2] = -0.04 + 0.08 * r5
  regions.bicep[v] = 0.35 * r1
  regions.elbow[v] = 0.30 * r2
  regions.forearm[v] = 0.30 * r3
  regions.wrist[v] = 0.25 * r4
}
const data = {vertexCount: verts, anchor, regions, jointNames}
const detail = {armProfile: 40, forearmProfile: -25, armCap: 30, wristTaper: 20, forearmTaper: 15, sections: 0}

const p0 = new Float32Array(positions)
const j0 = new Float32Array(posed)
const joints = new Float32Array(posed)
const run = () => armSections(data, {joints: base}, detail, positions, joints)
for (let k = 0; k < 3; k++) {
  positions.set(p0); joints.set(j0); run()
}
const times = []
let moved = 0
for (let k = 0; k < reps; k++) {
  positions.set(p0)
  joints.set(j0)
  const t = process.hrtime.bigint()
  run()
  times.push(Number(process.hrtime.bigint() - t))
}
for (let i = 0; i < verts * 3; i++) if (positions[i] !== p0[i]) moved++
times.sort((a, b) => a - b)
const dump = [...positions, ...joints]
console.log(`js     verts=${verts} reps=${reps} moved=${moved}`)
console.log(`js     median_ns=${times[reps >> 1]} best_ns=${times[0]}`)

let text
try { text = readFileSync(file, 'utf8').split('\n') }
catch { throw Error(`${file} is missing: run \`./arms-pilot ${verts} ${reps} ${file}\` first`) }
const head = text[0]
const rows = text.slice(1).filter(line => line.trim() !== '')
const from = (line, key) => {
  const m = new RegExp(`${key}=(\\d+)`).exec(line)
  if (!m) throw Error(`${file} head has no ${key}: ${line}`)
  return +m[1]
}
for (const [key, value] of [['verts', verts], ['joints', jointNames.length], ['moved', moved]]) {
  const got = from(head, key)
  if (got !== value) throw Error(`${file} was dumped with ${key}=${got}, the harness produced ${value}; re-run ./arms-pilot ${verts} ${reps} ${file}`)
}
if (rows.length !== dump.length) throw Error(`${file} holds ${rows.length} floats, the harness produced ${dump.length}`)
let diff = 0, max = 0, bad = 0
for (let i = 0; i < dump.length; i++) {
  // The port prints the shortest string that reads back as its float32, so the
  // comparison happens in float32: `Math.fround` of the parsed text is the
  // value the port stored, no widening noise in between.
  const parsed = Math.fround(Number(rows[i]))
  if (!Number.isFinite(parsed)) { bad++; continue }
  if (parsed !== dump[i]) diff++
  max = Math.max(max, Math.abs(parsed - dump[i]))
}
console.log(`match  floats=${dump.length} differing=${diff} max_abs_delta=${max.toExponential(2)} unparsed=${bad}`)
// Positions live in a Float32Array, so the only differences that can be
// legitimate are last-bit roundings of the float32 store (~3e-8 at this size).
process.exitCode = bad || max > 1e-6 ? 1 : 0
