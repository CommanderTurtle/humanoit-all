import test from 'node:test'
import assert from 'node:assert/strict'
import {rig} from '../../scripts/qa/shape.mjs'
import {breastControls} from '../../src/epic/breasts.js'
import {calculate,project} from '../../src/app/models.js'
import {normalizeProject,nativeProject} from '../../src/app/storage.js'
import {loadEpicPresets} from '../../src/presets/epic.js'
import {exportBodyDNA,importBodyDNA} from '../../src/dna/index.js'
import {contactDetector} from '../body/contact.mjs'

const b=await rig(),centers=b.contours[2].vertex.map(v=>3*v)
const both=values=>({left:values,right:{...values}})
const near=(a,b,e=.00001)=>assert.ok(Math.abs(a-b)<e,a+' vs '+b)
test('Size grows both cups without changing apex spacing, rig or measurement targets',()=>{
  for(const key of Object.keys(b.presets)){
    const s=project(key),before=calculate(b,s)
    s.detail.breasts=both({size:35})
    const after=calculate(b,s)
    assert.deepEqual(before.raw,after.raw)
    assert.deepEqual(before.restJoints,after.restJoints)
    assert.deepEqual(before.creatorValues,after.creatorValues)
    assert.ok(after.values[1]>before.values[1]+1,key)
    near(before.values[2],after.values[2],.0001)
    for(const i of centers){
      // Volume grows in every direction. The apex keeps its span, comes
      // forward and settles a little under its own weight.
      assert.equal(before.restPositions[i],after.restPositions[i])
      near(before.restPositions[i+1]-after.restPositions[i+1],0,.0012)
      near(after.restPositions[i+2]-before.restPositions[i+2],.0110,.0004)
    }
    for(let i=0;i<b.anchor.length;i+=3){
      if(Math.abs(b.anchor[i])<.19&&b.anchor[i+1]>1.09&&b.anchor[i+1]<1.39&&b.anchor[i+2]>.052)continue
      for(let j=i;j<i+3;j++)assert.equal(after.restPositions[j],before.restPositions[j])
    }
    delete s.detail.breasts
    assert.deepEqual(calculate(b,s).restPositions,before.restPositions)
  }
})
test('Independent shape controls, asymmetric edits, pose changes and project reload',()=>{
  const s=project('asian'),base=calculate(b,s)
  for(const {id,min,max} of breastControls){
    for(const x of [min,max]){
      s.detail.breasts={left:{[id]:x}}
      const m=calculate(b,s)
      // Areola and nipple relief controls shape the studio overlay; nippleLift
      // and nippleSpread organically resculpt the breast crown too.
      if(/^(areola|nipple)/.test(id)&&id!=='nippleLift'&&id!=='nippleSpread'){
        assert.deepEqual(m.restPositions,base.restPositions,id)
        if(x)assert.notDeepEqual(m.anatomy.left,base.anatomy.left,id)
        assert.deepEqual(m.anatomy.right,base.anatomy.right,id)
        continue
      }
      let changed=0
      for(let i=0;i<b.anchor.length;i+=3)for(let j=i;j<i+3;j++){
        if(m.restPositions[j]!==base.restPositions[j]){
          assert.ok(b.anchor[i]>0)
          assert.ok(Number.isFinite(m.restPositions[j]))
          changed++
        }
      }
      if(x===0)assert.equal(changed,0,id)
      else assert.ok(changed>50,id)
    }
  }
  // Size widens and settles the cup, so check these two offsets by themselves.
  s.detail.breasts=both({spacing:-10})
  near(calculate(b,s).values[2],base.values[2]-1,.01)
  s.detail.breasts=both({lift:6})
  const lifted=calculate(b,s).restPositions
  for(const i of centers)near(lifted[i+1]-base.restPositions[i+1],.006,.0001)
  s.detail.breasts=both({spacing:-10,lift:6,projection:8,size:15,roundness:55,upper:20})
  const m=calculate(b,s)
  const saved=normalizeProject(JSON.parse(JSON.stringify(s)))
  assert.equal(saved.custom,false)
  assert.deepEqual(saved.detail,s.detail)
  assert.deepEqual(calculate(b,{...saved,pose:'stride'}).restPositions,m.restPositions)
  assert.deepEqual(normalizeProject({...s,detail:{breasts:{right:{size:200,bogus:7},left:{width:'bad'}}}}).detail,{breasts:{right:{size:200}}})
})
test('Creator residual edits preserve the source measurements and millimeter offsets',async()=>{
  const lib=await loadEpicPresets(b),s=project('asian')
  const file=lib.fromFrame(calculate(b,s))
  const body={...b,evaluate:file.evaluate}
  const base=calculate(body,s)
  s.detail.breasts=both({size:32,spacing:10,lift:5})
  const adjusted=calculate(body,s)
  near(adjusted.values[2],base.values[2]+1,.0001)
  assert.deepEqual(adjusted.creatorValues,base.values)
  delete s.detail.breasts
  assert.deepEqual(calculate(body,s).restPositions,base.restPositions)
})
test('DNA round trip retains the sliders and applies their effect once',async()=>{
  const s=project('asian')
  s.detail.breasts=both({size:24,gravity:-40,upper:20})
  const m=calculate(b,s)
  const dna=await exportBodyDNA(b,m,{state:s,variant:'body'})
  const file=await importBodyDNA(b,dna)
  assert.deepEqual(file.state.detail,s.detail)
  const restored=calculate({...b,evaluate:file.evaluate},normalizeProject(file.state))
  for(const i of centers)for(const j of [i,i+1,i+2])near(restored.restPositions[j],m.restPositions[j])
})

