import {settleBreasts} from './breast-physics.js'
import {clamp,smooth,topology} from '../math/mesh.js'

export const breastControls=[
  ['size','Size',-30,300,'%','Grow around the existing centers. Spacing stays fixed.'],
  ['projection','Projection',-12,20,'mm','Move the front surface forward or back.'],
  ['width','Width',-25,25,'%','Widen or narrow the base around each center.'],
  ['roundness','Roundness',-100,100,'%','Change the transition from a tapered profile to a rounded one.'],
  ['upper','Upper fullness',-100,100,'%','Shape the upper curve toward the collarbone.'],
  ['topSlope','Upper slope',-100,100,'%','Angle the upper slope from a concave ski-slope (negative) to a full high slope (positive).'],
  ['upperWidth','Upper slope width',-100,100,'%','Narrow the upper mammary slopes into a sleek teardrop (negative) or broaden them across the upper chest (positive).'],
  ['lower','Lower fullness',-100,100,'%','Adjust fullness above the lower fold.'],
  ['underDepth','Under-breast depth',-100,100,'%','Deepen or soften the lower-pole overhang and inframammary crease.'],
  ['tilt','Breast tilt',-100,100,'%','Tilt the upper slope inward while fanning and rounding the lower pole out (positive), or lift fullness upward and tuck under (negative).'],
  ['splay','Lower splay',-100,100,'%','Fan the lower-outer poles outward (positive) or tuck them closer together (negative) independently of tilt.'],
  ['rotation','Breast rotation',-100,100,'%','Rotate the breast globe and nipple outward toward the sides (positive) or inward toward the midline (negative).'],
  ['innerSlope','Inner slope',-100,100,'%','Control the steepness and depth of the inner slope toward the sternum.'],
  ['sideShape','Side fullness',-100,100,'%','Round the outer side contour outward or tuck it closer to the ribs.'],
  ['lift','Lift',-15,20,'mm','Move the whole shape up or down.'],
  ['spacing','Spacing',-22,22,'mm','Change the total span. Each side moves by half the setting.'],
  ['gravity','Gravity',-100,100,'%','Shift fullness downward and lower the tip. Negative values give more support.'],
  ['direction','Direction',-100,100,'%','Turn the tip toward the midline (negative) or outward (positive). The base stays in place.'],
  ['cleavage','Cleavage',-100,100,'%','Gather fullness toward the midline, or let it fall away to the side.'],
  ['areolaSize','Areola size',-60,300,'%','Change the areola diameter. The colour and the raised surface stay matched.'],
  ['areolaPuff','Areola puffiness',-100,300,'%','Raise or flatten the areola dome.'],
  ['areolaCone','Areola cone',0,300,'%','Raise the areola into a cone that carries the nipple forward.'],
  ['areolaCrease','Areola crease',0,100,'%','Indent a circular periareolar groove around the outer rim of the areola.'],
  ['areolaEdge','Areola edge',-100,100,'%','Shape the areola border from a soft gradual blend (negative) to a crisp defined lip (positive).'],
  ['areolaHue','Areola colour',-100,100,'%','Shift the areola from pink (negative) to brown (positive).'],
  ['areolaTone','Areola darkness',-100,100,'%','Lighten or darken the areola and nipple.'],
  ['nippleSize','Nipple size',-60,300,'%','Change the nipple diameter.'],
  ['nippleHeight','Nipple height',-200,300,'%','Change how far the nipple projects. Below -100% the nipple turns inward.'],
  ['nippleCrease','Nipple crease',0,100,'%','Deepen the indentation groove where the nipple meets the areola.'],
  ['nippleShape','Nipple shape',-100,100,'%','From a flat wide button (negative) to a long, narrow tip (positive).'],
  ['nippleTilt','Nipple tilt',-100,100,'%','Point the nipple down (negative) or up.'],
  ['nippleErect','Nipple arousal',0,100,'%','Firm the nipple and gather the areola around it.'],
  ['nippleLift','Nipple position',-15,15,'mm','Move the nipple and areola up or down on the breast.'],
  ['nippleSpread','Nipple spacing',-15,15,'mm','Move the nipple and areola toward the side (positive) or the midline.']
].map(([id,label,min,max,unit,tip])=>({id,label,min,max,unit,tip,step:unit==='mm'?.5:1}))

