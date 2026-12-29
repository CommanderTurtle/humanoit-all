import {layer} from '../extremities/nail-seat.js'
import {normals,patchNormals,smooth} from '../math/mesh.js'

// Viewport geometry for the areolae, nipples and vulva. Two subdivision
// passes take the ~12 mm body edges to ~3 mm in these regions only, and two
// more take the nipple itself below 1 mm. Heights
// are defined in neutral anchor metres and pushed along the posed normal, so
// the relief follows body sliders and poses. The fitted vertex IDs, rig,
// clothing and export are unchanged.

export const anatomyDefaults={areola:1,nipple:1,puff:1,cone:0,height:1,areolaCrease:0,areolaEdge:0,nippleCrease:0,labia:1,mons:0}

// Radial profile of one areola and nipple, in metres at a radius r from
// the nipple axis. Proportions follow a measured adult reference: a nipple
// ~11 mm across and ~4.5 mm high with a rounded cap, on an areola mound
// ~2 mm high that fades out ~20 mm from the axis. f holds the factors from
// anatomySettings. Negative heights turn the nipple inward.
// Profile calibrated against BHUNP/CBBE anatomical measurements: a smooth
// ~1.9 mm areola mound fading out ~21 mm from the axis, and a rounded ~4.8 mm
// nipple dome with a soft collar fillet so there is no pinch ring around it.
// Supports periareolar border crease/edge shaping and
// nipple-base sulcus indentation. Negative heights turn the nipple inward.
export function nippleRelief(r,f){
  const A=f.areola??1,N=f.nipple??1,H=f.height??1,rn=.0058*N,ra=.017*A
  const edge=f.areolaEdge??0,ac=Math.max(0,f.areolaCrease??0),nc=Math.max(0,f.nippleCrease??0)
  // BHUNP-calibrated areola mound: a broad, pillowy super-Gaussian cushion
  // (full across the areola with a soft continuous roll-off into the breast
  // dome) instead of a center-peaked Gaussian tent.
  const softMound=Math.exp(-((r/(.90*ra))**2.6))*(1-smooth(.80*ra,1.30*ra,r))
  const crispMound=1-smooth((.84+.04*Math.max(0,edge))*ra,(1.06-.04*Math.max(0,edge))*ra,r)
  const wideMound=Math.exp(-((r/(1.04*ra))**2.2))*(1-smooth(.60*ra,1.38*ra,r))
  const mound=edge>=0?softMound+(crispMound-softMound)*edge:softMound+(wideMound-softMound)*(-edge)
  let h=.0021*Math.max(0,f.puff??1)*mound
  // Periareolar rim indentation (sulcus) and subtle inner rim highlight lip.
  if(ac>0){
    const wA=(.16-.045*edge)*ra
    h-=.0014*ac*Math.exp(-(((r-1.02*ra)/wA)**2))
    h+=.00045*ac*Math.exp(-(((r-.84*ra)/(.15*ra))**2))
  }
  // Smooth C2 dome-cone under the nipple (zero derivative at both r=0 and r=ra
  // so high Areola cone settings never kink or distort the nipple collar).
  if(f.cone>0&&r<ra)h+=.0042*f.cone*Math.pow(1-(r/ra)**2,1.5)
  // Nipple-to-areola base indentation groove (collar sulcus).
  if(nc>0)h-=.0011*nc*Math.exp(-(((r-1.06*rn)/(.24*rn))**2))
  const point=Math.max(0,f.point??0)
  if(H>0)h+=.0048*H*(1-smooth((.55-.3*point)*rn,(1.32-.2*point)*rn,r))*(1-(.3+.3*point)*Math.min(1,r/rn)**2)
  // Inverted: a narrower pit with a raised lip where the nipple folds in.
  else if(H<0)h+=.006*H*(1-smooth(.2*rn,.85*rn,r))-.0008*H*Math.exp(-(((r-rn)/(.35*rn))**2))
  return h
}

// Local 3D orthonormal tangent-plane distance from a nipple centre in neutral
// metres, compensated for BOTH horizontal yaw (cosA/sinA) AND vertical pitch
// (cosP/sinP) on the neutral surface plus anisotropic skin stretch (aniso) so
// the areola and nipple stay circular even under max Gravity or large sizes.
function nippleDist(x,y,z,cx,cy,f){
  const ax=Math.abs(x),cosA=f?.cosA??1,sinA=f?.sinA??0,sinP=f?.sinP??0,cosP=Math.sqrt(Math.max(0,1-sinP*sinP))
  const cz=f?.cz??z,aniso=f?.aniso??1
  const dx=ax-cx,dy=y-cy,dz=z-cz
  const du=(dx*cosA-dz*sinA)*aniso
  const dn0=dx*sinA+dz*cosA
  const dv=(dy*cosP-dn0*sinP)/aniso
  const dn=dy*sinP+dn0*cosP,rt=Math.hypot(du,dv)
  const dnW=.35+.65*smooth(.025,.055,rt)
  return Math.hypot(rt,dnW*dn)
}

