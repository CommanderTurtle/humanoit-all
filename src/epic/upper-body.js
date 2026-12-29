import {clamp,smooth,topology,normals} from '../math/mesh.js'
import {armBone,armCarry} from '../survey/correct.js'
import {readMeasures,tapeSamples} from './tapes.js'
import {updateHelpers} from './bind.js'
import {upperBodyStrength} from './posture.js'
export {upperBodyStrength}

// Base refinement for feminine bodies: slightly lower shoulders, an upper back
// that wraps around the rib cage instead of standing out behind the arm, and a
// forearm that runs evenly into the back of the hand. It belongs to the
// solved identity and runs once, below every sculpt, so authored edits, DNA
// comparisons and garment fits all start from the same surface.
const drop=.006,back=.007,outer=.007,yoke=.007,cap=.005
const bell=(v,w)=>Math.exp(-((v/w)**2))

// Material coordinates along each limb, from the neutral template. The joint
// archive is in centimetres while anchors are in metres.
const cache=new WeakMap()
function limbs(data){
  if(cache.has(data))return cache.get(data)
  const a=data.anchor,sides=[],wrist=[]
  const at=id=>3*data.jointNames.indexOf(id)
  const segment=(start,end)=>{
    const o=[0,1,2].map(c=>data.jointBase[start+c]*.01),d=[0,1,2].map(c=>data.jointBase[end+c]*.01-o[c])
    const l2=d[0]*d[0]+d[1]*d[1]+d[2]*d[2]
    return i=>{
      const x=a[i]-o[0],y=a[i+1]-o[1],z=a[i+2]-o[2],t=(x*d[0]+y*d[1]+z*d[2])/l2,c=clamp(t,0,1)
      return [t,Math.hypot(x-c*d[0],y-c*d[1],z-c*d[2])]
    }
  }
  for(const s of [1,-1]){
    const tag=s===1?'_l':'_r',shoulder=at('upperarm'+tag),elbow=at('lowerarm'+tag),hand=at('hand'+tag)
    if(shoulder<0||elbow<0||hand<0)continue
    const upper=segment(shoulder,elbow),fore=segment(elbow,hand),bicep=[],forearm=[]
    for(let i=0;i<a.length;i+=3){
      if(a[i]*s<.18||a[i+1]<.78)continue
      const [tu,ru]=upper(i),wu=ru<.085?smooth(.30,.60,tu)*smooth(1.05,.82,tu):0
      if(wu>0)bicep.push(i,tu,wu)
      const [t,r]=fore(i)
      if(r>.085)continue
      const w=smooth(-.05,.18,t)*smooth(1.24,1.02,t),soft=smooth(.68,.88,t)*smooth(1.12,.96,t)
      if(w>0)forearm.push(i,t,w)
      if(soft>0)wrist.push(i/3,soft)
    }
    sides.push({s,shoulder,elbow,hand,bicep,forearm})
  }
  const result={sides,wrist}
  cache.set(data,result)
  return result
}

