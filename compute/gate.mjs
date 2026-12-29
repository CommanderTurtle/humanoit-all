// End-to-end gate for the Blood compute engine: the shipped JavaScript, the
// page's own client, and the engine over HTTP must agree before anything in
// the editor trusts it. Same idea as the experiments/ harnesses - a green run
// is the proof, and the exit code is the gate.
//
//   node1: node compute/gate.mjs            (starts the engine itself)
//   node2: npm run compute                  (engine already running)
//          node compute/gate.mjs
import {spawn} from 'node:child_process'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {performance} from 'node:perf_hooks'
import {Quaternion,Vector3} from 'three'

import {formGrid} from '../src/epic/breast-form.js'
import {armSections} from '../src/epic/refine.js'
import {makeCage,cageMotion} from '../src/epic/soft-body.js'
import {setComputeBase,nativeFormGrid,nativeArmSections,nativeTissueFrame} from '../src/compute/native.js'

const root=fileURLToPath(new URL('../',import.meta.url))
const port=process.env.HUMANOIT_COMPUTE_PORT||'5881'
const binary=join(root,'compute','compute-server')
const mine=!process.argv.includes('--attached')
let child
if(mine){
  if(!existsSync(binary)){console.error('build first: npm run compute:build');process.exit(2)}
  // Compare against the engine this file starts. Something else on the port -
  // an editor's engine, a binary from before a rebuild - silently answers for
  // the gate, so the port must be free or the run must be --attached.
  const busy=await fetch('http://127.0.0.1:'+port+'/status',{signal:AbortSignal.timeout(1000)}).then(r=>r.ok).catch(()=>false)
  if(busy){console.error('port '+port+' already answers; stop npm run compute first, choose HUMANOIT_COMPUTE_PORT, or pass --attached');process.exit(2)}
  child=spawn(binary,[],{env:{...process.env,HUMANOIT_COMPUTE_PORT:port},stdio:'ignore'})
  await new Promise(resolve=>setTimeout(resolve,300))
}
setComputeBase('http://127.0.0.1:'+port)
const fail=[]
const check=(name,ok,detail)=>{console.log(`${ok?'ok  ':'FAIL'} ${name}${detail?' '+detail:''}`);if(!ok)fail.push(name)}
const med=times=>{const t=times.slice().sort((a,b)=>a-b);return t[t.length>>1]}

// ------------------------------------------------------------------- grid --
function dome(n,radius,drop){
  const anchor=new Float32Array((n+1)*(n+1)*3),triangles=new Int32Array(n*n*6)
  let p=0
  for(let j=0;j<=n;j++){
    const lat=-0.75+(j/n)*1.5
    for(let i=0;i<=n;i++){
      const lon=-0.85+(i/n)*1.7
      anchor[p++]=radius*Math.sin(lon)*Math.cos(lat)
      anchor[p++]=radius*Math.sin(lat)
      anchor[p++]=radius*Math.cos(lon)*Math.cos(lat)-drop
    }
  }
  let q=0
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const a=j*(n+1)+i,b=a+1,c=a+n+1,d=c+1
    triangles[q++]=a;triangles[q++]=b;triangles[q++]=c
    triangles[q++]=b;triangles[q++]=d;triangles[q++]=c
  }
  return {anchor,triangles}
}
for(const n of [150,300]){
  const data=dome(n,0.30,0.30-0.14)
  const center=3*(((n>>1)*(n+1))+(n>>1))
  const want=formGrid(data,center,1)
  const got=await nativeFormGrid(data,center,1)
  if(!got){check(`grid n=${n}`,false,'engine did not answer');continue}
  let triDiff=0,maxUv=0,maxMid=0
  for(let o=0;o<want.tri.length;o++)if(want.tri[o]!==got.tri[o])triDiff++
  for(let o=0;o<want.bary.length;o++)maxUv=Math.max(maxUv,Math.abs(want.bary[o]-got.bary[o]))
  for(let o=0;o<Math.min(want.mid.length,got.mid.length);o++)maxMid=Math.max(maxMid,Math.abs(want.mid[o]-got.mid[o]))
  check(`grid n=${n} cell-for-cell`,triDiff===0&&maxUv<1e-6&&maxMid<1e-6&&got.mid.length===want.mid.length,
    `tri_diff=${triDiff} max_bary_delta=${maxUv.toExponential(2)} max_mid_delta=${maxMid.toExponential(2)}`)
  const times=[]
  for(let k=0;k<15;k++){
    const t=performance.now()
    await nativeFormGrid(data,center,1)
    times.push(performance.now()-t)
  }
  console.log(`     round trip n=${n}: median ${med(times).toFixed(2)} ms`)
}