// The part of the relief that belongs to the nipple itself. It stands along
// one shared axis, so it stays upright on a slope instead of splaying.
export function nippleStem(x,y,z,nip,k){
  if(z<=.03)return 0
  const f=(x<0?k?.right:k?.left)??anatomyDefaults
  const r=nippleDist(x,y,z,x<0?nip.z:nip.x,x<0?nip.w:nip.y,f)
  return nippleRelief(r,f)-nippleRelief(r,{...f,height:0})
}

// Axis of each nipple on the posed body: the mean skin normal within 15 mm
// of its centre, turned by the tilt setting. The refined mesh and garment
// clearance both use it, so cloth follows the nipple it covers.
export function nippleAxes(anchor,n,nip,k){
  const axes=[[0,0,0],[0,0,0]]
  for(const i of breastList(anchor)){
    const j=3*i,s=anchor[j]<0?1:0
    if(Math.hypot(Math.abs(anchor[j])-(s?nip.z:nip.x),anchor[j+1]-(s?nip.w:nip.y))<.015)
      for(let c=0;c<3;c++)axes[s][c]+=n[j+c]
  }
  for(const [s,a] of axes.entries()){
    const len=Math.hypot(...a)
    if(!len){a.splice(0,3,0,0,1);continue}
    a[0]/=len;a[1]=a[1]/len+.7*((s?k?.right:k?.left)?.tilt??0);a[2]/=len
    const tilted=Math.hypot(...a)
    for(let c=0;c<3;c++)a[c]/=tilted
  }
  return axes
}

// Height in metres at a neutral point. nip holds left x,y and right x,y.
// k.left/k.right hold the factors from anatomySettings. Positive x is the
// left side.
export function anatomyHeight(x,y,z,nip,k){
  const ax=Math.abs(x),f=(x<0?k?.right:k?.left)??anatomyDefaults
  let h=0
  if(z>.03){
    const cx=x<0?nip.z:nip.x,cy=x<0?nip.w:nip.y
    h+=nippleRelief(nippleDist(x,y,z,cx,cy,f),f)
  }
  const along=(1-smooth(.806,.834,y))*smooth(-.018,-.006,z)*(1-smooth(.15,.17,z))
  if(along>0){
    // Rounded labia either side of a shallow midline groove.
    h+=along*(.0024*Math.max(0,f.labia??1)*Math.exp(-(((ax-.0095)/.0068)**2))-.0016*Math.exp(-((ax/.0026)**2)))
  }
  // Mons: one mound across the midline, so both sides share one amount.
  const mons=.5*((k?.left?.mons??0)+(k?.right?.mons??0))
  if(mons&&z>-.01)h+=.0045*mons*Math.exp(-((ax/.034)**2)-(((y-.838)/.024)**2))*smooth(-.01,.02,z)
  return h
}

// Neutral radius of the moving breast region, in 1 cm steps so that slider
// drags only rebuild the patch when the areola outgrows it.
const reach=f=>Math.ceil(Math.max(.035,.02*1.7*(f?.areola??1),.0058*1.5*(f?.nipple??1))*100+1)/100

// Neutral radius around the nipple that is refined twice more. An 11 mm
// nipple would otherwise be two or three faces wide, a spike instead of a
// rounded tip. A crisp or creased areola rim needs the same, unless it is so
// wide that the first passes already follow it. The margin covers half a
// step of the centre.
const detail=f=>{
  const tip=.0058*1.45*(f?.nipple??1),rim=1.22*.017*(f?.areola??1)
  const wide=(f?.areolaEdge>0||f?.areolaCrease>0)&&rim<.062?rim:0
  return Math.ceil(Math.max(tip,wide)*200+.8)/200
}

// Base vertices that may move, with a margin so the fade reaches zero
// before the coarse mesh resumes.
function region(x,y,z,nip,rl,rr,mons){
  const ax=Math.abs(x)
  if(z>.03){
    const cx=x<0?nip.z:nip.x,cy=x<0?nip.w:nip.y,r=x<0?rr:rl
    if((ax-cx)**2+(y-cy)**2<r*r)return true
  }
  return ax<.032&&y<.85&&y>.6&&z>-.035&&z<.19||mons&&ax<.075&&y>.78&&y<.9&&z>-.01
}

