// Shape compute through the Blood engine on this computer (docs/compute-native.md).
// The page only ever calls same-origin `/compute/...`: the local editor's own
// server and Companion pass the buffers on, exactly like the motion provider.
// Every call answers null when the engine is absent or disagrees, and the
// caller then runs the shipped JavaScript - which stays the source of truth.

const route='/compute/'
// The same buffers both sides store, little-endian, so the engine reads the
// page's memory layout as it is.
const F32=0,F64=1,I32=2
const KIND=[Float32Array,Float64Array,Int32Array]
const BYTES=[4,8,4]
let base=null,checked=0,alive=null
function currentBase(){
  return base??(typeof location!=='undefined'&&/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)?location.origin:
    typeof process!=='undefined'?'http://127.0.0.1:'+(process.env.HUMANOIT_COMPUTE_PORT||5881):'')
}
// Tests and the qa scripts point this at the engine directly.
export function setComputeBase(url){base=url;checked=0;alive=null}
// Raw kernel dispatch for tooling (the gate's step-level diffing): takes the
// `[id, typed-array]` list directly and answers the decoded id->view map.
export function nativeCall(kernel,path,arrays,timeout=15000){return call(kernel,path,arrays,timeout)}

// 'HMC1' + kernel + a directory of (id, elements, kind), then the raw array
// bytes padded to eight. Scalars travel as one-element arrays, so both sides
// parse one format.
function encode(kernel,arrays){
  const body=arrays.filter(a=>a)
  const head=16+16*body.length
  let size=head
  for(const[,a]of body)size+=(a.length*BYTES[a._k??=KIND.indexOf(a.constructor)]+7)&~7
  const out=new ArrayBuffer(size),view=new DataView(out),bytes=new Uint8Array(out)
  bytes.set([72,77,67,49,kernel],0)
  view.setUint32(8,body.length,true)
  let at=head
  body.forEach(([id,a],n)=>{
    const kind=a._k??=KIND.indexOf(a.constructor)
    view.setUint32(16+n*16,id,true);view.setUint32(20+n*16,a.length,true);view.setUint8(24+n*16,kind)
    bytes.set(new Uint8Array(a.buffer,a.byteOffset,a.byteLength),at)
    at+=(a.length*BYTES[kind]+7)&~7
  })
  return out
}
function decode(buffer){
  if(buffer.byteLength<16)return null
  const view=new DataView(buffer),count=view.getUint32(8,true),at=new Map()
  if(String.fromCharCode(view.getUint8(0),view.getUint8(1),view.getUint8(2),view.getUint8(3))!=='HMC1')return null
  const head=16+16*count
  let cursor=head
  for(let n=0;n<count;n++){
    const id=view.getUint32(16+n*16,true),length=view.getUint32(20+n*16,true),kind=view.getUint8(24+n*16)
    if(!(kind>=0&&kind<KIND.length)||cursor+length*BYTES[kind]>buffer.byteLength)return null
    if(cursor%8)cursor=(cursor+7)&~7
    at.set(id,new KIND[kind](buffer,cursor,length))
    cursor+=length*BYTES[kind]
  }
  return at
}
const scalars=(id,...values)=>[id,new Float64Array(values)]

// Same-origin on the local editor; through Companion on a hosted page, the
// same way the motion provider is reached. A hosted page without Companion
// fails here and every kernel quietly stays in JavaScript.
async function transmit(path,init){
  const base=currentBase()
  if(base)return fetch(base+route+path,init)
  const {localFetch}=await import('../platform/companion.js')
  return localFetch('compute',route+path,init)
}
async function call(kernel,path,arrays,timeout=15000){
  if(!await ready())return null
  try{
    const response=await transmit(path,{method:'POST',
      headers:{'Content-Type':'application/octet-stream'},body:encode(kernel,arrays),signal:AbortSignal.timeout(timeout)})
    if(response.status===503||response.status===504)return off()
    if(response.status!==200){
      if(globalThis.HUMANOIT_COMPUTE_DEBUG)console.error(path,response.status,await response.text().catch(()=>''))
      return null
    }
    const buffer=await response.arrayBuffer()
    const map=decode(buffer)
    if(globalThis.HUMANOIT_COMPUTE_DEBUG)console.error(path,'bytes',buffer.byteLength,'ids',map&&[...map.keys()])
    return map&&map.get(1000+kernel)?map:null // The engine echoes the kernel id; anything else is a fault.
  }catch(e){
    if(globalThis.HUMANOIT_COMPUTE_DEBUG)console.error(path,'threw',String(e))
    return alive===true&&performance.now()-checked>3e5?null:off()
  }
}
async function ready(){
  if(alive&&performance.now()-checked<3e5)return true
  try{
    const response=await transmit('status',{signal:AbortSignal.timeout(4000)})
    const report=response.status===200&&await response.json().catch(()=>null)
    alive=!!(report?.ready&&Array.isArray(report.kernels))
  }catch{alive=false}
  checked=performance.now()
  return alive
}
function off(){alive=false;checked=performance.now();return null}
const has=(map,id)=>map.get(id)??null

