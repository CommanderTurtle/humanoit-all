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
// Inner surface of the left side: how near it comes to the midline, and the
// area lying flat against it.
function meeting(p){
  let gap=Infinity,area=0
  for(let k=0;k<t.length;k+=3){
    const v=[0,1,2].map(e=>3*t[k+e])
    if(!v.every(i=>a[i]>0&&a[i]<.17&&a[i+1]>1.08&&a[i+1]<1.4&&p[i+2]>.13))continue
    gap=Math.min(gap,...v.map(i=>p[i]))
    if(v.every(i=>p[i]<.0025)){const [i,j,l]=v;area+=Math.abs((p[j+1]-p[i+1])*(p[l+2]-p[i+2])-(p[j+2]-p[i+2])*(p[l+1]-p[i+1]))/2}
  }
  return {gap,area}
}
test('Full cleavage brings both sides together and flattens them',()=>{
  for(const edit of [{size:86,shapeProfile:183,roundness:100},{size:100},{size:200},{size:300,roundness:100}]){
    const open=meeting(shaped('asian',edit)),closed=meeting(shaped('asian',{...edit,cleavage:100}))
    assert.ok(open.area===0,'flat without cleavage '+JSON.stringify(edit))
    assert.ok(closed.gap<.001&&closed.area>.0001,`${JSON.stringify(edit)} gap ${closed.gap} area ${closed.area}`)
  }
})
test('No stack of inward sliders carries one side past the midline or through itself',()=>{
  const inward={cleavage:100,spacing:-15,rotation:-100,direction:-100}
  for(const key of ['asian','neutral'])for(const size of [60,100,300])for(const roundness of [0,100]){
    const p=shaped(key,{size,roundness,...inward}),label=`${key} ${size} ${roundness}`
    for(let i=0;i<a.length;i+=3)if(Math.abs(a[i])>.001&&Math.abs(a[i])<.17&&a[i+1]>1.1&&a[i+1]<1.4&&a[i+2]>.08)
      assert.equal(Math.sign(p[i]),Math.sign(a[i]),label)
    assert.equal(contacts(p).filter(q=>q.some(chest)).length,0,label)
  }
})
test('A hanging breast rests on the body below it',()=>{
  for(const key of ['asian','neutral'])for(const size of [60,200,300])
    assert.equal(contacts(shaped(key,{size,roundness:100,gravity:100})).filter(q=>q.some(chest)).length,0,key+' '+size)
})
test('Wide upper slopes meet at the midline above the contact when gathered',()=>{
  // Width of the opening between the sides, halfway from the front of the
  // breast to the breastbone of the unedited body.
  const plain=calculate(b,project('asian')).restPositions,middle=b.contours[2].vertex.map(v=>3*v).find(i=>a[i]>0)
  const breastbone=y=>{let best=1,z=0;for(let i=0;i<a.length;i+=3)if(Math.abs(a[i])<.001&&a[i+2]>.05&&Math.abs(plain[i+1]-y)<best){best=Math.abs(plain[i+1]-y);z=plain[i+2]}return z}
  const opening=(p,dy)=>{
    const center=b.contours[2].vertex.map(v=>3*v).find(i=>a[i]>0),y=p[center+1]+dy,cut=[],floor=breastbone(plain[middle+1]+dy)
    for(let k=0;k<t.length;k+=3){
      const hit=[]
      for(let e=0;e<3;e++){const i=3*t[k+e],j=3*t[k+(e+1)%3];if(Math.abs(a[i])>.17||a[i+2]<.06||(p[i+1]<y)===(p[j+1]<y))continue
        const w=(y-p[i+1])/(p[j+1]-p[i+1]);hit.push([p[i]+w*(p[j]-p[i]),p[i+2]+w*(p[j+2]-p[i+2])])}
      if(hit.length===2)cut.push(hit)
    }
    const top=Math.max(...cut.flat().map(q=>q[1])),level=(top+floor)/2
    return 2*Math.min(...cut.filter(([m,n])=>(m[1]<level)!==(n[1]<level)).map(([m,n])=>Math.abs(m[0]+(level-m[1])/(n[1]-m[1])*(n[0]-m[0]))))
  }
  for(const edit of [{size:150},{size:200,gravity:100},{size:150,roundness:100}])for(const dy of [.030,.045]){
    assert.ok(opening(shaped('asian',{...edit,cleavage:100}),dy)>.008,'open without width '+JSON.stringify(edit))
    const wide=opening(shaped('asian',{...edit,cleavage:100,upperWidth:100}),dy)
    assert.ok(wide<.006,`${JSON.stringify(edit)} at ${dy}: ${(1000*wide).toFixed(1)} mm`)
  }
  assert.equal(contacts(shaped('asian',{size:200,upperWidth:100,lower:60,foldSoftness:29,innerSlope:100,lift:9,gravity:100,cleavage:98})).filter(q=>q.some(chest)).length,0)
})
test('The inner side runs smoothly down through the contact, without a step',()=>{
  // Forward depth of the left side 5 mm from the midline, every 6 mm of height.
  const p=shaped('asian',{size:294,upperWidth:100,gravity:76,cleavage:100,lift:9,upper:13,lower:-18,roundness:20}),center=b.contours[2].vertex.map(v=>3*v).find(i=>a[i]>0),x=.005,z=[]
  for(let dy=-.048;dy<=.050;dy+=.006){
    let best=0;const y=p[center+1]+dy
    for(let k=0;k<t.length;k+=3){
      const [i,j,l]=[3*t[k],3*t[k+1],3*t[k+2]];if(a[i]<0||a[i]>.17||p[i+2]<.1)continue
      const det=(p[j]-p[i])*(p[l+1]-p[i+1])-(p[l]-p[i])*(p[j+1]-p[i+1]);if(Math.abs(det)<1e-12)continue
      const u=((x-p[i])*(p[l+1]-p[i+1])-(p[l]-p[i])*(y-p[i+1]))/det,v=((p[j]-p[i])*(y-p[i+1])-(x-p[i])*(p[j+1]-p[i+1]))/det
      if(u>=0&&v>=0&&u+v<=1)best=Math.max(best,p[i+2]+u*(p[j+2]-p[i+2])+v*(p[l+2]-p[i+2]))
    }
    z.push(best)
  }
  // A dent makes the profile hollow. A rounded side never is.
  for(let i=1;i<z.length-1;i++)assert.ok(z[i-1]-2*z[i]+z[i+1]<.003,`hollow of ${(1000*(z[i-1]-2*z[i]+z[i+1])).toFixed(1)} mm at row ${i}`)
})