// Centre each areola on the anatomical pole of the shaped 3D breast globe.
// Instead of a fixed world ray (which anchors the nipple even as the breast
// rotates, tilts, or droops), each side uses its dynamic (globeYaw, globePitch)
// pole direction from anatomySettings so the nipple & areola glide smoothly
// across the 3D breast surface with rotation, tilt, gravity, splay, and cleavage.
const lists=new WeakMap()
function breastList(anchor){
  if(!lists.has(anchor))lists.set(anchor,[...Array(anchor.length/3).keys()].filter(i=>{
    const x=Math.abs(anchor[3*i]),y=anchor[3*i+1],z=anchor[3*i+2]
    return x>.012&&x<.175&&y>1.07&&y<1.38&&z>.042
  }))
  return lists.get(anchor)
}
function placeNipples(anchor,rest,anatomy){
  const breastVerts=breastList(anchor)
  const rays=['left','right'].map(side=>{
    const f=anatomy?.[side]
    const yaw=f?.globeYaw??(30*Math.PI/180),pitch=f?.globePitch??(9*Math.PI/180)
    const cp=Math.cos(pitch)
    return [cp*Math.sin(yaw),Math.sin(pitch),cp*Math.cos(yaw)]
  })
  // A weighted centre of the furthest skin along each breast's dynamic globe
  // pole (aligned with the ribcage's ~34° outward breast normal), so the nipple
  // lands naturally on the breast apex and glides smoothly across the 3D globe.
  const tip=(r,i,s)=>{
    const [rx,ry,rz]=rays[s]
    return Math.abs(r[3*i])*rx+r[3*i+1]*ry+r[3*i+2]*rz
  }
  const minZ=[Infinity,Infinity],maxZ=[-Infinity,-Infinity]
  for(const i of breastVerts){
    const s=anchor[3*i]<0?1:0,z=rest[3*i+2]
    if(z<minZ[s])minZ[s]=z
    if(z>maxZ[s])maxZ[s]=z
  }
  const cut=[0,1].map(s=>minZ[s]+.25*(maxZ[s]-minZ[s]))
  const far=[-Infinity,-Infinity],sum=[[0,0,0,0],[0,0,0,0]]
  for(const i of breastVerts){const s=anchor[3*i]<0?1:0;if(rest[3*i+2]>=cut[s])far[s]=Math.max(far[s],tip(rest,i,s))}
  for(const i of breastVerts){
    const s=anchor[3*i]<0?1:0
    if(rest[3*i+2]<cut[s])continue
    const w=Math.exp((tip(rest,i,s)-far[s])/.005),c=sum[s]
    c[0]+=w*Math.abs(anchor[3*i]);c[1]+=w*anchor[3*i+1];c[2]+=w*anchor[3*i+2];c[3]+=w
  }
  const nip=[.0725,1.242,.0725,1.242],nipZ=[.11,.11],best=[-1,-1]
  const nearest=s=>{
    let found=-1,d=Infinity
    for(const i of breastVerts){
      if((anchor[3*i]<0?1:0)!==s)continue
      const e=(Math.abs(anchor[3*i])-nip[2*s])**2+(anchor[3*i+1]-nip[2*s+1])**2
      if(e<d){d=e;found=i}
    }
    return found
  }
  for(const [s,c] of sum.entries())if(c[3]){
    nip[2*s]=c[0]/c[3];nip[2*s+1]=c[1]/c[3];nipZ[s]=c[2]/c[3];best[s]=nearest(s)
  }
  // How much the bust sliders stretch the skin around each tip, separated
  // into horizontal and vertical components relative to the sternum.
  sternum??=[...Array(anchor.length/3).keys()].filter(i=>Math.abs(anchor[3*i])<.012&&anchor[3*i+1]>1.2&&anchor[3*i+1]<1.32&&anchor[3*i+2]>0)
  const ref=stretchAround(anchor,rest,sternum,sternum[sternum.length>>1]).iso
  const frames=best.map((b,s)=>{
    if(b<0)return {iso:1,aniso:1,cosA:1,sinA:0,sinP:0,cz:nipZ[s]}
    const {cosA,sinA,sinP}=tangentFrame(anchor,breastVerts,b,s)
    const {iso,su,sv}=stretchAround(anchor,rest,breastVerts,b,cosA,sinA,sinP)
    const aniso=Math.max(.45,Math.min(2.2,Math.sqrt(su/Math.max(.15,sv))))
    return {iso:iso/ref,aniso,cosA,sinA,sinP,cz:anchor[3*b+2]}
  })
  // Position sliders are millimetres on the shaped breast. Move the neutral
  // centre by the unstretched amount and refit the 3D tangent frame so
  // the nipple & areola stay circular and undistorted wherever they sit.
  for(const [s,side] of ['left','right'].entries()){
    const f=anatomy?.[side],k=Math.max(.5,frames[s].iso)
    if(best[s]<0||!f?.lift&&!f?.spread)continue
    nip[2*s]+=(f.spread??0)/k;nip[2*s+1]+=(f.lift??0)/k
    best[s]=nearest(s)
    if(best[s]>=0){
      const {cosA,sinA,sinP}=tangentFrame(anchor,breastVerts,best[s],s)
      const {iso,su,sv}=stretchAround(anchor,rest,breastVerts,best[s],cosA,sinA,sinP)
      frames[s].iso=iso/ref
      frames[s].aniso=Math.max(.45,Math.min(2.2,Math.sqrt(su/Math.max(.15,sv))))
      frames[s].cosA=cosA;frames[s].sinA=sinA;frames[s].sinP=sinP;frames[s].cz=anchor[3*best[s]+2]
    }
  }
  return {nip,best,frames}
}
let sternum
// Fit an orthonormal 3D tangent frame (horizontal yaw cosA/sinA and vertical
// pitch sinP) on the neutral surface around vertex b, so tangent-plane distance
// tracks steep lower slopes under max Gravity without vertical oval smear.
function tangentFrame(anchor,list,b,side){
  const bx=Math.abs(anchor[3*b]),by=anchor[3*b+1],bz=anchor[3*b+2]
  let xx=0,xz=0
  for(const i of list){
    if((anchor[3*i]<0?1:0)!==side)continue
    const dx=Math.abs(anchor[3*i])-bx,dy=anchor[3*i+1]-by,dz=anchor[3*i+2]-bz
    if(Math.abs(dy)>.016)continue
    const r2=dx*dx+dz*dz
    if(r2>.0001&&r2<.0012){xx+=dx*dx;xz+=dx*dz}
  }
  let cosA=1,sinA=0
  if(xx>=1e-8){
    const slope=Math.max(-1.2,Math.min(1.2,xz/xx)),len=Math.hypot(1,slope)
    cosA=1/len;sinA=-slope/len
  }
  // Fit vertical pitch dn0/dy along the horizontal-rotated normal dn0.
  let yy=0,yn=0
  for(const i of list){
    if((anchor[3*i]<0?1:0)!==side)continue
    const dx=Math.abs(anchor[3*i])-bx,dy=anchor[3*i+1]-by,dz=anchor[3*i+2]-bz
    const du=dx*cosA-dz*sinA,dn0=dx*sinA+dz*cosA
    if(Math.abs(du)>.016)continue
    const r2=dy*dy+dn0*dn0
    if(r2>.0001&&r2<.0014){yy+=dy*dy;yn+=dy*dn0}
  }
  let sinP=0
  if(yy>=1e-8){
    const pSlope=Math.max(-1.2,Math.min(1.2,yn/yy)),pLen=Math.hypot(1,pSlope)
    sinP=-pSlope/pLen
  }
  return {cosA,sinA,sinP}
}
function stretchAround(anchor,rest,list,b,cosA=1,sinA=0,sinP=0){
  let sum=0,count=0,uSum=0,uW=0,vSum=0,vW=0
  const sign=anchor[3*b]<0?-1:1,bx=anchor[3*b],by=anchor[3*b+1],bz=anchor[3*b+2]
  const cosP=Math.sqrt(Math.max(0,1-sinP*sinP))
  const dist=(r,i)=>Math.hypot(r[3*i]-r[3*b],r[3*i+1]-r[3*b+1],r[3*i+2]-r[3*b+2])
  for(const i of list){
    const d=dist(anchor,i)
    if(d>.008&&d<.030){
      const ratio=dist(rest,i)/d
      const rw=Math.exp(-(((d-.016)/.011)**2))
      sum+=rw*ratio;count+=rw
      const dx=sign*(anchor[3*i]-bx),dy=anchor[3*i+1]-by,dz=anchor[3*i+2]-bz
      const du=dx*cosA-dz*sinA,dn0=dx*sinA+dz*cosA
      const dv=dy*cosP-dn0*sinP,dn=dy*sinP+dn0*cosP
      const rt=Math.hypot(du,dv),dnW=.35+.65*smooth(.025,.055,rt)
      const rNeu=Math.hypot(rt,dnW*dn)
      const r2=du*du+dv*dv
      if(r2>1e-7&&rNeu>1e-5){
        const rTan=dist(rest,i)/rNeu
        const wu=rw*(du*du/r2),wv=rw*(dv*dv/r2)
        uSum+=wu*rTan;uW+=wu;vSum+=wv*rTan;vW+=wv
      }
    }
  }
  const iso=count?sum/count:1
  return {iso,su:uW?uSum/uW:iso,sv:vW?vSum/vW:iso}
}
// Areola and nipple radii are defined on the neutral body. Divide out the
// bust stretch so a 300% breast keeps a believable nipple, letting the areola
// grow a little with it, then apply the user's own scale.
function anatomyShape(m,frames){
  const shape={}
  for(const [j,side] of ['left','right'].entries()){
    const f=m.anatomy?.[side]??{},fr=frames[j],s=Math.max(.5,fr.iso)
    // On the shaped breast the areola grows as stretch^0.3 and the nipple
    // only as stretch^0.15, while a fuller areola sits a little flatter.
    shape[side]={stretch:s,aniso:fr.aniso,cosA:fr.cosA,sinA:fr.sinA,sinP:fr.sinP??0,cz:fr.cz,
      areola:(f.areola??1)*s**-.7,nipple:(f.nipple??1)*s**-.85,
      puff:(f.puff??1)/(1+.15*Math.max(0,s-1)),cone:f.cone??0,
      areolaCrease:f.areolaCrease??0,areolaEdge:f.areolaEdge??0,nippleCrease:f.nippleCrease??0,
      height:(f.height??1)*s**.15,point:f.point??0,tilt:f.tilt??0,
      labia:f.labia??1,mons:f.mons??0,hue:f.hue??0,tone:f.tone??0}
  }
  return shape
}
// Placement and shape for one posed frame, shared by the skin, the
// refined mesh and garment clearance.
const frames=new WeakMap()
export function anatomyFrame(anchor,m){
  if(frames.has(m))return frames.get(m)
  const {nip,best,frames:nf}=placeNipples(anchor,m.restPositions,m.anatomy)
  const info={nip,best,shape:anatomyShape(m,nf)}
  frames.set(m,info)
  return info
}

