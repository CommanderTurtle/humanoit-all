import {clamp,contact,smooth} from '../math/mesh.js'

// Target form for a full or round breast, built from its meridians.
//
// Growing the surface along Z over a fixed footprint cannot make a round
// breast: the ball ends up on a neck, and any fade written in X cuts the inner
// side into a straight edge, so the outline reads as a kidney. Here each
// direction around the breast is one curve instead. It starts at the front,
// follows a sphere, leaves it at an angle that depends on the direction, and
// runs through a fillet into the ribs. The sphere is centred level with the
// sternum, so its equator meets the chest and there is nothing to pinch.
//
//   above     leaves early and falls in a long slope from the collarbone
//   midline   follows the circle down to the sternum, so the cleavage is a
//             valley between two arcs
//   side      stays on the sphere past its equator, wider than the ribs
//   below     turns under and meets the ribs in a short, crisp fold

const RAD=Math.PI/180,COS=.87,SIN=.49 // chest tangent and normal, about 29 degrees out
const S0=-.13,S1=.165,Y0=-.17,Y1=.165,STEP=.005,NS=Math.round((S1-S0)/STEP)+1,NY=Math.round((Y1-Y0)/STEP)+1
const POLE_S=-.012,POLE_Y=-.012,AXIS=18*RAD
const CLEAR=.012
// Half the distance kept between the two sides.
export const MIDLINE=.0008
const AX=Math.sin(AXIS),AZ=Math.cos(AXIS)

// The neutral skin as a regular grid over the chest tangent plane. Every cell
// keeps its triangle, so the same material point can be read on any body.
export function formGrid(data,center,sign){
  const a=data.anchor,t=data.triangles,cx=sign*a[center],cy=a[center+1],cz=a[center+2]
  const tri=new Int32Array(NS*NY).fill(-1),bary=new Float32Array(NS*NY*2),top=new Float32Array(NS*NY).fill(-Infinity)
  for(let k=0;k<t.length;k+=3){
    const q=[]
    for(let e=0;e<3;e++){
      const i=3*t[k+e],x=sign*a[i]-cx,y=a[i+1]-cy,z=a[i+2]-cz
      q.push([COS*x-SIN*z,y,SIN*x+COS*z,sign*a[i]])
    }
    const [A,B,C]=q
    if(A[3]>.2||A[3]<-.05||A[2]<-.16)continue
    const s0=Math.min(A[0],B[0],C[0]),s1=Math.max(A[0],B[0],C[0]),y0=Math.min(A[1],B[1],C[1]),y1=Math.max(A[1],B[1],C[1])
    if(s1<S0||s0>S1||y1<Y0||y0>Y1)continue
    const det=(B[0]-A[0])*(C[1]-A[1])-(C[0]-A[0])*(B[1]-A[1])
    if(Math.abs(det)<1e-12||sign*det<=0)continue
    for(let j=Math.max(0,Math.ceil((y0-Y0)/STEP));j<=Math.min(NY-1,(y1-Y0)/STEP);j++)
      for(let i=Math.max(0,Math.ceil((s0-S0)/STEP));i<=Math.min(NS-1,(s1-S0)/STEP);i++){
        const s=S0+i*STEP-A[0],y=Y0+j*STEP-A[1]
        const u=(s*(C[1]-A[1])-(C[0]-A[0])*y)/det,v=((B[0]-A[0])*y-s*(B[1]-A[1]))/det
        if(u<-1e-5||v<-1e-5||u+v>1.00001)continue
        const h=A[2]+u*(B[2]-A[2])+v*(C[2]-A[2]),o=j*NS+i
        if(h>top[o]){top[o]=h;tri[o]=k;bary[2*o]=u;bary[2*o+1]=v}
      }
  }
  // Tangent coordinate of the midline at each height.
  const mid=new Float32Array(NY)
  for(let j=0;j<NY;j++){
    let best=Infinity
    for(let i=0;i<NS;i++){
      const o=j*NS+i;if(tri[o]<0)continue
      const x=sign*a[3*t[tri[o]]]*(1-bary[2*o]-bary[2*o+1])+sign*a[3*t[tri[o]+1]]*bary[2*o]+sign*a[3*t[tri[o]+2]]*bary[2*o+1]
      if(Math.abs(x)<best){best=Math.abs(x);mid[j]=S0+i*STEP-x/COS}
    }
  }
  return {tri,bary,mid}
}