// These Params edits stay independent of the optional Sculpt stack.
export function activeDetail(s){
  if(s.custom!==false)return s.detail
  const {breasts,glutes,muscleDefinition,proportions,proportionVersion,localContours}=s.detail||{}
  return {...(breasts&&{breasts}),...(glutes&&{glutes}),
    ...(proportions&&{proportions}),...(proportionVersion&&{proportionVersion}),...(localContours&&{localContours}),...(muscleDefinition&&{muscleDefinition})}
}

export const physicsControls=[
  {id:'firmness',label:'Firmness',default:50,tip:'Resistance to shape change. Softer tissue stretches further.'},
  {id:'damping',label:'Damping',default:35,tip:'How quickly motion settles after a change of direction.'},
  {id:'support',label:'Support',default:10,tip:'Additional restraint from a supportive layer.'}
]
export function physicsSettings(input){
  return Object.fromEntries(physicsControls.map(c=>[c.id,Number.isFinite(input?.[c.id])?clamp(input[c.id],0,100):c.default]))
}
export const breastSettings=input=>regionSettings(input,breastControls)

// Areola, nipple and labia factors for the studio surface. 1 is the default.
export function anatomySettings(detail){
  const b=breastSettings(detail?.breasts),g=detail?.glutes
  const side=k=>{
    const v=id=>(b?.[k]?.[id]??0)/100,labia=Number.isFinite(g?.[k]?.labia)?clamp(g[k].labia,-100,200)/100:0
    const mons=Number.isFinite(g?.[k]?.mons)?clamp(g[k].mons,-100,200)/100:0
    // The nipple never grows past about half the areola, so the two never
    // merge into one shapeless mound.
    const areola=1+v('areolaSize')
    // Arousal is one coupled change: a taller, tighter nipple on a smaller,
    // flatter areola.
    const e=v('nippleErect'),t=v('nippleShape'),tight=areola*(1-.15*e)
    // Globe-math pole orientation (yaw, pitch in radians): every breast shape
    // slider organically rotates the pole ray along the 3D breast globe so the
    // nipple & areola follow breast rotation, tilt, gravity, splay and cleavage
    // instead of staying anchored to a fixed spot.
    const split=b?.splitTilt===true,tiltV=v('tilt')
    const splayV=clamp((split?0:.7*tiltV)+v('splay'),-1,1)
    const deg=Math.PI/180
    const globeYaw=clamp(18+22*v('rotation')+13*v('direction')+9*splayV-7*v('cleavage')-4*v('innerSlope')+5*v('sideShape'),-12,52)*deg
    const globePitch=clamp(5-15*tiltV-13*v('gravity')+5*v('lower')+4*v('underDepth')-4*v('upper')-4*v('topSlope'),-32,26)*deg
    return {areola:tight,puff:(1+v('areolaPuff'))*(1-.3*e),cone:v('areolaCone'),
      areolaCrease:v('areolaCrease'),areolaEdge:v('areolaEdge'),nippleCrease:v('nippleCrease'),
      globeYaw,globePitch,
      hue:v('areolaHue'),tone:v('areolaTone'),
      nipple:Math.min((1+v('nippleSize'))*(1-.1*e)*(1-(t>0?.25:.35)*t),1.6*tight),
      height:(1+v('nippleHeight')+.6*e)*(1+(t>0?.5:.45)*t),point:t,tilt:v('nippleTilt'),lift:v('nippleLift')/10,spread:v('nippleSpread')/10,labia:1+labia,mons}
  }
  return {left:side('left'),right:side('right')}
}
export function regionSettings(input,controls){
  const result={}
  for(const side of ['left','right']){
    for(const {id,min,max} of controls){
      const v=input?.[side]?.[id]
      if(Number.isFinite(v)&&v)(result[side]??={})[id]=clamp(v,min,max)
    }
  }
  if(input?.splitTilt===true)result.splitTilt=true
  if(input?.physics&&typeof input.physics==='object'){
    result.physics=physicsSettings(input.physics)
    if(input.physics.enabled===false)result.physics.enabled=false
  }
  else if(input?.physics===false&&Object.keys(result).length)result.physics=false
  return Object.keys(result).length?result:null
}