// ------------------------------------------------------------------- arms --
{
  const verts=90000
  let seed=20261229
  const next=()=>{seed=(Math.imul(seed,1103515245)+12345)>>>0;return seed/4294967296}
  const jointNames=['hips','spine_03','spine_04','spine_05','neck_01','head',
    'upperarm_l','upperarm_twist-01_l','lowerarm_l','lowerarm_twist-01_l','wrist_l','hand_l',
    'upperarm_r','upperarm_twist-01_r','lowerarm_r','lowerarm_twist-01_r','wrist_r','hand_r',
    'thigh_l','calf_l','foot_l','thigh_r','calf_r','foot_r']
  const restJoints=new Float32Array(jointNames.length*3)
  const layout=[[6,0.26,1.30,0],[7,0.28,1.20,0],[8,0.30,1.06,0.01],[9,0.31,0.98,0.01],[10,0.32,0.84,0.02],[11,0.33,0.78,0.02],
    [12,-0.26,1.30,0],[13,-0.28,1.20,0],[14,-0.30,1.06,0.01],[15,-0.31,0.98,0.01],[16,-0.32,0.84,0.02],[17,-0.33,0.78,0.02],
    [0,0,0.95,0],[1,0,1.10,0],[2,0,1.20,0],[3,0,1.28,0],[4,0,1.42,0.01],[5,0,1.55,0.02],
    [18,0.10,0.92,0],[19,0.11,0.55,0],[20,0.12,0.08,0.02],[21,-0.10,0.92,0],[22,-0.11,0.55,0],[23,-0.12,0.08,0.02]]
  for(const [j,x,y,z] of layout)restJoints.set([x,y,z],3*j)
  const base=new Float32Array(restJoints)
  const posed=new Float32Array(restJoints.length)
  for(let j=0;j<jointNames.length;j++){
    const lean=j>=6&&j<=11?0.02:j>=12&&j<=17?-0.015:0
    posed[3*j]=base[3*j]+lean
    posed[3*j+1]=base[3*j+1]-0.01
    posed[3*j+2]=base[3*j+2]+0.005
  }
  const anchor=new Float32Array(verts*3)
  const positions=new Float32Array(verts*3)
  const regions={bicep:new Float32Array(verts),elbow:new Float32Array(verts),forearm:new Float32Array(verts),wrist:new Float32Array(verts)}
  for(let v=0;v<verts;v++){
    const side=v%3===0?1:v%3===1?-1:0
    const r1=next(),r2=next(),r3=next(),r4=next(),r5=next(),r6=next()
    anchor[3*v]=side*(0.10+0.06*r1);anchor[3*v+1]=0.80+0.20*r2;anchor[3*v+2]=0.5
    positions[3*v]=side*(0.24+0.06*r3);positions[3*v+1]=1.32-0.55*r4;positions[3*v+2]=-0.04+0.08*r5
    regions.bicep[v]=0.35*r1;regions.elbow[v]=0.30*r2;regions.forearm[v]=0.30*r3;regions.wrist[v]=0.25*r4
  }
  const data={vertexCount:verts,anchor,regions,jointNames}
  const detail={armProfile:40,forearmProfile:-25,armCap:30,wristTaper:20,forearmTaper:15,sections:0}
  const expectP=new Float32Array(positions)
  const expectJ=new Float32Array(posed)
  armSections(data,{joints:base},detail,expectP,expectJ)
  const p=new Float32Array(positions),j=new Float32Array(posed)
  const answered=await nativeArmSections(data,{joints:base},detail,p,j)
  if(!answered)check('arms 90000',false,'engine did not answer')
  else{
    let diff=0,max=0
    for(let i=0;i<p.length;i++){if(p[i]!==expectP[i])diff++;max=Math.max(max,Math.abs(p[i]-expectP[i]))}
    for(let i=0;i<j.length;i++){if(j[i]!==expectJ[i])diff++;max=Math.max(max,Math.abs(j[i]-expectJ[i]))}
    check('arms 90000 bit-for-bit',diff===0&&max===0,`differing=${diff} max_abs_delta=${max}`)
    const times=[]
    for(let k=0;k<15;k++){
      p.set(positions);j.set(posed)
      const t=performance.now()
      await nativeArmSections(data,{joints:base},detail,p,j)
      times.push(performance.now()-t)
    }
    console.log(`     round trip 90000 verts: median ${med(times).toFixed(2)} ms`)
  }
}