function sampler(data,grid,p,sign){
  const t=data.triangles,{tri,bary}=grid,n=NS*NY,Q=new Float32Array(3*n).fill(NaN)
  for(let o=0;o<n;o++){
    const k=tri[o];if(k<0)continue
    const i=3*t[k],j=3*t[k+1],l=3*t[k+2],u=bary[2*o],v=bary[2*o+1],w=1-u-v
    Q[3*o]=sign*(w*p[i]+u*p[j]+v*p[l]);Q[3*o+1]=w*p[i+1]+u*p[j+1]+v*p[l+1];Q[3*o+2]=w*p[i+2]+u*p[j+2]+v*p[l+2]
  }
  return (s,y,out)=>{
    const f=clamp((s-S0)/STEP,0,NS-1.001),g=clamp((y-Y0)/STEP,0,NY-1.001),i=f|0,j=g|0,u=f-i,v=g-j,o=j*NS+i
    for(let c=0;c<3;c++)out[c]=(1-v)*((1-u)*Q[3*o+c]+u*Q[3*o+3+c])+v*((1-u)*Q[3*(o+NS)+c]+u*Q[3*(o+NS)+3+c])
    return Number.isFinite(out[0]+out[1]+out[2])
  }
}

// Four values, up, down, side and midline, blended smoothly around the breast.
const around=(v,c,s)=>(s>0?v[0]:v[1])*s*s+(c>0?v[2]:v[3])*c*c
export const mix=(a,b,t)=>a+(b-a)*t

// Share of the final shape taken from this form. Below about a third of a
// size, and at the roundness of an ordinary sculpt, the body's own shape is kept.
export function formAmount({size=0,roundness=0,shapeProfile=0}){
  const big=size/100,vol=big<=1?big:1+.65*(big-1)
  const grown=smooth(.35,1.15,vol),round=smooth(.20,.80,roundness/100),chosen=smooth(0,.60,shapeProfile/100)
  return {vol,round,amount:1-(1-grown)*(1-round)*(1-chosen)}
}

// Sliders that bend the meridians themselves. Added on top as displacements
// they would dent the sphere instead of changing the shape.
export const formSliders=['size','roundness','shapeProfile','topSlope','cleavage','gravity','upperWidth','upperWidthIn','upperWidthOut','innerSlope']

// The profiles as changes to the same curve, so any two of them blend into a
// breast: size of the base, depth against width, height, the four leaving
// angles in degrees, reach above, and fullness of the upper slope.
//                  base  deep  height   up down side mid  reach  full
const PROFILES=[
  [               1.00, 1.00, .000,     0,  0,  0,  0, .000,  .00], // Natural Pear
  [               1.05,  .97, .003,    34,  8, 14, 12,-.002,  .05], // Full Globe
  [               1.05,  .98,-.015,   -10, 10,  6,  2, .008, -.30], // Heavy Pendulous
  [                .93,  .94, .006,    12, -8, -6,  0,-.010,  .10], // Athletic Compact
  [                .97, 1.06, .012,    16, -4,  0, 10, .006,  .65]  // Sculpted Push-Up
]
function profileAt(percent){
  const at=clamp(percent/100,0,4),k=Math.min(3,Math.floor(at)),t=smooth(0,1,at-k)
  return PROFILES[k].map((x,i)=>mix(x,PROFILES[k+1][i],t))
}

