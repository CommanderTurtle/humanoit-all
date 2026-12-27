import test from 'node:test'
import assert from 'node:assert/strict'
import {anatomyFrame,anatomyHeight,clearNipples,createAnatomyMesh,relaxBreastUVs} from '../../src/studio/anatomy-mesh.js'
import {anatomySettings} from '../../src/epic/breasts.js'
import {bodyColliders} from '../../src/clothing/cloth-contact.js'
import {normals as surfaceNormals} from '../../src/math/mesh.js'

const nip={x:.08,y:1.24,z:.08,w:1.24}

test('relief peaks at the nipple and vanishes at the region margin',()=>{
  assert.ok(anatomyHeight(.08,1.24,.1,nip)>.004)
  assert.ok(anatomyHeight(-.08,1.24,.1,nip)>.004)
  assert.ok(anatomyHeight(.08+.035,1.24,.1,nip)<1e-6)
  assert.equal(anatomyHeight(.08,1.24,-.1,nip),0)
  assert.ok(anatomyHeight(.0095,.78,.05,nip)>.002)
  assert.ok(anatomyHeight(0,.78,.05,nip)<0)
  assert.ok(Math.abs(anatomyHeight(.2,1,.1,nip))<1e-9)
})

test('a synthetic chest plane is refined and raised along its normal',()=>{
  // 9×9 grid facing +z, 1 cm spacing, centred on the left nipple.
  const N=9,anchor=new Float32Array(3*N*N),tri=[]
  for(let j=0;j<N;j++)for(let i=0;i<N;i++)anchor.set([.08+(i-4)*.01,1.24+(j-4)*.01,.1],3*(j*N+i))
  for(let j=0;j<N-1;j++)for(let i=0;i<N-1;i++){const a=j*N+i;tri.push(a,a+1,a+N,a+1,a+N+1,a+N)}
  const body={anchor,triangles:Uint32Array.from(tri)}
  const normals=new Float32Array(anchor.length);for(let i=2;i<normals.length;i+=3)normals[i]=1
  const patch=createAnatomyMesh(body).update({positions:anchor.slice(),normals},null,nip)
  assert.ok(patch.count>N*N*4)
  const c=3*(4*N+4)
  assert.ok(Math.abs(patch.positions[c+2]-.1-anatomyHeight(.08,1.24,.1,nip))<1e-6)
  assert.ok(patch.normals.every(Number.isFinite))
  assert.equal(patch.seated.positions.length,anchor.length)
})

test('fabric clears every nipple setting and stays put where it already clears the skin',()=>{
  // Two 5 cm mounds on a 1 cm chest grid, with a skin-tight layer 1 mm above.
  const columns=33,rows=27,anchor=[],triangles=[]
  for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
    const x=(i-16)*.01,y=1.11+j*.01
    anchor.push(x,y,.1+.05*Math.exp(-((Math.abs(x)-.08)**2+(y-1.24)**2)/.002))
    if(i&&j){const a=j*columns+i;triangles.push(a-columns-1,a-columns,a,a-columns-1,a,a-1)}
  }
  const body={anchor:Float32Array.from(anchor),triangles:Uint32Array.from(triangles)},positions=body.anchor
  const n=surfaceNormals(positions,body.triangles),fabric=positions.map((v,i)=>v+.001*n[i])
  const [{tree}]=bodyColliders(body,{positions}),skin=()=>tree
  for(const detail of [{},{nippleHeight:200},{areolaSize:90,areolaPuff:200},{areolaCrease:100,areolaEdge:100,nippleCrease:100},{nippleHeight:-150},{nippleTilt:100,nippleShape:100,nippleErect:100}]){
    const frame={positions,normals:n,restPositions:positions,anatomy:anatomySettings({breasts:{left:detail,right:detail}})}
    const {nip:[x,y,z,w],shape}=anatomyFrame(body.anchor,frame)
    assert.ok(Math.abs(x-.085)<.015&&Math.abs(y-1.24)<.011,'the tip sits on the mound '+[x,y,JSON.stringify(detail)])
    for(const slack of [0,.003]){
      const p=fabric.slice();clearNipples(p,body,frame,skin,{slack})
      for(let i=0;i<p.length;i+=3){
        const height=anatomyHeight(anchor[i],anchor[i+1],anchor[i+2],{x,y,z,w},shape)
        const above=[0,1,2].reduce((sum,c)=>sum+(p[i+c]-positions[i+c])*n[i+c],0)
        assert.ok(above-height>.0002,JSON.stringify(detail)+' skin shows')
        const far=Math.hypot(Math.abs(anchor[i])-x,anchor[i+1]-y)>.09
        if(far)for(let c=0;c<3;c++)assert.equal(p[i+c],fabric[i+c],'fabric moved far from the nipple')
      }
    }
    // Without normals, as in some motion frames, the result is the same.
    const a=fabric.slice(),b=fabric.slice()
    clearNipples(a,body,frame,skin);clearNipples(b,body,{...frame,normals:null},skin)
    assert.ok(a.every((v,i)=>Math.abs(v-b[i])<1e-6))
  }
  assert.equal(clearNipples(fabric.slice(),body,{positions},skin),false)
  // Shorts and shoes never pay for the contact tree.
  const low=fabric.map((v,i)=>i%3===1?v-.6:v)
  clearNipples(low,body,{positions,normals:n,restPositions:positions,anatomy:anatomySettings({})},()=>assert.fail('too far to need it'))
})

