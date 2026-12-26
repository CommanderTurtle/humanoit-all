import test from 'node:test'
import assert from 'node:assert/strict'
import {refineUpperBody,upperBodyStrength} from '../../src/epic/upper-body.js'
import {openShoulders} from '../../src/epic/posture.js'

// Two arms of skin rings around straight limbs, with the joint archive in
// centimetres and the pelvis on the midline, like the real template. This runs
// without any character files.
const left={upperarm:[.175,1.36,-.02],lowerarm:[.34,1.145,-.014],hand:[.471,.988,.146]}
const jointNames=['root','pelvis'],joints=[0,0,0,0,.9,.023],anchor=[],triangles=[],marks={}
for(const [tag,s] of [['_l',1],['_r',-1]]){
  const at=Object.fromEntries(Object.entries(left).map(([k,[x,y,z]])=>[k,[s*x,y,z]]))
  for(const [name,p] of Object.entries(at)){jointNames.push(name+tag);joints.push(...p)}
  for(const [part,start,end,last] of [['upper',at.upperarm,at.lowerarm,1],['fore',at.lowerarm,at.hand,1.4]]){
    const d=end.map((v,c)=>v-start[c]),l=Math.hypot(...d),[ux,uy,uz]=d.map(v=>v/l),q=Math.hypot(ux,uy)
    // Out of the back of the hand, and toward the thumb.
    const A=[-s*uy/q,s*ux/q,0],B=[-s*uz*A[1],s*uz*A[0],s*(ux*A[1]-uy*A[0])]
    const rings=28,sides=16,first=anchor.length/3
    for(let i=0;i<=rings;i++)for(let k=0;k<sides;k++){
      const t=i/rings*last,w=2*Math.PI*k/sides
      if(k===0)marks[part+tag+t.toFixed(2)+'back']=anchor.length
      if(k===sides/2)marks[part+tag+t.toFixed(2)+'palm']=anchor.length
      anchor.push(...start.map((v,c)=>v+t*d[c]+.027*(Math.cos(w)*A[c]+Math.sin(w)*B[c])))
      if(!i)continue
      const a=first+(i-1)*sides+k,b=first+(i-1)*sides+(k+1)%sides
      triangles.push(a,b,a+sides,b,b+sides,a+sides)
    }
  }
}
const data={jointNames,jointBase:Float32Array.from(joints,v=>v*100),anchor:Float32Array.from(anchor),
  triangles:Uint32Array.from(triangles),contours:[],dependent:[],surface:[]}
const rest={positions:data.anchor.slice(),joints:Float32Array.from(joints),raw:[]}
const refined=refineUpperBody(data,rest,{strength:1})
const move=(from,to,i)=>[0,1,2].map(c=>1000*(to[i+c]-from[i+c]))
const skin=mark=>move(rest.positions,refined.positions,marks[mark])
const joint=name=>move(rest.joints,refined.joints,3*jointNames.indexOf(name))
const distance=([x,y,z],[u,v,w])=>Math.hypot(x-u,y-v,z-w)

test('the back of the forearm tapers into the wrist on both arms and the palm keeps its volume',()=>{
  for(const side of ['_l','_r']){
    const arm=joint('lowerarm'+side)
    // Relative to the arm itself, which also follows the shoulder.
    assert.ok(distance(skin('fore'+side+'0.80back'),arm)>3,'the taper must reach the skin')
    assert.ok(distance(skin('fore'+side+'0.80palm'),arm)<.6)
    assert.ok(distance(skin('fore'+side+'1.30back'),arm)<.01,'the hand stays rigid')
  }
})

test('shoulder skin, joints and hands drop together',()=>{
  const [,drop]=joint('upperarm_l')
  assert.ok(drop<-5&&drop>-7)
  for(const name of ['upperarm','lowerarm','hand'])for(const side of ['_l','_r'])
    assert.ok(distance(joint(name+side),[0,drop,0])<.001,name+side)
  assert.ok(distance(skin('fore_l1.30palm'),[0,drop,0])<.01)
  assert.deepEqual(joint('pelvis'),[0,0,0])
  // Neighbouring rings along the upper arm never part by more than a hair.
  const rings=Object.keys(marks).filter(k=>/^upper_l.*back$/.test(k)).map(skin)
  for(let i=1;i<rings.length;i++)assert.ok(distance(rings[i],rings[i-1])<1.5)
})

test('masculine bodies are left alone and inputs are never modified',()=>{
  assert.equal(upperBodyStrength(Object.assign([],{28:-1.63})),0)
  assert.equal(upperBodyStrength(Object.assign([],{28:1.59})),1)
  assert.equal(refineUpperBody(data,rest,{strength:0}),rest)
  assert.deepEqual(rest.positions,data.anchor)
  assert.ok(refined.positions.every(Number.isFinite)&&refined.joints.every(Number.isFinite))
})