// Build the two patches once in the neutral mesh's material coordinates.
// The span endpoints are anatomical landmarks, not the front-most vertices.
// Use an oblique tangent across each cup and a longer fade above the apex.
// A smooth edge at the sternum keeps the opposite side completely stationary.
const cache=new WeakMap()
function patches(data){
  if(cache.has(data))return cache.get(data)
  const a=data.anchor
  const result=data.contours[2].vertex.map(v=>{
    const center=v*3,sign=Math.sign(a[center]),points=[],growth=[],fold=[]
    for(let i=0;i<a.length;i+=3){
      const x=sign*a[i],y=a[i+1]-a[center+1],z=a[i+2]
      if(x<=0||x>.19||y<-.16||y>.135||z<.052)continue
      const dx=x-sign*a[center],dz=z-a[center+2]
      const u=(.87*dx-.49*dz)/(dx<0?.117:.09)
      // Size can lower the fold, so its region reaches further down.
      // Store oblique lateral coordinate and medial wall for unified growth.
      const s=.87*dx-.49*dz
      // Fade out before the deltoid/armpit in the upper-outer quadrant while
      // letting the lower-outer breast contour round out naturally.
      const ax=smooth(.005,.085,y)
      const gwall=smooth(0,.032,x)*smooth(.052,.115,z)*smooth(.19-.025*ax,.148-.038*ax,x)
      if(gwall&&s>-.12&&s<.15)growth.push({i,s,y,wall:gwall})
      // Band around the fold that is relaxed as the breast grows.
      const band=smooth(0,.05,x)*smooth(-.155,-.115,y)*smooth(-.045,-.075,y)*smooth(1.3,.9,Math.abs(u))
      if(band)fold.push(i/3,band)
      // The physics footprint is scaled per size in footprint(); keep
      // enough skin below the fold for the largest one.
      const wall=smooth(0,.043,x)*smooth(.052,.118,z)
      if(wall&&y>-.13)points.push({i,dx,dz,y,wall,foldDistance:Math.hypot(dx,y+.06)})
    }
    return {side:sign>0?'left':'right',center,sign,points,growth,fold}
  })
  cache.set(data,result)
  return result
}

// The skin the simulation moves grows with the shaped breast, so a large
// lower pole moves with the rest. Steps of 10% keep the bindings cached
// while a slider is dragged.
const footprints=new WeakMap()
export function footprint(patch,size=0){
  const big=Math.max(0,size)/100,V=Math.round(10*(big<=1?big:1+.65*(big-1)))/10
  const memo=footprints.get(patch)??footprints.set(patch,new Map()).get(patch)
  if(memo.has(V))return memo.get(V)
  const result=[]
  for(const {i,dx,dz,y,wall,foldDistance} of patch.points){
    const u=(.87*dx-.49*dz)/(dx<0?.117*(1+.16*V):.09*(1+.22*V))
    const h=y/(y<0?.067*(1+.28*V):.132*(1+.06*V))
    const edge=wall*smooth(1,.19,Math.hypot(u,h))
    if(edge)result.push({i,edge,u:u*1.32,h:h*(h<0?1:1.55),foldDistance})
  }
  memo.set(V,result)
  return result
}