export function createAnatomyMesh(body){
  let bound,wide
  const {anchor}=body,base=anchor.length/3
  // Neutral position of every refined vertex.
  function neutral({count,parents}){
    const rest=new Float32Array(3*count)
    rest.set(anchor)
    for(let i=base,j=0;i<count;i++,j+=2){
      const a=3*parents[j],b=3*parents[j+1],k=3*i
      for(let c=0;c<3;c++)rest[k+c]=.5*(rest[a+c]+rest[b+c])
    }
    return rest
  }
  // The wide region changes less often than the small one inside it.
  function spread(source,nip,key,rl,rr,mons){
    const start=source?.count??base,mask=new Uint8Array(start)
    for(let i=0;i<base;i++)if(region(anchor[3*i],anchor[3*i+1],anchor[3*i+2],nip,rl,rr,mons))mask[i]=1
    // New vertices of an earlier patch are selected when both parents are.
    if(source)for(let i=base,j=0;i<start;i++,j+=2)mask[i]=mask[source.parents[j]]&mask[source.parents[j+1]]
    const patch=layer(body,source,mask)
    return {source,key,patch,mask,rest:neutral(patch)}
  }
  function bind(source,nip,key,wideKey,rl,rr,mons,tl,tr){
    if(!wide||wide.source!==source||wide.key!==wideKey)wide=spread(source,nip,wideKey,rl,rr,mons)
    const start=source?.count??base,{mask}=wide,near=new Uint8Array(wide.patch.count)
    for(let i=0;i<near.length;i++){
      const x=wide.rest[3*i],s=x<0,r=s?tr:tl
      if(wide.rest[3*i+2]>.03&&(Math.abs(x)-(s?nip.z:nip.x))**2+(wide.rest[3*i+1]-(s?nip.w:nip.y))**2<r*r)near[i]=1
    }
    const patch=layer(body,wide.patch,near)
    const {count,triangles}=patch,rest=neutral(patch)
    const moving=[]
    for(let i=0;i<count;i++)if(i<start?mask[i]:true)moving.push(i)
    const isMoving=new Uint8Array(count)
    for(const i of moving)isMoving[i]=1
    const faces=[]
    for(let k=0;k<triangles.length;k+=3){
      const a=triangles[k],b=triangles[k+1],c=triangles[k+2]
      if(isMoving[a]||isMoving[b]||isMoving[c])faces.push(a,b,c)
    }
    const fan=Uint32Array.from(faces)
    const offsets=Uint32Array.from(new Set(faces),i=>3*i)
    const scratch=new Float32Array(3*count),flat=new Float32Array(3*count)
    patch.seated={positions:patch.positions.subarray(0,3*base),normals:patch.normals.subarray(0,3*base)}
    return {source,key,patch,rest,moving,fan,offsets,scratch,flat,start,base}
  }
  function update(frame,source,nip,shape){
    const rl=reach(shape?.left),rr=reach(shape?.right)
    const mons=!!(shape?.left?.mons||shape?.right?.mons),tl=detail(shape?.left),tr=detail(shape?.right)
    // The wide region follows the nipple in 1 cm steps, the small one in 5 mm.
    const steps=n=>[nip.x,nip.y,nip.z,nip.w].map(v=>Math.round(v*n)),wideKey=[...steps(100),rl,rr,mons].join()
    const key=[wideKey,...steps(200),tl,tr].join()
    if(!bound||bound.source!==source||bound.key!==key)bound=bind(source,nip,key,wideKey,rl,rr,mons,tl,tr)
    const {patch,rest,moving,fan,offsets,scratch,flat,start,base}=bound
    const {positions:p,normals:n,parents,count}=patch
    if(source){p.set(source.positions.subarray(0,3*start));n.set(source.normals.subarray(0,3*start))}
    else{p.set(frame.positions);n.set(frame.normals)}
    // Phong midpoints keep the subdivided surface round before relief.
    for(let i=start,j=2*(start-base);i<count;i++,j+=2){
      const a=3*parents[j],b=3*parents[j+1],k=3*i
      const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
      const da=(x*n[a]+y*n[a+1]+z*n[a+2])*.125,db=(x*n[b]+y*n[b+1]+z*n[b+2])*.125
      let len=0
      for(let c=0;c<3;c++){
        p[k+c]=.5*(p[a+c]+p[b+c])+db*n[b+c]-da*n[a+c]
        n[k+c]=n[a+c]+n[b+c];len+=n[k+c]**2
      }
      len=Math.sqrt(len)||1
      for(let c=0;c<3;c++)n[k+c]/=len
    }
    // The relief only adds the change it makes to the fine-mesh normal, so
    // flat skin keeps the posed body shading and the region has no edge.
    patchNormals(p,fan,offsets,flat)
    // Each nipple stands along the mean normal of the skin around it.
    const axes=nippleAxes(body.anchor,n,nip,shape)
    for(const i of moving){
      const k=3*i,h=anatomyHeight(rest[k],rest[k+1],rest[k+2],nip,shape)
      const stem=nippleStem(rest[k],rest[k+1],rest[k+2],nip,shape),a=axes[rest[k]<0?1:0],base_=h-stem
      for(let c=0;c<3;c++)p[k+c]+=base_*n[k+c]+stem*a[c]
    }
    patchNormals(p,fan,offsets,scratch)
    // Only moving vertices have their whole fan in the list.
    for(const i of moving){
      const k=3*i
      for(let c=0;c<3;c++)n[k+c]+=scratch[k+c]-flat[k+c]
      const len=Math.hypot(n[k],n[k+1],n[k+2])||1
      n[k]/=len;n[k+1]/=len;n[k+2]/=len
    }
    return patch
  }
  return {update,dispose(){bound=wide=null}}
}