test('relaxBreastUVs preserves neutral UVs and reduces stretch distortion without flipping UV triangles',()=>{
  const cols=17,rows=17,anchor=[],uv=[],indices=[]
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const u=i/(cols-1),v=j/(rows-1)
    anchor.push(.02+u*.16,1.10+v*.26,.10)
    uv.push(u,v)
    if(i&&j){const a=j*cols+i;indices.push(a-cols-1,a-cols,a,a-cols-1,a,a-1)}
  }
  const baseIndex=Uint32Array.from({length:cols*rows},(_,i)=>i)
  const body={anchor:Float32Array.from(anchor),indices:Uint32Array.from(indices),baseIndex}
  const baseUV=Float32Array.from(uv),outUV=new Float32Array(baseUV.length)
  assert.equal(relaxBreastUVs(body,body.anchor,baseUV,outUV),false)
  assert.deepEqual(outUV,baseUV)
  // Inflate a 3D mound at the centre so centre triangles stretch in 3D.
  const deformed=body.anchor.slice()
  for(let i=0;i<deformed.length;i+=3){
    const dx=deformed[i]-.10,dy=deformed[i+1]-1.23
    deformed[i+2]+=.07*Math.exp(-(dx*dx+dy*dy)/.0022)
  }
  assert.equal(relaxBreastUVs(body,deformed,baseUV,outUV),true)
  // Border vertices stay pinned, interior UVs expand smoothly, no triangle flips.
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    if(i===0||j===0||i===cols-1||j===rows-1){
      const k=2*(j*cols+i)
      assert.equal(outUV[k],baseUV[k]);assert.equal(outUV[k+1],baseUV[k+1])
    }
  }
  for(let t=0;t<indices.length;t+=3){
    const a=2*indices[t],b=2*indices[t+1],c=2*indices[t+2]
    const area=(outUV[b]-outUV[a])*(outUV[c+1]-outUV[a+1])-(outUV[b+1]-outUV[a+1])*(outUV[c]-outUV[a])
    assert.ok(area>0,'UV triangle flipped at '+t/3)
  }
  // RMS texel-density distortion (std dev of 3D-area / UV-area across the
  // stretched mound) strictly improves after UV relaxation.
  const distortion=uvBuf=>{
    let sum=0,sq=0,n=0
    for(let t=0;t<indices.length;t+=3){
      const i=indices[t],j=indices[t+1],l=indices[t+2]
      const e1x=deformed[3*j]-deformed[3*i],e1y=deformed[3*j+1]-deformed[3*i+1],e1z=deformed[3*j+2]-deformed[3*i+2]
      const e2x=deformed[3*l]-deformed[3*i],e2y=deformed[3*l+1]-deformed[3*i+1],e2z=deformed[3*l+2]-deformed[3*i+2]
      const a3=Math.hypot(e1y*e2z-e1z*e2y,e1z*e2x-e1x*e2z,e1x*e2y-e1y*e2x)
      const a2=Math.abs((uvBuf[2*j]-uvBuf[2*i])*(uvBuf[2*l+1]-uvBuf[2*i+1])-(uvBuf[2*j+1]-uvBuf[2*i+1])*(uvBuf[2*l]-uvBuf[2*i]))
      const d=a3/a2;sum+=d;sq+=d*d;n++
    }
    const mean=sum/n
    return Math.sqrt(Math.max(0,sq/n-mean*mean))
  }
  assert.ok(distortion(outUV)<distortion(baseUV),'expected UV relaxation to reduce texel-density distortion')
})