// Move the points of one side to the form. `p` holds the body before any
// breast edit, `out` the shape to blend from. Returns how firmly each point is
// held by the ribs, so other sliders fade out where the breast is attached,
// with the sphere it used.
export function shapeForm(data,patch,p,out,settings){
  const {vol,round,amount}=formAmount(settings)
  if(!amount)return null
  const held=new Float32Array(patch.growth.length),hangs=new Float32Array(patch.growth.length).fill(-1),inside=new Float32Array(patch.growth.length),rim=new Float32Array(patch.growth.length),corner=[];let n=0
  // Roundness has the last word: at 100% every profile is the same sphere and
  // only its height on the chest still differs.
  const [base,deepen,height,...turn]=profileAt(settings.shapeProfile||0),free=1-round
  const [up,down,side,inner,higher,fill]=turn
  // A small breast has little weight to drop.
  const heavy=smooth(-.30,.70,vol)
  const slope=clamp((settings.topSlope||0)/100+free*fill,-1.2,1.3),full=Math.max(0,slope),lean=Math.max(0,-slope)
  const gather=clamp((settings.cleavage||0)/100,-1,1),press=Math.max(0,gather)
  // Weight lowers the whole breast on a fixed attachment: the upper slope draws
  // out long and the lower side hangs over the fold.
  const load=clamp((settings.gravity||0)/100,-1,1)*(.35+.65*heavy),sag=Math.max(0,load),rise=Math.max(0,-load)
  const {growth,sign,center}=patch,grid=patch.grid??=formGrid(data,patch.center,patch.sign),read=sampler(data,grid,p,sign),v3=()=>[0,0,0]
  const pole=v3(),chest=v3(),V=Math.max(0,vol)
  const midAt=y=>{const g=clamp((y-Y0)/STEP,0,NY-1.001),j=g|0;return grid.mid[j]+(g-j)*(grid.mid[j+1]-grid.mid[j])}
  read(POLE_S,POLE_Y,pole)
  // Depth of a natural breast in front of the sternum, then the radius of the
  // cap that covers its base. Past a hemisphere the radius grows with depth.
  let tip=pole[2];for(const s of [-.045,-.035,-.025])if(read(s,POLE_Y,chest))tip=Math.max(tip,chest[2])
  read(midAt(POLE_Y),POLE_Y,chest)
  const lead=Math.max(.02,tip-chest[2]+.0315*vol)
  // An unrounded breast is deeper than it is wide once it outgrows its base.
  const cap=(lead*lead+.0036)/(2*lead),k=.008,deep=.80*lead
  const natural=deep+k*Math.log1p(Math.exp((cap-deep)/k))
  const long=mix((1+.24*smooth(.060,.100,lead))*deepen,1,round)
  const globe=.064+.052*Math.tanh(vol/1.7)
  // A pressed breast swells a little, since its volume stays the same.
  const R=mix(natural*base,globe,round)*(1+.030*press*press)
  const Cz=mix(chest[2]+lead-natural*base*long,chest[2],round)-.006*sag
  // A shallow breast is a cap: it leaves the sphere at the angle set by its
  // depth over its base, never reaches the equator, and is only as wide as
  // that base.
  const shallow=mix(Math.min(1,2*Math.atan(lead/.060)/(90*RAD)),1,round),wide=R*Math.sin(90*RAD*shallow)
  // Two circles need their own room, so a bigger pair moves apart.
  const own=sign*p[center]-.022,need=wide+mix(.010,.004,round)
  const near=own+.010*Math.max(0,-gather)
  // A cap turns about the middle of its base, in front of the sphere centre.
  const apart=near-AX*R*Math.cos(90*RAD*shallow)+.006*Math.log1p(Math.exp((need-near)/.006))
  // Cleavage brings the pair together until the spheres overlap across the
  // midline. pressMidline() turns that overlap into a flat contact.
  const Cx=apart-press*contact(Math.max(0,apart-mix(.78,.74,round)*wide),.050)
  // The upper chest carries the breast. Growth goes down, not over the collarbone.
  const over=wide-mix(.070,.078,round)
  const level=pole[1]+mix(-.002,.004,round)+height*mix(1,.4,round)*(height<0?heavy:1)-.006*Math.log1p(Math.exp(over/.006))
  const Cy=level-.036*sag*smooth(-.3,1.6,vol)+.024*rise
  // A full upper slope leaves the sphere near the front and runs out level
  // before it comes down to the chest. A lean one drops early and sweeps in.
  const above=mix(26+free*up,70,round)-mix(8,26,round)*sag+10*rise,crest=mix(above,mix(24,40,round),Math.min(1,full))
  const leave=[mix(crest,mix(20,46,round),Math.min(1,lean)),mix(90+down*(down>0?heavy:1),98,round)+12*sag-6*rise,mix(92+side,112,round),mix(mix(66+inner,82,round),86,press)].map(x=>x*RAD*shallow)
  const reach=[clamp(mix(.108,.106,round)+.005*V+free*higher+.012*full+.010*round*smooth(.075,.105,R),.09,.130),clamp(mix(.050,.050,round)+.62*Math.max(0,pole[1]-level+wide-.060)+.008*press,.046,.112),Math.max(.066,clamp(.098+.10*Math.max(0,wide-.06),.09,.108)-.4*smooth(.105,.080,R)*(apart-Cx)),0]
  // Fillet handles: a long soft slope above, a short one in the fold.
  const from=[.62+.62*full-.22*Math.min(1,lean),.34,.55,.40+.15*press],to=[Math.max(.25,.62-.30*full+.30*lean),.30,.50,.45+.35*press]
  const A=v3(),B=v3(),P=v3(),D=v3()
  // Upper slope width: at each height the slope widens toward the breadth the
  // breast has at its middle. With cleavage both sides then meet in the same
  // plane as the globes, all the way up. Inner slope fills the inner flank.
  const wideIn=clamp(((settings.upperWidth||0)+(settings.upperWidthIn||0))/100,-1,1),wideOut=clamp(((settings.upperWidth||0)+(settings.upperWidthOut||0))/100,-1,1)
  const flank=clamp((settings.innerSlope||0)/100,-1,1),ridge=Cx+R*AX*long
  read(POLE_S,POLE_Y+reach[0],A);const crown=Math.max(.04,A[1]-Cy)
  const widen=(X,Y,t)=>{
    if(!wideIn&&!wideOut&&!flank)return X
    const h=(Y-Cy)/crown,off=X-ridge,body=smooth(1.0,.82,t),high=smooth(.02,.62,h)*smooth(1.02,.55,h)
    if(off<0){
      // Widening runs out gradually down the globe, or the contact would step
      // back at mid height. It ends well before the fold.
      const low=smooth(.15,-.45,h),ease=smooth(-.65,.60,h)*smooth(1.02,.55,h)*mix(1,smooth(.78,.45,t),low)
      const k=(wideIn>0?ease*wideIn*mix(.75,1.75,press):high*.32*wideIn)+(flank>0?mix(.14,.30,press):.16)*flank*smooth(-.75,-.1,h)*smooth(1.04,.80,h)
      if(k<=0)return X-off*-k*body
      // It may press a little past the midline, where the contact flattens it.
      return X-contact(-off*k*body,Math.max(0,X+mix(-.004,.010,press)))
    }
    return X+off*body*high*(wideOut>0?.38:.26)*wideOut
  }
  // Skin over the ribs is drawn along with a gathered breast, or the lower
  // inner side would have to double back to reach its old attachment. The
  // midline and the flank stay where they are.
  const drawn=.80*(apart-Cx)
  const slide=(s,y)=>{if(drawn<=0)return 0;const m=s-midAt(y);return drawn*smooth(0,.075,m)*smooth(.215,.11,m)*smooth(-.165,-.10,y)*smooth(.150,.095,y)}
  const skin=(s,y,o)=>read(s-slide(s,y),y,o)
  const square=2+Math.max(0,wideIn)*6*mix(.6,1,press)
  for(const {i,s,y} of growth){
    const ds=s-POLE_S,dy=y-POLE_Y,d=Math.hypot(ds,dy),c=d>1e-6?ds/d:1,q=d>1e-6?dy/d:0
    reach[3]=Math.max(.03,POLE_S-midAt(y)-.0035)
    // Wide upper slopes stay attached along the breastbone all the way up; the
    // ellipse becomes a rounded corner there.
    const pow=c<0&&q>0?square:2
    const E=pow===2?1/Math.sqrt(around(reach.map(x=>1/(x*x)),c,q)):((-c/reach[3])**pow+(q/reach[0])**pow)**(-1/pow),t=d/E
    held[n]=amount*smooth(.78,1.04,t);rim[n]=smooth(.70,1.02,t)
    // Below, toward the midline, the fold, the sternum and the contact meet.
    const w=amount*press*smooth(.66,.88,t)*smooth(1.40,1.12,t)*smooth(.15,-.35,c)*smooth(.25,-.15,q)
    if(w>.01)corner.push(i/3,w)
    let X=sign*p[i],Y=p[i+1],Z=p[i+2]
    if(t<1){
      skin(POLE_S+E*c,POLE_Y+E*q,A);skin(POLE_S+.90*E*c,POLE_Y+.90*E*q,B)
      // Sphere point and its outward tangent, about an axis turned slightly out.
      const on=(a,o,g)=>{const sn=Math.sin(a),cs=Math.cos(a);o[0]=Cx+R*(sn*c*AZ+long*cs*AX);o[1]=Cy+R*sn*q;o[2]=Cz+R*(long*cs*AZ-sn*c*AX)
        if(g){g[0]=cs*c*AZ-long*sn*AX;g[1]=cs*q;g[2]=-long*sn*AZ-cs*c*AX}}
      // Outward normal of the ribcage, and how far the sphere may go round
      // before it would pass behind the ribs it has to land on.
      const nl=Math.hypot(A[0],1.2*A[2])||1,N0=A[0]/nl,N2=1.2*A[2]/nl
      const front=g=>{on(g,P);return (P[0]-A[0])*N0+(P[2]-A[2])*N2}
      let th=around(leave,c,q)
      if(front(th)<CLEAR){let lo=.35,hi=th;for(let n=0;n<12;n++){const g=.5*(lo+hi);if(front(g)<CLEAR)hi=g;else lo=g};th=lo}
      on(th,P,D)
      // Past the midline the skin turns down along the contact, not through it.
      const cut=smooth(0,.004,MIDLINE-P[0])
      if(P[0]<MIDLINE)P[0]=MIDLINE
      if(cut){D[0]=mix(D[0],Math.max(0,D[0]),cut);const l=Math.hypot(...D)||1;for(let e=0;e<3;e++)D[e]/=l}
      const gap=Math.hypot(A[0]-P[0],A[1]-P[1],A[2]-P[2]),m0=gap*1.5*around(from,c,q),m1=gap*1.5*around(to,c,q)
      const bl=Math.hypot(A[0]-B[0],A[1]-B[1],A[2]-B[2])||1,T=[(A[0]-B[0])/bl,(A[1]-B[1])/bl,(A[2]-B[2])/bl]
      // Where the breast hangs past its attachment it enters the ribs head on.
      // Above, the chest always runs into it in one sweep.
      const hang=smooth(-.012,.010,(P[0]-A[0])*T[0]+(P[1]-A[1])*T[1]+(P[2]-A[2])*T[2])*smooth(.75,.15,q)*(c<0?1-.75*press*c*c*smooth(-.45,0,q):1)
      T[0]=mix(T[0],-N0,hang);T[1]=mix(T[1],0,hang);T[2]=mix(T[2],-N2,hang)
      const tl=Math.hypot(...T)||1;for(let e=0;e<3;e++)T[e]/=tl
      const curve=(u,o)=>{const u2=u*u,u3=u2*u,h0=2*u3-3*u2+1,h1=u3-2*u2+u,h2=3*u2-2*u3,h3=u3-u2
        for(let e=0;e<3;e++)o[e]=h0*P[e]+h1*m0*D[e]+h2*A[e]+h3*m1*T[e]}
      let L=0;const len=[0],a=v3(),b=[...P];for(let n=1;n<=8;n++){curve(n/8,a);L+=Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);len.push(L);b[0]=a[0];b[1]=a[1];b[2]=a[2]}
      // Even spacing along the whole curve keeps the triangles even too.
      const walk=t*(R*th+L)
      if(walk<=R*th)on(walk/R,a)
      else{const w=walk-R*th;let n=1;while(n<8&&len[n]<w)n++;curve((n-1+(w-len[n-1])/(len[n]-len[n-1]||1))/8,a)}
      Y=a[1];Z=a[2];X=widen(a[0],Y,t)
      if(q<0){hangs[n]=A[1];inside[n]=smooth(1,.86,t)}
      // Pinned against the other side, it no longer follows smaller edits.
      held[n]=1-(1-held[n])*(1-.85*amount*press*smooth(.030,.004,X))
    }else if(slide(s,y)>0&&read(s,y,B)&&skin(s,y,A)){X+=A[0]-B[0];Y+=A[1]-B[1];Z+=A[2]-B[2]}
    out[i]+=amount*(sign*X-out[i]);out[i+1]+=amount*(Y-out[i+1]);out[i+2]+=amount*(Z-out[i+2]);n++
  }
  return {held,rim,hangs,inside,corner,read,center:[Cx,Cy,Cz],radius:R,amount}
}

