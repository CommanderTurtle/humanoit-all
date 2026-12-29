// The JavaScript half of the duel: build the same chest dome as main.blood,
// run the shipped `formGrid` from the merged fork, and compare its grid against
// the Blood run. The comparison is the point: this exits non-zero unless the
// two agree, so a green run is proof and not a log line.
import {readFileSync} from 'node:fs'
import {formGrid} from '../../src/epic/breast-form.js'

const NS=60,NY=68
const [nArg='150',repsArg='51',file='grid.txt']=process.argv.slice(2)
const n=+nArg,reps=+repsArg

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

const data=dome(n,0.30,0.30-0.14)
const center=3*(((n>>1)*(n+1))+(n>>1))
const run=()=>formGrid(data,center,1)
for(let k=0;k<3;k++)run()
const times=[]
let out=run()
for(let k=0;k<reps;k++){
  const t=process.hrtime.bigint()
  out=run()
  times.push(Number(process.hrtime.bigint()-t))
}
times.sort((a,b)=>a-b)
let cells=0
for(const k of out.tri)if(k>=0)cells++
const best=times[0],median=times[reps>>1]
console.log(`js     n=${n} best_ns=${best} median_ns=${median} cells=${cells} tris=${n*n*2}`)

// Same cull/raster decisions, counted, to line the two ports up cell by cell.
function probe(data,center,sign){
  const S0=-0.13,S1=0.165,Y0=-0.17,Y1=0.165,STEP=0.005,COS=0.87,SIN=0.49
  const a=data.anchor,t=data.triangles,cx=sign*a[center],cy=a[center+1],cz=a[center+2]
  let accepted=0,tested=0
  for(let k=0;k<t.length;k+=3){
    const q=[]
    for(let e=0;e<3;e++){
      const i=3*t[k+e],x=sign*a[i]-cx,y=a[i+1]-cy,z=a[i+2]-cz
      q.push([COS*x-SIN*z,y,SIN*x+COS*z,sign*a[i]])
    }
    const [A,B,C]=q
    if(A[3]>0.2||A[3]<-0.05||A[2]<-0.16)continue
    accepted++
    const s0=Math.min(A[0],B[0],C[0]),s1=Math.max(A[0],B[0],C[0])
    const y0=Math.min(A[1],B[1],C[1]),y1=Math.max(A[1],B[1],C[1])
    if(s1<S0||s0>S1||y1<Y0||y0>Y1)continue
    const det=(B[0]-A[0])*(C[1]-A[1])-(C[0]-A[0])*(B[1]-A[1])
    if(Math.abs(det)<1e-12||sign*det<=0)continue
    for(let j=Math.max(0,Math.ceil((y0-Y0)/STEP));j<=Math.min(NY-1,(y1-Y0)/STEP);j++)
      for(let i=Math.max(0,Math.ceil((s0-S0)/STEP));i<=Math.min(NS-1,(s1-S0)/STEP);i++){
        tested++
      }
  }
  return {accepted,tested,a0:a[0],ac:a[center],cx,cy}
}
const p=probe(data,center,1)
console.log(`js     accepted=${p.accepted} tested=${p.tested} a0=${p.a0} a_center=${p.ac} center_xy=${p.cx},${p.cy}`)

let text
try{text=readFileSync(file,'utf8').split('\n')}
catch{throw Error(`${file} is missing: run \`./pilot-par ${n} 41 ${file}\` first`)}
const head=text[0]
// A grid file dumped for another n compares against the wrong dome.
const tris=/\btris (\d+)/.exec(head)
if(!tris)throw Error(`${file} has no triangle count in its head line: ${head}`)
if(+tris[1]!==n*n*2)throw Error(`${file} was dumped for ${tris[1]} triangles, not the ${n*n*2} of n=${n}; re-run ./pilot-par ${n} <reps> ${file}`)
const rows=text.slice(1,1+NS*NY).map(line=>line.split(' ').map(Number))
const mid=text.slice(1+NS*NY,1+NS*NY+NY).map(Number)
let triDiff=0,both=0,bOnly=0,jOnly=0,maxUv=0,maxMid=0
for(let o=0;o<NS*NY;o++){
  const b=rows[o][0]>=0,j=out.tri[o]>=0
  if(b&&j){if(rows[o][0]!==out.tri[o])triDiff++;both++}
  else if(b)bOnly++
  else if(j)jOnly++
  maxUv=Math.max(maxUv,Math.abs(rows[o][1]-out.bary[2*o]),Math.abs(rows[o][2]-out.bary[2*o+1]))
}
for(let j=0;j<NY;j++)maxMid=Math.max(maxMid,Math.abs(mid[j]-out.mid[j]))
console.log(`match  both=${both} differing_tri=${triDiff} blood_only=${bOnly} js_only=${jOnly} max_bary_delta=${maxUv.toExponential(2)} max_mid_delta=${maxMid.toExponential(2)}`)
console.log(`blood  ${head}`)
console.log(`js     tri_last=${out.tri[NS*NY-1]} cells=${NS*NY}`)
process.exitCode=triDiff||bOnly||jOnly||maxUv>1e-6||maxMid>1e-6?1:0