test('globe-math nipple tracking follows breast rotation, tilt, and gravity across the 3D mound',()=>{
  const cols=33,rows=27,anchor=[],triangles=[]
  for(let j=0;j<rows;j++)for(let i=0;i<columns(cols);i++){
    const x=(i-16)*.01,y=1.11+j*.01
    anchor.push(x,y,.1+.05*Math.exp(-((Math.abs(x)-.08)**2+(y-1.24)**2)/.002))
    if(i&&j){const a=j*cols+i;triangles.push(a-cols-1,a-cols,a,a-cols-1,a,a-1)}
  }
  function columns(n){return n}
  const positions=Float32Array.from(anchor),n=surfaceNormals(positions,Uint32Array.from(triangles))
  const nipFor=detail=>anatomyFrame(positions,{positions,normals:n,restPositions:positions,anatomy:anatomySettings({breasts:{left:detail,right:detail}})}).nip
  const base=nipFor({})
  const rotOut=nipFor({rotation:100}),rotIn=nipFor({rotation:-100})
  const tiltOut=nipFor({tilt:100}),tiltIn=nipFor({tilt:-100})
  const gravDown=nipFor({gravity:100})
  assert.ok(rotOut[0]>base[0]+.004,'positive rotation rolls nipple outward')
  assert.ok(rotIn[0]<base[0]-.004,'negative rotation rolls nipple inward')
  assert.ok(tiltOut[0]>base[0]+.0015,'positive Z-axis tilt rolls nipple outward')
  assert.ok(tiltIn[0]<base[0]-.0015,'negative Z-axis tilt rolls nipple inward')
  assert.ok(gravDown[1]<base[1]-.003,'positive gravity rolls nipple downward')
})

test('the nipple is refined into a round tip, joined to the skin without cracks, and reused while it stays close',()=>{
  const columns=33,rows=27,anchor=[],triangles=[]
  for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
    const x=(i-16)*.012,y=1.09+j*.012
    anchor.push(x,y,.1+.05*Math.exp(-((Math.abs(x)-.08)**2+(y-1.24)**2)/.002))
    if(i&&j){const a=j*columns+i;triangles.push(a-columns-1,a-columns,a,a-columns-1,a,a-1)}
  }
  const body={anchor:Float32Array.from(anchor),triangles:Uint32Array.from(triangles)},positions=body.anchor
  const frame={positions,normals:surfaceNormals(positions,body.triangles),restPositions:positions,anatomy:anatomySettings({})}
  const {nip:[x,y,z,w],shape}=anatomyFrame(positions,frame),at={x,y,z,w},mesh=createAnatomyMesh(body)
  const skin=mesh.update(frame,null,at,shape),radius=.0058*shape.left.nipple
  let across=0
  for(let i=0;i<skin.count;i++)if(Math.hypot(skin.positions[3*i]-x,skin.positions[3*i+1]-y)<radius)across++
  assert.ok(across>60,'only '+across+' points on the nipple')
  // Every inner edge belongs to exactly two faces.
  const edges=new Map(),t=skin.triangles
  for(let k=0;k<t.length;k+=3)for(let e=0;e<3;e++){const i=t[k+e],j=t[k+(e+1)%3],id=Math.min(i,j)*1e6+Math.max(i,j);edges.set(id,(edges.get(id)??0)+1)}
  const open=[...edges.values()].filter(n=>n===1).length
  assert.equal(open,2*(columns-1)+2*(rows-1));assert.ok([...edges.values()].every(n=>n<3))
  assert.equal(mesh.update(frame,null,{...at,x:x+.0004},shape),skin,'a small drag rebuilds nothing')
})

test('the areola stays on the front of the breast however far the gathering sliders go',()=>{
  const columns=33,rows=27,anchor=[],triangles=[]
  for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
    const x=(i-16)*.01,y=1.11+j*.01
    anchor.push(x,y,.1+.05*Math.exp(-((Math.abs(x)-.08)**2+(y-1.24)**2)/.002))
    if(i&&j){const a=j*columns+i;triangles.push(a-columns-1,a-columns,a,a-columns-1,a,a-1)}
  }
  // The front pressed flat against the midline, as with every slider at its limit.
  const positions=Float32Array.from(anchor),rest=positions.map((v,i)=>i%3===2&&Math.abs(positions[i-2])<.11&&Math.abs(positions[i-1]-1.24)<.04?Math.max(v,.149):v)
  const detail={rotation:-100,cleavage:100,innerSlope:100,direction:-100}
  const {nip}=anatomyFrame(positions,{positions:rest,normals:surfaceNormals(rest,Uint32Array.from(triangles)),restPositions:rest,anatomy:anatomySettings({breasts:{left:detail,right:detail}})})
  assert.ok(nip[0]>.035&&nip[2]>.035,'centre at '+nip)
})
