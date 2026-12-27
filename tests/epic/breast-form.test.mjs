import test from 'node:test'
import assert from 'node:assert/strict'
import {rig} from '../../scripts/qa/shape.mjs'
import {calculate,project} from '../../src/app/models.js'
import {formAmount} from '../../src/epic/breast-form.js'
import {contactDetector} from '../body/contact.mjs'

const b=await rig(),a=b.anchor,t=b.triangles
const contacts=contactDetector({anchor:a,indices:t,baseIndex:Uint32Array.from({length:b.vertexCount},(_,i)=>i)})
const chest=k=>{const v=3*t[3*k];return Math.abs(a[v])<.19&&a[v+2]>.02&&a[v+1]>1.02&&a[v+1]<1.45}
const shaped=(key,edit)=>{const s=project(key);s.detail.breasts={left:edit,right:{...edit},physics:{enabled:false}};return calculate(b,s).restPositions}
// Radius of the outline around the front point, in eight directions, at a
// depth behind it. A straight or hollow inner edge shows as a short radius.
function outline(p,depth){
  let tip=-1;const front=i=>a[i]>.02&&a[i]<.19&&a[i+1]>1.1&&a[i+1]<1.36
  for(let i=0;i<a.length;i+=3)if(front(i)&&(tip<0||p[i+2]>p[tip+2]))tip=i
  const level=p[tip+2]-depth,hits=[]
  for(let k=0;k<t.length;k+=3)for(let e=0;e<3;e++){
    const i=3*t[k+e],j=3*t[k+(e+1)%3];if(!front(i)||!front(j)||(p[i+2]<level)===(p[j+2]<level))continue
    const w=(level-p[i+2])/(p[j+2]-p[i+2]);hits.push([p[i]+w*(p[j]-p[i]),p[i+1]+w*(p[j+1]-p[i+1])])
  }
  const cx=(Math.min(...hits.map(h=>h[0]))+Math.max(...hits.map(h=>h[0])))/2,cy=(Math.min(...hits.map(h=>h[1]))+Math.max(...hits.map(h=>h[1])))/2
  const r=hits.map(([x,y])=>Math.hypot(x-cx,y-cy));return Math.min(...r)/Math.max(...r)
}

// Deeper than this the outline of a small breast opens onto the upper chest.
test('A round breast has a circular outline, on the inner side too',()=>{
  for(const key of ['asian','neutral'])for(const size of [50,100,250])for(const depth of [.02,.03,.04]){
    const q=outline(shaped(key,{size,roundness:100}),depth)
    assert.ok(q>.92,`${key} size ${size} depth ${depth} ratio ${q.toFixed(3)}`)
  }
})
test('Round and large forms do not push skin through skin',()=>{
  for(const key of ['asian','neutral'])for(const edit of [{size:100,roundness:100},{size:300,roundness:100},{size:300,roundness:100,cleavage:100},{size:300,roundness:100,gravity:100}])
    assert.equal(contacts(shaped(key,edit)).filter(q=>q.some(chest)).length,0,key+' '+JSON.stringify(edit))
})
test('Small sizes and ordinary roundness keep the sculpt of the body',()=>{
  for(const s of [{},{size:35},{roundness:20},{size:-30},{size:30,roundness:-100}])assert.equal(formAmount(s).amount,0)
})
test('Full roundness is the same sphere under every shape profile and upper slope',()=>{
  for(const shapeProfile of [0,100,199,300,400])for(const topSlope of [-100,0,100]){
    const q=outline(shaped('asian',{size:250,roundness:100,shapeProfile,topSlope}),.03)
    assert.ok(q>.92,`profile ${shapeProfile} slope ${topSlope} ratio ${q.toFixed(3)}`)
  }
})
test('Profile, slope, roundness and cleavage combine without folding',()=>{
  for(const edit of [{shapeProfile:199,upper:24,topSlope:100,lower:-18,innerSlope:-20,lift:9,cleavage:100,roundness:100},{shapeProfile:200,topSlope:-100},{shapeProfile:400,topSlope:100,cleavage:100}])
    assert.equal(contacts(shaped('asian',{size:251,...edit})).filter(q=>q.some(chest)).length,0,JSON.stringify(edit))
})
test('A profile on a small chest stays clear of the armpit and the fold',()=>{
  for(const key of ['asian','neutral'])for(const size of [0,20])for(const shapeProfile of [50,100,200,400])
    assert.equal(contacts(shaped(key,{size,shapeProfile})).filter(q=>q.some(chest)).length,0,`${key} size ${size} profile ${shapeProfile}`)
})