export function refineUpperBody(data,rest,{strength=upperBodyStrength(rest.values),preview=false}={}){
  if(!strength)return rest
  const a=data.anchor,p=rest.positions.slice(),joints=rest.joints.slice()
  for(let i=0;i<p.length;i+=3){
    const x=Math.abs(a[i]),y=a[i+1],z=a[i+2]
    p[i+1]-=strength*drop*armCarry(x,y)
    // One bump at the shoulder blades that is gone by the neck base. The back
    // keeps its curve, and this stays off the skeleton.
    if(z<.01&&x<.245&&y>1.1&&y<1.475)
      p[i+2]+=strength*back*bell(y-1.352,.075)*smooth(1.475,1.405,y)*smooth(.01,-.075,z)*smooth(.245,.045,x)
    if(z>.005||x>.31||y<1.05||y>1.49)continue
    // Wrap the outer back forward around the rib cage and ease the slope from
    // the neck to the shoulder blade. The ridge of the blade itself stays.
    const rear=strength*smooth(.005,-.06,z)
    const wrap=outer*rear*bell(y-1.37,.085)*smooth(.05,.135,x)*smooth(.20,.125,x)*smooth(1.485,1.415,y)
    const slope=yoke*rear*bell(y-1.425,.042)*(.35+.65*smooth(.02,.08,x))*smooth(.14,.095,x)*smooth(1.49,1.45,y)
    // Fill the rear of the shoulder cap so that it meets the back.
    const fill=cap*strength*smooth(-.012,-.06,z)*bell(x-.198,.034)*bell(y-1.345,.052)
    p[i]-=Math.sign(a[i])*.15*wrap
    p[i+2]+=wrap+slope-fill
  }
  for(let i=3;i<joints.length;i+=3)
    joints[i+1]-=strength*drop*armCarry(Math.abs(data.jointBase[i])*.01,data.jointBase[i+1]*.01,armBone.test(data.jointNames[i/3]))

  const {sides,wrist}=limbs(data)
  for(const {s,shoulder,elbow,hand,bicep,forearm} of sides){
    const axis=(start,end)=>[0,1,2].map(c=>joints[end+c]-joints[start+c])
    // Fill the pinch between the biceps and the elbow.
    const u=axis(shoulder,elbow),l2=u[0]*u[0]+u[1]*u[1]+u[2]*u[2]
    for(let k=0;k<bicep.length;k+=3){
      const i=bicep[k],t=clamp(bicep[k+1],0,1),f=.03*strength*bicep[k+2]
      const x=p[i]-joints[shoulder]-t*u[0],y=p[i+1]-joints[shoulder+1]-t*u[1],z=p[i+2]-joints[shoulder+2]-t*u[2]
      const along=(x*u[0]+y*u[1]+z*u[2])/l2
      p[i]+=f*(x-along*u[0]);p[i+1]+=f*(y-along*u[1]);p[i+2]+=f*(z-along*u[2])
    }
    // Section axes: A points out of the back of the hand on both arms, B toward
    // the thumb. Taper the back of the distal forearm. The palm side keeps its
    // volume, so the wrist reshapes more than it shrinks.
    const v=axis(elbow,hand),len=Math.hypot(...v),ux=v[0]/len,uy=v[1]/len,uz=v[2]/len,q=Math.hypot(ux,uy)
    const ax=-s*uy/q,ay=s*ux/q,bx=-s*uz*ay,by=s*uz*ax,bz=s*(ux*ay-uy*ax)
    for(let k=0;k<forearm.length;k+=3){
      const i=forearm[k],t=forearm[k+1],w=strength*forearm[k+2],c=clamp(t,0,1)
      const x=p[i]-joints[elbow]-c*v[0],y=p[i+1]-joints[elbow+1]-c*v[1],z=p[i+2]-joints[elbow+2]-c*v[2]
      const pa=x*ax+y*ay,pb=x*bx+y*by+z*bz
      const flare=bell(t-.22,.20),dorsal=smooth(-.004,.014,pa)*smooth(.45,.78,t)*smooth(1,.84,t)
      const taper=w*smooth(1.14,.92,t)
      // What is left of the drop used to sit in the last 15 mm before the wrist,
      // where it read as a dark crease. Spread it over 6 cm: lower the end of the
      // forearm, most of all over the ulna, and raise the back of the hand. Fade
      // slowly around both edges, or the crease only moves to the side.
      const mm=(t-1)*len*1000,face=.001*w*smooth(-.012,.014,pa)*smooth(.050,.016,Math.abs(pb)),ulna=smooth(.004,-.022,pb)
      const even=face*(bell(mm-19,14)+.7*ulna*bell(mm-13,11)-1.6*bell(mm+12,14)-1.9*ulna*bell(mm+16,14))
      const da=even-pa*taper*(.05*flare+.19*dorsal),db=-pb*taper*(.02*flare+.04*dorsal)
      p[i]+=da*ax+db*bx;p[i+1]+=da*ay+db*by;p[i+2]+=db*bz
    }
  }
  if(wrist.length)relax(p,data,wrist,.55*strength)
  updateHelpers(data,p,joints)

  const cm=Float32Array.from(p,v=>100*v),n=normals(p,data.triangles)
  const samples=preview&&rest.samples?rest.samples:tapeSamples(data,cm,n)
  return {...rest,positions:p,joints,normals:n,samples,values:readMeasures(data,samples,cm,rest.raw)}
}

// One uniform Laplacian pass blends the taper into the hand. More passes only
// shrink the wrist and sharpen the bone they were meant to soften.
function relax(p,data,ids,amount){
  const {offsets,neighbors}=data.topology??=topology(p.length/3,data.triangles)
  const q=new Float32Array(ids.length/2*3)
  for(let k=0,j=0;k<ids.length;k+=2,j+=3){
    const v=ids[k],start=offsets[v],end=offsets[v+1],t=amount*ids[k+1]
    for(let c=0;c<3;c++){
      let sum=0
      for(let n=start;n<end;n++)sum+=p[3*neighbors[n]+c]
      q[j+c]=p[3*v+c]+t*(sum/(end-start)-p[3*v+c])
    }
  }
  for(let k=0,j=0;k<ids.length;k+=2,j+=3)for(let c=0;c<3;c++)p[3*ids[k]+c]=q[j+c]
}