test('the drop behind the wrist is spread out instead of forming one crease',()=>{
  // The solved forearm runs level and then falls 5 mm just before the joint.
  const back=k=>marks['fore'+k+'back'],rows=Array.from({length:29},(_,i)=>(i/28*1.4).toFixed(2))
  const fall=t=>.005*Math.min(1,Math.max(0,(t-.93)/.09))
  for(const side of ['_l','_r']){
    const stepped={...rest,positions:rest.positions.slice()},hand=3*jointNames.indexOf('hand'+side),elbow=3*jointNames.indexOf('lowerarm'+side)
    const first=back(side+'0.00'),dorsal=[0,1,2].map(c=>(anchor[first+c]-joints[elbow+c])/.027)
    const sides=16
    for(const [i,t] of rows.entries())for(let k=0;k<sides;k++){
      const at=first+3*(i*sides+k),up=[0,1,2].reduce((sum,c)=>sum+(anchor[at+c]-anchor[first+3*i*sides+c])*dorsal[c],.027)
      // Only the back of the arm drops, fading out toward the sides.
      const w=fall(+t)*Math.max(0,up/.027)
      for(let c=0;c<3;c++)stepped.positions[at+c]-=w*dorsal[c]
    }
    const axis=[0,1,2].map(c=>joints[hand+c]-joints[elbow+c]),length=Math.hypot(...axis)
    const steepest=p=>{
      const height=rows.map((_,i)=>[0,1,2].reduce((sum,c)=>sum+p[first+3*i*sides+c]*dorsal[c],0))
      let most=0
      for(let i=1;i<rows.length;i++)if(+rows[i]>.8&&+rows[i]<1.2)most=Math.max(most,(height[i-1]-height[i])/(length*1.4/28))
      return most
    }
    const before=steepest(stepped.positions),after=steepest(refineUpperBody(data,stepped,{strength:1}).positions)
    assert.ok(after<.25*before,`the slope only eased from ${before.toFixed(2)} to ${after.toFixed(2)}`)
  }
})

test('the outer back wraps forward, the shoulder cap fills and nothing dents',()=>{
  // A sheet with the curvature of a real back, 10 cm behind the spine.
  const step=.01,columns=57,rows=61,sheet=[],faces=[]
  for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
    const x=(i-28)*step;sheet.push(x,1+j*step,-.1+1.3*x*x)
    if(i&&j){const k=j*columns+i;faces.push(k-columns-1,k-columns,k,k-columns-1,k,k-1)}
  }
  const back={jointNames:['root'],jointBase:new Float32Array(3),anchor:Float32Array.from(sheet),triangles:Uint32Array.from(faces),contours:[],dependent:[],surface:[]}
  const flat={positions:back.anchor.slice(),joints:new Float32Array(3),raw:[]},p=refineUpperBody(back,flat,{strength:1}).positions
  const at=(x,y)=>3*(Math.round((y-1)/step)*columns+Math.round(x/step)+28),depth=(x,y)=>1000*(p[at(x,y)+2]-back.anchor[at(x,y)+2])
  const dents=[]
  for(const s of [1,-1]){
    assert.ok(depth(.12*s,1.36)>9,'beside the arm the back comes forward')
    assert.ok(depth(.20*s,1.34)<-1.5,'the rear of the shoulder cap fills')
    assert.ok(depth(.08*s,1.43)>5,'the slope below the neck eases')
    // The head seam, the waist and the arm itself stay where they are.
    for(const [x,y] of [[0,1.5],[.08,1.5],[.05,1.05],[.27,1.34]])assert.ok(Math.abs(depth(x*s,y))<.1,`${x} ${y}`)
    // No hollow between the shoulder blade and the arm.
    const z=(x,y)=>1000*p[at(x*s,y)+2]
    for(let y=1.26;y<1.42;y+=.02)for(let x=.04;x<.17;x+=.01)dents.push(z(x,y)-(z(x-.02,y)+z(x+.02,y))/2)
  }
  assert.ok(Math.max(...dents)<2.2,`the outer back has a ${Math.max(...dents).toFixed(1)} mm dent`)
  for(let i=0;i<p.length;i+=3){const j=at(-flat.positions[i],flat.positions[i+1]);assert.ok(Math.abs(p[i+2]-p[j+2])<1e-6)}
})

test('the idle opens feminine shoulders and leaves other bodies alone',()=>{
  const names=['root','clavicle_l','upperarm_l','clavicle_r'],values=v=>Object.assign([],{28:v}),d=new Float64Array(36)
  openShoulders({engine:'epic',jointNames:names},values(1.59))(d)
  assert.deepEqual([...d.entries()].filter(([,v])=>v).map(([k,v])=>[k,Math.round(v*18000/Math.PI)/100]),[[14,3],[32,3]])
  assert.equal(openShoulders({engine:'epic',jointNames:names},values(-1.63)),null)
  assert.equal(openShoulders({engine:'momentum',jointNames:names},{height:170}),null)
})