// The chest grid: the neutral skin rasterised onto the tangent plane. The
// same inputs must give the same grid as `formGrid` in src/epic/breast-form.js,
// cell for cell; the caller treats this as a cache fill, not as truth.
// ids: 1 anchor, 2 triangles; 11 center, 12 sign.
export async function nativeFormGrid(data,center,sign){
  const map=await call(1,'grid',[
    [1,data.anchor],[2,data.triangles],scalars(11,center),scalars(12,sign)
  ])
  if(!map)return null
  const tri=has(map,101),bary=has(map,102),mid=has(map,103)
  return tri&&bary&&mid?{tri,bary,mid}:null
}

// Fill `patch.grid` when the engine answers first; the synchronous JavaScript
// path fills it the same way if the engine never shows up.
export function warmFormGrid(data,patch){
  const {center,sign}=patch // the grid is keyed on these; re-check on arrival
  ready().then(on=>on&&nativeFormGrid(data,center,sign))
    .then(grid=>{if(grid&&!patch.grid&&patch.center===center&&patch.sign===sign)patch.grid=grid})
    .catch(()=>{})
}

// The arm profile warp. The shipped rule warps joints by name matching, and
// the engine wants plain indices, so the names are resolved here once and the
// engine never sees a string.
export function armInputs(data,rest,detail){
  const names=data.jointNames,at=k=>names.indexOf(k)
  const chain=Int32Array.of(at('upperarm_l'),at('lowerarm_l'),at('hand_l'),at('upperarm_r'),at('lowerarm_r'),at('hand_r'))
  if(chain.some(j=>j<0))return null
  const re=/^(lowerarm|upperarm|wrist)_/,skip=new Set([at('lowerarm_l'),at('upperarm_l'),at('lowerarm_r'),at('upperarm_r')])
  const kinds=Int32Array.from(names,(n,i)=>re.test(n)&&!skip.has(i)?(n.endsWith('_l')?1:2):0)
  return {chain,kinds,base:rest.joints}
}

// Warms `positions` and `joints` in place, returning false if the engine did
// not answer, in which case nothing was touched.
// ids: 1 positions, 2 joints, 3 anchor, 4..7 region weights, 8 chain, 9 kinds,
// 10 rest joints; 11 armCap, 12 wristTaper, 13 forearmTaper, 14 upper, 15 fore, 16 round.
export async function nativeArmSections(data,rest,detail,positions,joints,parts=0){
  const inputs=armInputs(data,rest,detail)
  if(!inputs)return false
  const fore=(detail.forearmProfile||0)*.01,upper=(detail.armProfile||0)*.01
  if(!fore&&!upper&&!detail.armCap&&!detail.wristTaper&&!detail.forearmTaper)return true
  const map=await call(2,'arms',[
    [1,positions],[2,joints],[3,data.anchor],
    [4,data.regions.bicep],[5,data.regions.elbow],[6,data.regions.forearm],[7,data.regions.wrist],
    [8,inputs.chain],[9,inputs.kinds],[10,inputs.base],
    scalars(11,detail.armCap||0,detail.wristTaper||0,detail.forearmTaper||0,upper,fore,detail.sections?0:1,parts)
  ],30000)
  if(!map)return false
  const warped=has(map,101),warpedJoints=has(map,102)
  if(!warped||warped.length!==positions.length||!warpedJoints||warpedJoints.length!==joints.length)return false
  positions.set(warped);joints.set(warpedJoints)
  return true
}

// One frame of the soft-body solver. The cage state travels with the request
// and the answer, so the engine holds nothing a reload could corrupt: a lost
// response costs one frame of JavaScript, and a restart costs nothing.
// ids: 1 rest lattice, 2 positions, 3 velocities, 4 per-cage parameters,
// 5 substep rotations (quaternions), 6 substep translations, 7 substep dt,
// 8 settle request, 9 support-frame goals; 11 contact clearances, settle steps.
export async function nativeTissueFrame(cages,state,substeps,dt,settle=false){
  const rest=[],params=[],goals=[]
  cages.forEach((c,n)=>{
    for(const p of c.rest)rest.push(p.x,p.y,p.z)
    params.push(c.damping,c.gravity,c.support,c.lowerSupport||0,c.height,c.mu,c.sign,
      c.root.x,c.root.y,c.root.z,c.normal.x,c.normal.y,c.normal.z)
    const g=state.goals&&state.goals[n]||[]
    for(let i=0;i<c.rest.length;i++)goals.push(g[3*i]||0,g[3*i+1]||0,g[3*i+2]||0)
  })
  const rotations=new Float64Array(substeps.length*4),translations=new Float64Array(substeps.length*3)
  substeps.forEach(({rotation,translation},n)=>{
    rotation.toArray(rotations,4*n);translation.toArray(translations,3*n)
  })
  const map=await call(3,'tissue',[
    [1,Float64Array.from(rest)],[2,state.positions],[3,state.velocities],
    [4,Float64Array.from(params)],[5,rotations],[6,translations],[7,Float64Array.of(dt)],
    settle?[8,Float64Array.of(1)]:null,[9,Float64Array.from(goals)],scalars(11,.095,.035,50)
  ],5000)
  if(!map)return null
  const positions=has(map,101),velocities=has(map,102)
  if(!positions||positions.length!==state.positions.length||!velocities||velocities.length!==state.velocities.length)return null
  return {positions,velocities}
}