// Unified breast shaping on a single C1-smooth radial teardrop support.
// Every shape slider (size, projection, width, roundness, upper, lower,
// lift, spacing, gravity, direction, cleavage) acts on the same smooth
// footprint so sliders never collide with a hard cutoff or form a cone/shelf.
function shapeCup(p,growth,sign,s,physics,splitTilt){
  const {size=0,projection=0,width=0,roundness=0,upper=0,topSlope=0,upperWidth=0,lower=0,underDepth=0,tilt=0,splay=0,rotation=0,innerSlope=0,sideShape=0,lift=0,spacing=0,direction=0,cleavage=0}=s
  const gravity=physics?0:(s.gravity||0)
  const big=size/100
  const vol=big<=1?big:1+.65*(big-1)
  const posVol=Math.max(0,vol)
  const g=gravity/100,uFull=upper/100,lFull=lower/100,rnd=roundness/100,cl=cleavage/100
  const tSlope=topSlope/100,uWidth=upperWidth/100,iSlope=innerSlope/100,uDepth=underDepth/100,sShape=sideShape/100
  const rot=rotation/100
  // Coupled Breast tilt: positive tilts the upper slope inward/sleek while
  // rounding and fanning the lower pole outward; negative lifts fullness into
  // the upper pole and tucks the lower pole tight. When splitTilt is enabled,
  // tilt controls pitch only and splay controls lower fanning independently.
  const tiltEff=tilt/100
  const splayEff=clamp((splitTilt?0:.7*tiltEff)+splay/100,-1,1)
  const yShift=.001*lift
  const sShift=.0005*spacing
  // 3D volumetric scaling: grow height (top/low) and width (wIn/wOut) along with depth (amp)
  // so Size inflates a true 3D breast volume rather than extruding only along Z.
  // Keep top cleanly below the collarbone so the upper chest stays lean and natural.
  const top=clamp(.104+.008*posVol+.016*tSlope-.010*tiltEff+.5*Math.max(0,yShift),.082,.130)
  const low=Math.max(.058,.072*(1+.30*posVol)+.020*Math.max(0,g)+.012*Math.max(0,lFull)+.016*Math.max(0,uDepth)+.014*Math.max(0,tiltEff)-.008*Math.max(0,-tiltEff)+Math.max(0,-yShift))
  const peak=-.009*posVol-.014*g-.009*tiltEff+yShift
  const wScale=1+.009*width
  const wIn=Math.max(.055,.074*(1+.16*posVol+.14*iSlope-.05*Math.max(0,splayEff)-.08*rot)*wScale)
  const wOut=Math.max(.066,.098*(1+.24*posVol+.18*sShape+.10*splayEff+.10*rot)*wScale)
  const baseAmp=.036*vol+.001*projection
  const amp=baseAmp<-.012?-.012+.007*Math.tanh((baseAmp+.012)/.007):baseAmp
  // Asymmetric lateral expansion: breasts round naturally outward along the
  // curved ribcage while filling a soft curved medial cleavage (never a flat wall).
  const spreadOut=.0365*vol+.012*(width/25)
  const spreadIn=.022*vol+.010*(width/25)
  const upExpand=.006*posVol+.008*tSlope-.005*tiltEff
  const dropAmp=Math.max(-.018,.024*posVol+.024*g+.015*uDepth+.012*tiltEff)
  // A narrow or gathered cup has less room on the side the tip turns toward.
  // Past that the slope would fold over itself.
  const slack=(direction<0?wIn:wOut)*.62-1.2*Math.max(0,Math.sign(direction)*sShift)-Math.max(0,-spreadIn)
  const turn=Math.sign(direction)*Math.min(Math.abs(.00014*direction)*(1+.45*posVol),Math.max(0,slack))
  const splayInCap=Math.max(0,wOut*.35-Math.max(0,-spreadOut))
  const splayAmp=splayEff>=0?.016*splayEff:-Math.min(.014*(-splayEff),splayInCap)
  // Breast rotation rolls the globe outward (+rot) or inward (-rot) around the
  // chest-wall root, clamped safely on the medial side so cups never cross.
  const rotInCap=Math.max(0,wIn*.45-1.1*Math.max(0,-sShift)-Math.max(0,-spreadIn))
  const rotLatAmp=rot>=0?.018*rot*(1+.3*posVol):-Math.min(.015*(-rot)*(1+.25*posVol),rotInCap)
  // BHUNP/CBBE-calibrated pole curvature: sleek anatomical upper slope (kUpper ~ 0.86)
  // flowing into a full, circular lower pole (kLower ~ 1.85) with a crisp curved IMF.
  const kLower=clamp(1.85+.24*lFull+.34*uDepth+.28*tiltEff+.20*Math.max(0,g)+.14*Math.min(1.5,posVol),.90,2.65)
  const kUpper=clamp(.86+.32*uFull+.38*tSlope-.34*tiltEff-.18*Math.max(0,g)-.12*Math.max(0,vol-.8),.55,2.20)
  for(const {i,s:lat,y,wall} of growth){
    if(y>=top||y<=-low)continue
    // Anatomical teardrop taper: upperWidth narrows (-100) or broadens (+100)
    // the upper mammary slopes toward the collarbone & pectoral base.
    const upperT=smooth(-.01,.09,y-peak)
    const lowerBowl=1+.08*(1-upperT)
    const wInEff=wIn*clamp(1-(.14-.20*uWidth)*upperT,.56,1.28)*lowerBowl
    const wOutEff=wOut*clamp(1-(.09-.22*uWidth)*upperT,.60,1.32)*lowerBowl
    const u=(lat-sShift)/(lat<sShift?wInEff:wOutEff)
    const up=y>peak
    const imfLift=.12*Math.min(1,u*u)+.05*smooth(0,-.7,u)
    const lowEff=low*(1-imfLift)
    const q=up?(y-peak)/(top-peak):(peak-y)/(peak+lowEff)
    const r2=u*u+q*q
    if(r2>=1)continue
    const m=1-r2
    // Smooth curvature transition across y=peak: fuller rounded lower pole,
    // sleek teardrop upper slope, and a soft curved medial ramp toward the sternum.
    const tUp=smooth(-.03,.045,y-peak)
    const inner=smooth(.18,-.72,u)
    const outer=smooth(-.15,.75,u)
    // Every profile is C2 at the rim (m^2), curving continuously from the apex
    // rather than forming a flat-topped mesa or sharp disc edge.
    const k=clamp((kLower+(kUpper-kLower)*tUp)*(1-.22*inner*(1-.45*iSlope))*(1+.16*sShape*outer),.55,2.70)
    const m2=m*m
    const profile=e=>1-(1-m2)**e
    const baseDome=profile(k),fullGlobe=profile(2.9),tapered=profile(.68)
    // Roundness blends between a sleek tapered teardrop (-100) and a full
    // spherical globe (+100).
    const shape=rnd>=0?baseDome+(fullGlobe-baseDome)*.85*rnd:baseDome+(tapered-baseDome)*.85*(-rnd)
    const dome=shape*wall
    const soft=profile(1.3)*wall
    // Gravity reduces upper-pole projection as tissue mass settles downward;
    // tilt pitches the upper slope inward while projecting/rounding the lower pole;
    // rotation shifts Z fullness across the inner/outer halves as the globe yaws.
    const gravZ=(-.008*g*tUp-.003*Math.max(0,g))*dome
    const tiltZ=(-.010*tiltEff*tUp+.012*tiltEff*(1-tUp))*dome
    const rotZ=.010*rot*(outer-inner)*dome
    // Under-breast tuck deepens the inframammary crease right along the lower rim.
    const qSigned=up?q:-q
    const imfTuck=uDepth>0?-.0055*uDepth*smooth(-.45,-.88,qSigned)*smooth(-1,-.82,qSigned)*wall:0
    // Upper/lower fullness, slope depth, roundness volume, and cleavage modulate the same smooth dome.
    const rndAmp=rnd>=0?.009*rnd*fullGlobe*wall:-.006*(-rnd)*(baseDome-tapered)*wall
    const slopeZ=(.011*tSlope*tUp+.010*iSlope*inner+.011*sShape*outer+.012*uDepth*(1-tUp)+.005*uWidth*upperT*(inner+outer))*dome
    const poleAmp=amp*(1+.20*uFull*tUp+.22*lFull*(1-tUp))+.009*(uFull*tUp+lFull*(1-tUp))+.008*cl*inner
    p[i+2]+=poleAmp*dome+rndAmp+slopeZ+gravZ+tiltZ+rotZ+imfTuck
    // 3D lateral rounding, spacing, direction, cleavage, sideShape, lower splay,
    // upper-slope width, and globe rotation.
    const spread=spreadIn+(spreadOut-spreadIn)*smooth(-.25,.25,u)
    const rndLat=(.008*rnd+.011*sShape*outer-.006*iSlope*inner+.010*uWidth*upperT)*soft
    // Lower splay fans the lower-outer pole outward while keeping the upper slope sleek.
    const lowerMask=smooth(.45,-.35,qSigned)
    const splayLat=splayAmp*lowerMask*soft*(.35+.65*outer)
    // Cleavage gathers the mid/lower-inner bowl softly inward without pinching the upper sternum.
    const clMask=inner*smooth(.85,-.15,qSigned)
    const dx=(spread*soft+rndLat)*u+sShift*soft+turn*dome*dome+rotLatAmp*dome+splayLat-.011*cl*clMask*soft
    const room=Math.max(0,.74*(sign*p[i]-.005))
    p[i]+=sign*(dx<0?(room>0?-room*Math.tanh(-dx/room):0):dx)
    // 3D vertical expansion: gentle upper lift, full lower-belly hang that anchors
    // smoothly at the inframammary fold so the underside rounds without folding.
    const hang=smooth(.65,-.35,qSigned)*smooth(-1,-.44,qSigned)
    const yGrow=(up?(upExpand+.005*Math.max(0,rnd))*q*soft:0)-dropAmp*hang*soft
    p[i+1]+=yShift*soft+yGrow+.005*cl*clMask*soft
  }
}