// Keep close-fitting garments over the raised nipples. Every garment vertex
// near a tip looks up its exact point on the posed skin, and through it the
// same neutral radius the relief is drawn at. Skin does not stretch evenly
// around a full breast, so a posed distance would miss one side of the areola.
// Where the relief would break through, the vertex is lifted over it plus a
// fabric gap. A tent from the tip bridges the hollow next to the nipple.
//
// slack is the clearance a stretch top keeps over the whole refined area. Its
// broad panels span up to 3 cm in one flat face, and the refined skin is
// rounder than the body it was fitted to. Other garments pass 0 and stay
// exactly as fitted wherever they already clear the skin.
// skin returns the contact tree of the posed body. It is only asked for when
// some fabric is close enough. Returns true when anything moved.
export function clearNipples(positions,body,frame,skin,{gap=.0012,slack=0}={}){
  const {anchor,triangles:t}=body
  if(!anchor||!frame?.restPositions)return false
  // A motion worker can defer the surface normals until its last solve.
  const {nip,best,shape}=anatomyFrame(anchor,frame),p=frame.positions,n=frame.normals??normals(p,t)
  const axes=nippleAxes(anchor,n,{x:nip[0],y:nip[1],z:nip[2],w:nip[3]},shape)
  let moved=false,tree
  for(const [s,side] of ['left','right'].entries()){
    const b=3*best[s],f=shape[side]
    if(b<0)continue
    const tip=.0058*f.nipple,H=Math.max(0,nippleRelief(0,f))
    const end=Math.max(tip+.0075,1.1*.0165*f.areola)+.006,refined=reach(f)
    // The refined skin ends one body edge beyond its region.
    const relief=r=>Math.max(nippleRelief(r,f),H*(1-smooth(.5*tip,end,r)))+slack*(1-smooth(refined+.008,refined+.020,r))
    const edge=slack?Math.max(end,refined+.020):end,limit=(1.6*edge*f.stretch+.02)**2
    // A tilted or leaning nipple puts its tip beside the centre. Clear both.
    const stem=Math.max(0,nippleRelief(0,f)-nippleRelief(0,{...f,height:0})),a=axes[s]
    const nb=[n[b],n[b+1],n[b+2]],len=Math.hypot(...nb)||1
    const tipX=nip[2*s]+(s?-1:1)*stem*(a[0]-nb[0]/len),tipY=nip[2*s+1]+stem*(a[1]-nb[1]/len)
    for(let k=0;k<positions.length;k+=3){
      const x=positions[k],y=positions[k+1],z=positions[k+2]
      if((x-p[b])**2+(y-p[b+1])**2+(z-p[b+2])**2>limit)continue
      tree??=skin()
      if(!tree.closest(x,y,z,.03,null))continue
      const g=tree.dx*tree.nx+tree.dy*tree.ny+tree.dz*tree.nz
      if(g>.02)continue
      const i=3*t[tree.face],j=3*t[tree.face+1],l=3*t[tree.face+2],u=tree.u,v=tree.v,w=1-u-v
      const at=(a,c)=>w*a[i+c]+u*a[j+c]+v*a[l+c],ax=at(anchor,0)
      if((ax<0?1:0)!==s)continue
      // Skin closer than 0.3 mm to the cloth already shows through when drawn.
      const ay=at(anchor,1),az=at(anchor,2)
      const need=Math.max(relief(nippleDist(ax,ay,az,nip[2*s],nip[2*s+1],f)),relief(nippleDist(ax,ay,az,tipX,tipY,f)))+.0003-g
      if(need<=0)continue
      const nx=at(n,0),ny=at(n,1),nz=at(n,2),lift=(need+(slack?0:gap*smooth(0,.001,need)))/(Math.hypot(nx,ny,nz)||1)
      positions[k]+=lift*nx;positions[k+1]+=lift*ny;positions[k+2]+=lift*nz
      moved=true
    }
  }
  return moved
}