// ----------------------------------------------------------------- tissue --
{
  const cage=(sign)=>makeCage({
    apex:new Vector3(0.055*sign,1.20,0.10),
    normal:new Vector3(0,0,1),
    tangent:new Vector3(1,0,0),
    width:0.075,height:0.095,depth:0.055,points:[],sign,
    mu:550,damping:6,support:0.05,gravity:9.81,
  })
  const cages=[cage(1),cage(-1)]
  const jointNames=['hips','spine_03','spine_04','spine_05','neck_01','head']
  const J=jointNames.length
  const rest={rotations:new Float32Array(4*J),joints:new Float32Array(3*J)}
  for(let j=0;j<J;j++)rest.rotations[4*j+3]=1
  const body={jointNames}
  const motion=cageMotion(body,rest,cages,'spine_04')
  const NATIVE=cages.length*27*3
  const state={positions:new Float64Array(NATIVE),velocities:new Float64Array(NATIVE),goals:[]}
  const driver=jointNames.indexOf('spine_04')
  const poseAt=(t)=>{
    const q=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),0.6*Math.sin(t*3))
    const up=new Vector3(Math.sin(t*2)*0.04,Math.cos(t*4)*0.02,0)
    for(let j=0;j<J;j++){
      rest.joints[3*j]=up.x;rest.joints[3*j+1]=1.05+up.y;rest.joints[3*j+2]=0
      rest.rotations[4*j]=q.x;rest.rotations[4*j+1]=q.y;rest.rotations[4*j+2]=q.z;rest.rotations[4*j+3]=q.w
    }
    return {
      q:q.clone(),
      t:new Vector3(rest.joints[3*driver],rest.joints[3*driver+1],rest.joints[3*driver+2]),
      frame:{rotations:rest.rotations,joints:rest.joints,positions:new Float32Array(30)},
    }
  }
  // Seek: the JavaScript motion resets through pair.reset; the engine does the
  // same 50-step settle at the frame it is resetting onto.
  const start=poseAt(0)
  motion.apply(start.frame,0,true)
  const settled=await nativeTissueFrame(cages,state,[{rotation:start.q,translation:start.t}],0,true)
  if(!settled){check('tissue settle',false,'engine did not answer')}
  else{
    state.positions.set(settled.positions);state.velocities.set(settled.velocities)
    state.goals=cages.map(c=>{
      const g=new Float64Array(c.rest.length*3)
      c.rest.forEach((p,i)=>{
        const v=p.clone().applyQuaternion(start.q).add(start.t)
        g[3*i]=v.x;g[3*i+1]=v.y;g[3*i+2]=v.z
      })
      return g
    })
    // `snapshot()` interleaves each node's pos and velocity (`nodes.flatMap(p=>
    // [p.pos,p.velocity])`), so node `i` lives at vector 27+2i, not 27+i.
    const s=motion.snapshot()
    let bad=0,max=0
    for(let c=0;c<2;c++)for(let i=0;i<27;i++){
      const base=6+3*(1+81*c+27+2*i)
      for(let k=0;k<3;k++){const d=Math.abs(s[base+k]-state.positions[3*(27*c+i)+k]);if(d>1e-6)bad++;max=Math.max(max,d)}
    }
    check('tissue settle vs shipped pair.reset',bad===0,`suspicious=${bad} max_abs_delta=${max}`)
    // 600 frames of a moving torso, mirrored substep by substep. The motion
    // remembers the seek frame, so the mirror starts there too.
    let lastQ=start.q.clone(),lastT=start.t.clone()
    let worst=0,worstVel=0
    const times=[]
    for(let k=1;k<=600;k++){
      const time=k/60
      const {q,t,frame:f}=poseAt(time)
      motion.apply(f,time,false)
      const dt=1/60,count=Math.max(1,Math.ceil(dt*180-1e-6))
      const substeps=[]
      for(let j=1;j<=count;j++){
        const rq=new Quaternion().slerpQuaternions(lastQ,q,j/count)
        const tt=new Vector3().lerpVectors(lastT,t,j/count)
        substeps.push({rotation:rq,translation:tt})
      }
      lastQ=q.clone();lastT=t.clone()
      const r0=performance.now()
      const answer=await nativeTissueFrame(cages,state,substeps,dt/count,false)
      times.push(performance.now()-r0)
      if(!answer){check(`tissue frame ${k}`,false,'engine dropped the frame');break}
      state.positions.set(answer.positions);state.velocities.set(answer.velocities)
      const snap=motion.snapshot()
      for(let c=0;c<2;c++)for(let i=0;i<27;i++){
        for(let k2=0;k2<3;k2++){
          if(i<9)continue
          const posBase=6+3*(1+81*c+27)+6*i,velBase=posBase+3
          worst=Math.max(worst,Math.abs(snap[posBase+k2]-state.positions[3*(27*c+i)+k2]))
          worstVel=Math.max(worstVel,Math.abs(snap[velBase+k2]-state.velocities[3*(27*c+i)+k2]))
        }
        // Mirror the goal the solver ended the frame on, for the next request.
        const goal=new Float64Array(27*3)
        for(let i2=0;i2<27;i2++){
          const v=cages[c].rest[i2].clone().applyQuaternion(q).add(t)
          goal[3*i2]=v.x;goal[3*i2+1]=v.y;goal[3*i2+2]=v.z
        }
        state.goals[c]=goal
      }
    }
    check('tissue 600 frames moving torso',worst<1e-6&&worstVel<1e-4,
      `max_pos_delta=${worst.toExponential(2)} max_vel_delta=${worstVel.toExponential(2)}`)
    console.log(`     round trip 600 frames: median ${med(times).toFixed(2)} ms`)
  }
}
// ------------------------------------------------------------- stream adopt --
// The interactive path: cageMotion streams every playback frame through the
// engine and adopts the answer, re-anchoring its `last` to the answer's
// state-time. Latency may change *when* an answer lands, never where the
// state lands - so each streamed snapshot is compared, by the state-time it
// carries, against a pure-JavaScript twin in three regimes: answers on time,
// answers always late, and the latency clearing mid-playback (re-lock).
{
  const jointNames=['hips','spine_03','spine_04','spine_05','neck_01','head']
  const J=jointNames.length,driver=jointNames.indexOf('spine_04')
  globalThis.window={} // soft-body.js streams where a window exists, as in the tab
  const cage=s=>makeCage({apex:new Vector3(0.055*s,1.20,0.10),normal:new Vector3(0,0,1),
    tangent:new Vector3(1,0,0),width:0.075,height:0.095,depth:0.055,points:[],sign:s,
    mu:550,damping:6,support:0.05,gravity:9.81})
  const mk=()=>{const r={rotations:new Float32Array(4*J),joints:new Float32Array(3*J)}
    for(let j=0;j<J;j++)r.rotations[4*j+3]=1
    return {rest:r,cages:[cage(1),cage(-1)]}}
  const sway=(r,t)=>{
    const q=new Quaternion().setFromAxisAngle(new Vector3(0.22,0.95,0.21).normalize(),0.35*Math.sin(t*2.1))
    q.toArray(r.rotations,4*driver)
    for(let j=0;j<J;j++){r.joints[3*j]=0.01*Math.sin(t*3+j);r.joints[3*j+1]=1+j*0.12;r.joints[3*j+2]=0.02*Math.cos(t*2)}
    return {rotations:r.rotations,joints:r.joints,positions:new Float32Array(30)}
  }
  const nodes=a=>{const o=[];for(let c=0;c<2;c++)for(let i=6+3*(1+81*c+27);i<6+3*(1+81*c+81);i++)o.push(a[i]);return o}
  const nap=ms=>new Promise(r=>setTimeout(r,ms))
  const realFetch=globalThis.fetch; let delayMs=0
  globalThis.fetch=(url,init)=>String(url).includes('/compute/tissue') // simulate a stall:
    ?nap(delayMs).then(()=>realFetch(url,init))                         // answers 25 ms late
    :realFetch(url,init)
  const run=async switchAt=>{
    const {rest:rS,cages:cS}=mk(); const st=cageMotion({jointNames},rS,cS,'spine_04')
    globalThis.HUMANOIT_COMPUTE_NATIVE='off' // the twin integrates in JavaScript alone
    const {rest:rJ,cages:cJ}=mk(); const js=cageMotion({jointNames},rJ,cJ,'spine_04')
    delete globalThis.HUMANOIT_COMPUTE_NATIVE
    st.apply(sway(rS,0),0,true); js.apply(sway(rJ,0),0,true); await nap(120) // seek settles first
    const ref=new Map(),key=s=>s[0].toFixed(9) // snapshots carry their state-time
    const cap=()=>{const s=js.snapshot();if(s)ref.set(key(s),nodes(s))}
    cap()
    let worst=0,matched=0,tail=0
    for(let k=1;k<=300;k++){
      if(switchAt>0&&k===switchAt)delayMs=0 // the jitter clears; the stream must re-lock
      const t=k/60
      st.apply(sway(rS,t),t,false); js.apply(sway(rJ,t),t,false); cap()
      await nap(6); cap()
      const s=st.snapshot(),want=ref.get(key(s))
      if(want){matched++;let w=0;const now=nodes(s)
        for(let i=0;i<want.length;i++)w=Math.max(w,Math.abs(now[i]-want[i]))
        worst=Math.max(worst,w)
        if(switchAt>0&&k>switchAt+10)tail=Math.max(tail,w)}
    }
    return {matched,worst,tail:switchAt>0?tail:worst}
  }
  for(const [mode,switchAt,limit,label] of [[0,-1,1e-9,''],[25,-1,2e-3,'late answers'],[25,150,1e-9,'latency clears']]){
    delayMs=mode
    const r=await run(switchAt)
    check(`tissue stream adopt vs JavaScript${label?' ('+label+')':''}`,r.matched>280&&r.tail<limit,
      `matched=${r.matched}/300 worst=${r.worst.toExponential(2)} tail=${r.tail.toExponential(2)}`)
  }
  globalThis.fetch=realFetch; delete globalThis.window
}

if(child)child.kill()
console.log(fail.length?`FAIL ${fail.join(', ')}`:'ok  all gates')
process.exitCode=fail.length?1:0