// Relax the band around the fold. The body's own fold, and the line
// where growth meets the ribs, both soften into one curved crease.
// ponytail: uniform Laplacian, a few passes; switch to cotangent weights if
// it ever shrinks the lower pole visibly.
function relaxFold(p,data,fold,amount){
  const {offsets,neighbors}=data.topology??=topology(data.anchor.length/3,data.triangles)
  const q=new Float32Array(fold.length/2*3)
  for(let pass=0;pass<10;pass++){
    for(let k=0,j=0;k<fold.length;k+=2,j+=3){
      const v=fold[k],s=offsets[v],e=offsets[v+1]
      let x=0,y=0,z=0
      for(let n=s;n<e;n++){const w=neighbors[n]*3;x+=p[w];y+=p[w+1];z+=p[w+2]}
      const t=.6*fold[k+1]*amount,c=e-s,i=v*3
      q[j]=p[i]+t*(x/c-p[i]);q[j+1]=p[i+1]+t*(y/c-p[i+1]);q[j+2]=p[i+2]+t*(z/c-p[i+2])
    }
    for(let k=0,j=0;k<fold.length;k+=2,j+=3){const i=fold[k]*3;p[i]=q[j];p[i+1]=q[j+1];p[i+2]=q[j+2]}
  }
}

export function shapeBreasts(data,rest,input,bindings){
  const settings=breastSettings(input)
  if(!settings)return rest
  const physics=settings.physics&&settings.physics.enabled!==false
  const p=rest.positions.slice()
  for(const {side,sign,growth,fold} of patches(data)){
    if(!settings[side])continue
    const s=settings[side]
    shapeCup(p,growth,sign,s,physics,settings.splitTilt===true)
    const relaxDrive=Math.max(s.size||0,physics?0:(s.gravity||0),(s.lower||0)*.7,(s.tilt||0)*.6,(s.underDepth||0)*.6)
    if(relaxDrive>0)relaxFold(p,data,fold,smooth(0,140,relaxDrive))
  }
  const breastCages=physics?settleBreasts(p,patches(data),settings,rest.positions,bindings):null
  return {...rest,positions:p,breastCages}
}