// Relax split-mesh UVs across the breasts when breast sliders stretch the
// skin. Each interior UV vertex moves smoothly toward its inverse-stretch-
// weighted neighbour average (preserving the authored rest-UV residual so
// neutral breasts stay bit-identical). Seam vertices and region borders stay
// pinned, and a 2D area guard prevents any UV triangle from inverting.
const uvGraphs=new WeakMap()
function breastUVGraph(body){
  if(uvGraphs.has(body))return uvGraphs.get(body)
  const {anchor,baseIndex,indices}=body
  if(!anchor||!baseIndex||!indices){uvGraphs.set(body,null);return null}
  const n=baseIndex.length,weldedCounts=new Uint8Array(anchor.length/3)
  for(let i=0;i<n;i++)weldedCounts[baseIndex[i]]++
  // Interior breast UV vertices: inside the breast box and not on a UV seam.
  const weight=new Float32Array(n),active=[]
  for(let i=0;i<n;i++){
    const w=baseIndex[i]
    if(weldedCounts[w]!==1)continue
    const x=Math.abs(anchor[3*w]),y=anchor[3*w+1],z=anchor[3*w+2]
    const mask=smooth(.012,.038,x)*smooth(.188,.152,x)*smooth(1.08,1.125,y)*smooth(1.38,1.335,y)*smooth(.048,.085,z)
    if(mask>0){weight[i]=mask;active.push(i)}
  }
  const adj=new Map(),faces=new Map()
  for(const i of active){adj.set(i,new Set());faces.set(i,[])}
  for(let k=0;k<indices.length;k+=3){
    const a=indices[k],b=indices[k+1],c=indices[k+2]
    if(weight[a]){adj.get(a).add(b);adj.get(a).add(c);faces.get(a).push(a,b,c)}
    if(weight[b]){adj.get(b).add(a);adj.get(b).add(c);faces.get(b).push(a,b,c)}
    if(weight[c]){adj.get(c).add(a);adj.get(c).add(b);faces.get(c).push(a,b,c)}
  }
  const nodes=active.map(i=>{
    const nbrs=[...adj.get(i)],wi=3*baseIndex[i]
    const baseLen=nbrs.map(j=>{
      const wj=3*baseIndex[j]
      return Math.max(1e-5,Math.hypot(anchor[wj]-anchor[wi],anchor[wj+1]-anchor[wi+1],anchor[wj+2]-anchor[wi+2]))
    })
    return {i,w:weight[i],wi,nbrs,baseLen,tris:Uint32Array.from(faces.get(i))}
  }).filter(node=>node.nbrs.length>=3&&node.nbrs.length===node.tris.length/3)
  const graph={nodes,baseIndex}
  uvGraphs.set(body,graph)
  return graph
}