test('No size or combination of limits folds the chest or pushes skin through skin',()=>{
  const contacts=contactDetector({anchor:b.anchor,indices:b.triangles,baseIndex:Uint32Array.from({length:b.vertexCount},(_,i)=>i)})
  const chest=k=>{const v=3*b.triangles[3*k];return Math.abs(b.anchor[v])<.19&&b.anchor[v+2]>.02&&b.anchor[v+1]>1.02&&b.anchor[v+1]<1.45}
  const face=(p,i,j,k)=>{
    const x=p[j]-p[i],y=p[j+1]-p[i+1],z=p[j+2]-p[i+2]
    const u=p[k]-p[i],v=p[k+1]-p[i+1],w=p[k+2]-p[i+2]
    return [y*w-z*v,z*u-x*w,x*v-y*u]
  }
  for(const size of [100,200,300]){
    const s=project('asian');s.detail.breasts=both({size,cleavage:100})
    assert.equal(contacts(calculate(b,s).restPositions).filter(pair=>pair.some(chest)).length,0,'size '+size)
  }
  for(const key of ['asian','neutral']){
    const s=project(key),base=calculate(b,s).restPositions
    for(const limit of ['min','max'])for(const flatten of [0,50,100]){
      s.detail.breasts=both({...Object.fromEntries(breastControls.map(c=>[c.id,c[limit]])),flatten})
      const p=calculate(b,s).restPositions
      assert.equal(contacts(p).filter(pair=>pair.some(chest)).length,0,key+' '+limit+' crossings')
      // A large breast hangs over its fold, so its underside may turn away.
      if(limit==='max')continue
      for(let t=0;t<b.triangles.length;t+=3){
        const i=b.triangles[t]*3,j=b.triangles[t+1]*3,k=b.triangles[t+2]*3
        if(Math.abs(b.anchor[i+1]-1.25)>.16||Math.abs(b.anchor[i])>.21||b.anchor[i+2]<0)continue
        const [x,y,z]=face(base,i,j,k),[u,v,w]=face(p,i,j,k)
        if(x*x+y*y+z*z>1e-20)assert.ok(x*u+y*v+z*w>0,key+' '+limit+' '+flatten+' triangle '+t/3)
      }
    }
  }
})

test('Flat chest can be reset, saved independently and does not raise an already flat body',()=>{
  const s=project('asian')
  s.detail.breasts=both({size:22,projection:8})
  const previous=calculate(b,s).restPositions
  s.detail.breasts.left.flatten=120
  s.detail.breasts.right.flatten=-8
  const saved=normalizeProject(JSON.parse(JSON.stringify(s)))
  assert.equal(saved.detail.breasts.left.flatten,100)
  assert.equal(saved.detail.breasts.right.flatten,0)
  const flat=calculate(b,saved)
  assert.notDeepEqual(flat.restPositions,previous)
  for(let i=0;i<b.anchor.length;i+=3)if(b.anchor[i]<=0)
    for(let k=i;k<i+3;k++)assert.equal(flat.restPositions[k],previous[k])
  saved.detail.breasts.left.flatten=0
  assert.deepEqual(calculate(b,saved).restPositions,previous)
  const evan=project('evan'),before=calculate(b,evan).restPositions
  evan.detail.breasts=both({flatten:100})
  assert.deepEqual(calculate(b,evan).restPositions,before)
  const reduced={size:-30,projection:-12}
  evan.detail.breasts={...both(reduced),physics:{}}
  const small=calculate(b,evan)
  evan.detail.breasts={...both({...reduced,flatten:100}),physics:{}}
  assert.deepEqual(calculate(b,evan).restPositions,small.restPositions)
})