// Contact with the body. Where a breast hangs past its fold, the underside
// rests on the skin below it instead of sinking in.
export function restOnBody(p,patch,{hangs,inside,read,amount}){
  const {growth,sign}=patch,o=[0,0,0]
  for(let k=0;k<growth.length;k++){
    const {i,s,y}=growth[k];if(hangs[k]<0||p[i+1]>=hangs[k])continue
    // Find the body skin straight behind this point.
    const X=sign*p[i],Y=p[i+1];let u=s,v=y,miss=1
    for(let n=0;n<8;n++){
      if(!read(u,v,o)){miss=1;break}
      const dx=X-o[0],dy=Y-o[1];miss=Math.hypot(dx,dy);u+=dx/COS*.9;v+=dy*.9
    }
    const w=smooth(.012,.004,miss)*smooth(0,.006,hangs[k]-Y)*amount
    if(!w)continue
    // Eased, so the underside flattens gradually onto the belly.
    const ease=.006*inside[k]+.0005,above=p[i+2]-o[2]-.0025*inside[k]
    if(above<ease)p[i+2]+=w*((above<=-ease?0:(above+ease)**2/(4*ease))-above)
  }
}

// Contact between the two sides. Whatever has crossed the midline is laid flat
// against it, and the tissue it displaces swells around the edge of the
// contact. Each side stays in its own half, so no slider can push them through
// each other. A side that does not reach the midline is left exactly as it was.
export function pressMidline(p,patch,form,amount){
  const {growth,sign}=patch,{held,rim,center:[,cy,cz],radius:R}=form
  let deep=0
  for(const {i} of growth)deep=Math.max(deep,MIDLINE-sign*p[i])
  if(deep<=0)return null
  // The edge of the contact is rounded, more so the harder the press.
  // It spans about one mesh cell, or it would zigzag from vertex to vertex.
  const soft=Math.min(.014,.5*deep),d=Math.min(deep,.45*R)
  // Volume of the flattened cap, spread over the skin beside the contact.
  const swell=amount*Math.min(.13,d*d*(R-d/3)/(R*R*R))
  for(let k=0;k<growth.length;k++){
    const i=growth[k].i,u=sign*p[i]-MIDLINE
    const near=smooth(.95*R,0,u)*(1-held[k])*swell
    p[i+1]+=near*(p[i+1]-cy);p[i+2]+=near*Math.max(0,p[i+2]-cz)
    if(u<soft)p[i]=sign*(MIDLINE+(u<=-soft?0:(u+soft)**2/(4*soft)))
  }
  // Skin on and just outside the contact, for a last even smoothing.
  const band=[],full=amount*smooth(0,.006,deep)
  for(let k=0;k<growth.length;k++){
    const i=growth[k].i,w=full*smooth(.050,.012,sign*p[i])*smooth(.95,.55,rim[k])
    if(w>.01)band.push(i/3,w)
  }
  return band
}

// Smoothing eases the two sides slightly apart. Press them lightly together
// again, and keep every point on its own side.
export function keepSide(p,band,sign){
  const soft=.0015
  for(let k=0;k<band.length;k+=2){
    const i=3*band[k],x=sign*p[i],u=x-MIDLINE-.0028*Math.min(1,4*band[k+1])*smooth(.040,.006,x)
    p[i]=sign*(MIDLINE+(u<=-soft?0:u<soft?(u+soft)**2/(4*soft):u))
  }
}
