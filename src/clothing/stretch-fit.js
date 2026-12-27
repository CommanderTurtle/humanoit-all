import {jacketBuilder} from './jacket-builder.js'
import {foldClearance,foldDepth} from './fold-clearance.js'
import {bodyColliders} from './cloth-contact.js'
import {nightDesigns} from './night.js'
import {cutProjectGeometry} from './project-geometry.js'
import {normals} from '../math/mesh.js'
import {sandTop} from './sand-top.js'
import {sandShorts} from './sand-shorts.js'

export const stretchCuts={
  projectShoes:[cutProjectGeometry],projectProp:[cutProjectGeometry],projectGarment:[cutProjectGeometry],
  sandTop:[sandTop],sandShorts:[sandShorts],
  ...Object.fromEntries(Object.entries(nightDesigns).map(([type,design])=>[type,[design.cut]]))
}

export function cutPanels(body,ref,item,parts=stretchCuts[item.type]){
  const builder=jacketBuilder(ref)
  if(item.geometry||Object.hasOwn(nightDesigns,item.type))builder.occlusion=[]
  for(const part of parts)part(builder,body,ref,item)
  const cut=builder.finish()
  if(builder.occlusion){
    cut.occlusion=new Float32Array(cut.regions.length)
    builder.occlusion.forEach((v,i)=>cut.occlusion[i]=v)
  }
  return cut
}

// The drawn skin is rounded over its flat triangles. Where a large breast
// curves tightly between distant vertices it stands millimetres proud of them.
// Returns how much more room that takes at the last closest point. The normal
// clearance absorbs the first millimetre, and short edges never exceed it.
function rounding(tree,shade){
  const {positions:p,triangles:t,face:f,u,v}=tree
  // Only a mesh has faces to round. A plain distance field is exact already.
  if(!t)return 0
  const w=1-u-v,i=3*t[f],j=3*t[f+1],k=3*t[f+2]
  const long=(a,b)=>(p[a]-p[b])**2+(p[a+1]-p[b+1])**2+(p[a+2]-p[b+2])**2>.014*.014
  if(!long(i,j)&&!long(j,k)&&!long(k,i))return 0
  const n=shade()
  // Same edge curve as the refined skin in studio/anatomy-mesh.js.
  const rise=(a,b)=>{
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2],lean=c=>n[c]*tree.nx+n[c+1]*tree.ny+n[c+2]*tree.nz
    return .5*((x*n[b]+y*n[b+1]+z*n[b+2])*lean(b)-(x*n[a]+y*n[a+1]+z*n[a+2])*lean(a))
  }
  return Math.max(0,w*u*rise(i,j)+u*v*rise(j,k)+v*w*rise(k,i)-.001)
}

// A fabric face is flat. Stretched wide over a tight curve it cuts through the
// skin although all of its corners clear it. Hold the middle of every wide edge
// off the skin as well, by moving both ends. It may come half a millimetre
// closer than the corners, so gentle curves stay exactly as fitted.
function coverWide(tree,p,indices,fabric,shade){
  const wide=[],seen=new Set(),moved=new Map()
  for(let f=0;f<indices.length;f+=3)for(let e=0;e<3;e++){
    const a=3*indices[f+e],b=3*indices[f+(e+1)%3]
    if((p[a]-p[b])**2+(p[a+1]-p[b+1])**2+(p[a+2]-p[b+2])**2<=.018*.018)continue
    const id=Math.min(a,b)*p.length+Math.max(a,b)
    if(!seen.has(id)){seen.add(id);wide.push(a,b)}
  }
  for(let pass=0;pass<3;pass++){
    let clear=true
    for(let i=0;i<wide.length;i+=2){
      const a=wide[i],b=wide[i+1]
      if(!tree.closest(.5*(p[a]+p[b]),.5*(p[a+1]+p[b+1]),.5*(p[a+2]+p[b+2]),.02,null))continue
      const need=fabric-.0005+rounding(tree,shade)-tree.dx*tree.nx-tree.dy*tree.ny-tree.dz*tree.nz
      // Anything deeper is a fold or another limb, not a flat face.
      if(need<.00002||need>.01)continue
      clear=false
      for(const k of [a,b]){
        if(!moved.has(k))moved.set(k,[p[k],p[k+1],p[k+2]])
        p[k]+=need*tree.nx;p[k+1]+=need*tree.ny;p[k+2]+=need*tree.nz
      }
    }
    if(clear)break
  }
  if(!moved.size)return
  // Panels meet in separate vertices at a seam. Keep them together.
  const key=q=>q.map(v=>Math.round(v*1e5)).join(),seams=new Map()
  for(const [k,from] of moved){
    const id=key(from),to=[p[k],p[k+1],p[k+2]],old=seams.get(id)
    if(!old||Math.hypot(...to.map((v,c)=>v-from[c]))>Math.hypot(...old.map((v,c)=>v-from[c])))seams.set(id,to)
  }
  for(let k=0;k<p.length;k+=3){
    const to=seams.get(key(moved.get(k)??[p[k],p[k+1],p[k+2]]))
    if(to){p[k]=to[0];p[k+1]=to[1];p[k+2]=to[2]}
  }
}

// Small hard fittings and jewellery can lie closer than a fabric panel.
// Keep the same separation for construction, worker refit and direct edits.
export function project(tree,p,contacts,fabric=.002,indices){
  const radius=.032,limit=contacts?Infinity:radius
  let out,folds,skin
  const shade=()=>skin??=normals(tree.positions,tree.triangles)
  for(let i=0;i<p.length;i+=3){
    const x=p[i],y=p[i+1],z=p[i+2]
    // Only a confirmed interior can override the normal capture radius.
    let inside=false
    if(!tree.closest(x,y,z,limit,null)){
      inside=tree.encloses?.(x,y,z)
      if(!inside||!tree.closest(x,y,z,Infinity,null))continue
    }
    if(contacts){
      contacts[i]=tree.face;contacts[i+1]=tree.u;contacts[i+2]=tree.v
    }
    const gap=tree.dx*tree.nx+tree.dy*tree.ny+tree.dz*tree.nz
    const clearance=gap<fabric+.008?fabric+rounding(tree,shade):fabric
    if(gap>=clearance)continue
    const d=clearance-gap
    const far=tree.dx*tree.dx+tree.dy*tree.dy+tree.dz*tree.dz>=radius*radius
    if(far||d>foldDepth){
      inside||=tree.encloses?.(x,y,z)
      if(far&&!inside)continue
      if(inside&&d>foldDepth){
        folds??=foldClearance()
        folds.support(x,y,z,tree,d)
      }
    }
    out??=p.slice()
    out[i]+=tree.nx*d;out[i+1]+=tree.ny*d;out[i+2]+=tree.nz*d
  }
  folds?.apply(tree,p,out,fabric,contacts)
  if(out)p.set(out)
  if(indices)coverWide(tree,p,indices,fabric,shade)
}

// A change of relief leaves the panel topology, seams and materials
// intact. Return only attributes that depend on the new fitting surface.
export function refitStretch(body,ref,item){
  const {positions,uv,occlusion,indices}=cutPanels(body,ref,item)
  const base=positions.slice(),contacts=new Float32Array(base.length)
  project(bodyColliders(body,ref)[0].tree,base,contacts,nightDesigns[item.type]?.clearance,indices)
  return {positions,uv,occlusion,base,contacts}
}