export function relaxBreastUVs(body,restPositions,baseUV,outUV){
  outUV.set(baseUV)
  const graph=breastUVGraph(body)
  if(!graph||!restPositions||!graph.nodes.length)return false
  const {nodes,baseIndex}=graph,{anchor}=body
  // Quick exit when breasts are undeformed.
  let maxDisp=0
  for(let k=0;k<nodes.length;k+=6){
    const wi=nodes[k].wi
    const d=Math.hypot(restPositions[wi]-anchor[wi],restPositions[wi+1]-anchor[wi+1],restPositions[wi+2]-anchor[wi+2])
    if(d>maxDisp)maxDisp=d
  }
  const drive=smooth(.002,.02,maxDisp)
  if(!drive)return false
  // Precompute rest-UV residual per node so undeformed stretch=1 is an exact fixed point.
  const resU=new Float32Array(nodes.length),resV=new Float32Array(nodes.length)
  const triSign=nodes.map(({tris})=>{
    const s=new Int8Array(tris.length/3)
    for(let t=0,j=0;t<tris.length;t+=3,j++){
      const a=2*tris[t],b=2*tris[t+1],c=2*tris[t+2]
      const area=(baseUV[b]-baseUV[a])*(baseUV[c+1]-baseUV[a+1])-(baseUV[b+1]-baseUV[a+1])*(baseUV[c]-baseUV[a])
      s[j]=area>0?1:area<0?-1:0
    }
    return s
  })
  const weights=nodes.map(({wi,nbrs,baseLen},idx)=>{
    let su=0,sv=0
    const w=new Float32Array(nbrs.length)
    for(let k=0;k<nbrs.length;k++){
      const j=nbrs[k],wj=3*baseIndex[j]
      su+=baseUV[2*j];sv+=baseUV[2*j+1]
      const len=Math.max(1e-5,Math.hypot(restPositions[wj]-restPositions[wi],restPositions[wj+1]-restPositions[wi+1],restPositions[wj+2]-restPositions[wi+2]))
      // Weight inversely by stretch so stretched 3D edges claim proportionally more UV space.
      const stretch=Math.max(.5,Math.min(3,len/baseLen[k]))
      w[k]=1/stretch
    }
    const ni=nodes[idx].i
    resU[idx]=baseUV[2*ni]-su/nbrs.length
    resV[idx]=baseUV[2*ni+1]-sv/nbrs.length
    return w
  })
  const nextU=new Float32Array(nodes.length),nextV=new Float32Array(nodes.length)
  for(let pass=0;pass<8;pass++){
    for(let idx=0;idx<nodes.length;idx++){
      const {i,w:mask,nbrs}=nodes[idx],wt=weights[idx]
      let su=0,sv=0,sw=0
      for(let k=0;k<nbrs.length;k++){
        const j=2*nbrs[k],wk=wt[k]
        su+=wk*outUV[j];sv+=wk*outUV[j+1];sw+=wk
      }
      const targetU=su/sw+resU[idx],targetV=sv/sw+resV[idx]
      const step=.55*mask*drive
      nextU[idx]=outUV[2*i]+step*(targetU-outUV[2*i])
      nextV[idx]=outUV[2*i+1]+step*(targetV-outUV[2*i+1])
    }
    // Commit only moves that keep every incident UV triangle strictly oriented.
    for(let idx=0;idx<nodes.length;idx++){
      const {i,tris}=nodes[idx],signs=triSign[idx]
      const oldU=outUV[2*i],oldV=outUV[2*i+1]
      outUV[2*i]=nextU[idx];outUV[2*i+1]=nextV[idx]
      let ok=true
      for(let t=0,j=0;t<tris.length;t+=3,j++){
        if(!signs[j])continue
        const a=2*tris[t],b=2*tris[t+1],c=2*tris[t+2]
        const area=(outUV[b]-outUV[a])*(outUV[c+1]-outUV[a+1])-(outUV[b+1]-outUV[a+1])*(outUV[c]-outUV[a])
        if(area*signs[j]<=1e-12){ok=false;break}
      }
      if(!ok){outUV[2*i]=oldU;outUV[2*i+1]=oldV}
    }
  }
  return true
}
