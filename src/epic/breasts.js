import {settleBreasts} from './breast-physics.js'
import {clamp,contact,smooth,topology} from '../math/mesh.js'

export const breastControls=[
  ['size','Size',-30,300,'%','Grow around the existing centers. Spacing stays fixed.'],
  ['projection','Projection',-12,20,'mm','Move the front surface forward or back.'],
  ['width','Width',-25,25,'%','Widen or narrow the base around each center.'],
  ['shapeProfile','Shape profile',0,400,'%','Cycle smoothly through 5 distinct breast profiles: 0% Natural Pear, 100% Full Globe, 200% Heavy Pendulous, 300% Athletic Compact, 400% Sculpted Push-Up.'],
  ['roundness','Roundness',-100,100,'%','Change the transition from a tapered profile to a rounded one.'],
  ['upper','Upper fullness',-100,100,'%','Shape the upper curve toward the collarbone.'],
  ['topSlope','Upper slope',-100,100,'%','Angle the upper slope from a concave ski-slope (negative) to a full high slope (positive).'],
  ['upperWidth','Upper slope width',-100,100,'%','Narrow the upper mammary slopes into a sleek teardrop (negative) or broaden them across the upper chest (positive).'],
  ['upperWidthIn','Upper inner width',-100,100,'%','Narrow or broaden the upper inner slope toward the sternum only.'],
  ['upperWidthOut','Upper outer width',-100,100,'%','Narrow or broaden the upper outer slope toward the shoulder and armpit only.'],
  ['lower','Lower fullness',-100,100,'%','Adjust fullness above the lower fold.'],
  ['underDepth','Under-breast depth',-100,100,'%','Deepen or soften the lower-pole overhang and inframammary crease.'],
  ['tilt','Breast tilt',-100,100,'%','Spin each breast around its forward Z axis: positive rolls the upper slope inward and lower pole outward; negative rolls the upper slope outward and lower pole inward.'],
  ['splay','Lower splay',-100,100,'%','Fan the lower-outer poles outward (positive) or tuck them closer together (negative) independently of tilt.'],
  ['rotation','Breast rotation',-100,100,'%','Rotate the breast globe and nipple outward toward the sides (positive) or inward toward the midline (negative).'],
  ['innerSlope','Inner slope',-100,100,'%','Control the steepness and depth of the inner slope toward the sternum.'],
  ['sideShape','Side fullness',-100,100,'%','Round the outer side contour outward or tuck it closer to the ribs.'],
  ['lift','Lift',-15,20,'mm','Move the whole shape up or down.'],
  ['spacing','Spacing',-34,22,'mm','Change the total span. Each side moves by half the setting.'],
  ['gravity','Gravity',-100,100,'%','Shift fullness downward and lower the tip. Negative values give more support.'],
  ['direction','Direction',-100,100,'%','Turn the tip toward the midline (negative) or outward (positive). The base stays in place.'],
  ['cleavage','Cleavage',-100,100,'%','Gather fullness toward the midline until both sides meet, or let it fall away to the side.'],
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
  ['nippleLift','Nipple position',-50,50,'mm','Move the nipple and areola up or down on the breast.'],
  ['nippleSpread','Nipple spacing',-50,50,'mm','Move the nipple and areola toward the side (positive) or the midline.']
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
    // Base pole (30° yaw, 9° pitch) aligns with the ribcage's anatomical
    // breast normal (~29.4° outward). Smooth tanh saturation on pitch keeps
    // the nipple/areola anchored naturally on the crown even when stacking
    // Gravity + Breast tilt + Teardrop rather than sliding off the bottom.
    const sp=clamp(v('shapeProfile'),0,4)
    const profW=k=>{const d=Math.abs(sp-k);return d>=1?0:smooth(1,0,d)}
    const wGlobe=profW(1),wTear=profW(2),wPerky=profW(3),wSculpt=profW(4)
    // True Z-axis roll (tiltV) spins the breast in the front X-Y plane, shifting
    // the crown subtly outward on +tilt / inward on -tilt without fighting gravity.
    const globeYaw=clamp(30+18*v('rotation')+13*v('direction')+6*tiltV+9*splayV-4*v('cleavage')-3*v('innerSlope')+5*v('sideShape')+4*wPerky-4*wSculpt,10,62)*deg
    const rawPitch=-14*v('gravity')+4*v('lower')+3*v('underDepth')-3*v('upper')-3*v('topSlope')+6*wGlobe-9*wTear+5*wPerky+4*wSculpt
    const globePitch=clamp(9+19*Math.tanh(rawPitch/22),-18,26)*deg
    // Subtle local crown-pivot sculpting in shapeCup handles ~20% of the flesh
    // follow while 80% glides cleanly across the shaped tangent plane so the
    // breast base stays put and the nipple/areola never warp.
    return {areola:tight,puff:(1+v('areolaPuff'))*(1-.3*e),cone:v('areolaCone'),
      areolaCrease:v('areolaCrease'),areolaEdge:v('areolaEdge'),nippleCrease:v('nippleCrease'),
      globeYaw,globePitch,
      hue:v('areolaHue'),tone:v('areolaTone'),
      nipple:Math.min((1+v('nippleSize'))*(1-.1*e)*(1-(t>0?.25:.35)*t),1.6*tight),
      height:(1+v('nippleHeight')+.6*e)*(1+(t>0?.5:.45)*t),point:t,tilt:v('nippleTilt'),lift:.80*v('nippleLift')/10,spread:.80*v('nippleSpread')/10,labia:1+labia,mons}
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
  if(input?.splitUpperWidth===true)result.splitUpperWidth=true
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
      const zwall=smooth(.052,.115,z)*smooth(.19-.025*ax,.148-.038*ax,x)
      const gwall=smooth(0,.032,x)*zwall
      if(gwall&&s>-.12&&s<.15)growth.push({i,s,y,wall:gwall,zwall})
      // Narrow band strictly above the fold so smoothing never blurs the
      // inframammary crease into a webbed ramp onto the ribs.
      const band=smooth(0,.05,x)*smooth(-.074,-.058,y)*smooth(-.038,-.052,y)*smooth(1.2,.85,Math.abs(u))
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
  const {size=0,projection=0,width=0,shapeProfile=0,roundness=0,upper=0,topSlope=0,upperWidth=0,upperWidthIn=0,upperWidthOut=0,lower=0,underDepth=0,tilt=0,splay=0,rotation=0,innerSlope=0,sideShape=0,lift=0,spacing=0,direction=0,cleavage=0,nippleLift=0,nippleSpread=0}=s
  // Always apply anatomical sculpted gravity (even when soft-body physics is
  // enabled); physics adds dynamic motion on top rather than zeroing Gravity.
  const gravity=s.gravity||0
  const big=size/100
  const vol=big<=1?big:1+.65*(big-1)
  const posVol=Math.max(0,vol)
  const g=gravity/100,uFull=upper/100,lFull=lower/100,rnd=roundness/100,cl=cleavage/100
  const tSlope=topSlope/100,iSlope=innerSlope/100,uDepth=underDepth/100,sShape=sideShape/100
  const uWidthIn=clamp((upperWidth+upperWidthIn)/100,-1,1)
  const uWidthOut=clamp((upperWidth+upperWidthOut)/100,-1,1)
  const rot=rotation/100
  // Continuous 5-profile morph cycle (0..400%):
  //   0% = Natural Pear | 100% = Full Globe | 200% = Heavy Pendulous
  // 300% = Athletic Compact | 400% = Sculpted Push-Up
  const sp=clamp(shapeProfile/100,0,4)
  const profW=(k)=>{const d=Math.abs(sp-k);return d>=1?0:smooth(1,0,d)}
  const wGlobe=profW(1),wTear=profW(2),wPerky=profW(3),wSculpt=profW(4)
  // Subtle localized (x, y, z) crown-pivot sculpting for Nipple position and
  // Nipple spacing: acts only on the small front crown around the apex so the
  // overall breast base/fold stays stationary instead of pushing/pulling.
  const nipScale=smooth(-.30,0,vol)
  const nipU=nipScale*clamp(nippleSpread/50,-1,1),nipV=nipScale*clamp(nippleLift/50,-1,1)
  const nipDx=.0075*nipU,nipDy=.0075*nipV
  // True Z-axis roll for Breast tilt: spins the whole breast shape around its
  // forward Z axis (±25° in the front X-Y plane, mirrored per side). Orthogonal
  // to Gravity and Lift so they never fight or fold skin.
  const tiltEff=tilt/100
  const tiltAngle=.44*tiltEff
  const cosT=Math.cos(tiltAngle),sinT=Math.sin(tiltAngle)
  const splayEff=clamp((splitTilt?0:.30*tiltEff)+splay/100,-1,1)
  // Soft-tissue Gravity & profile pendulum (calibrated to TWB Gravity2 / AntBody):
  // completely independent of Z-axis Breast tilt.
  const droopRaw=g+.75*wTear-.40*wPerky-.35*wGlobe-.25*wSculpt
  const droop=1.25*Math.tanh(droopRaw/1.25)
  const droopPos=Math.max(0,droop),droopNeg=Math.max(0,-droop)
  const yShift=.001*lift
  const sShift=.0005*spacing
  // 3D volumetric scaling: shift top/low coherently with Lift so Lift works
  // cleanly at Size=0% AND Lift=-15mm never crushes the lower pole into the fold.
  // Realism: as size or droop grows, the upper slope behind the nipple flattens
  // gracefully while the base footprint becomes broader and more circular.
  const top=clamp(.104+.008*posVol+.016*tSlope-.006*droop+.55*Math.max(0,yShift)+.020*wGlobe+.006*wTear-.014*wPerky+.005*wSculpt,.080,.136)
  const low=clamp(.064+.006*Math.min(1.5,posVol)+.012*droopPos-.007*droopNeg+.006*Math.max(0,lFull)+.85*Math.max(0,-yShift)+.012*wTear+.008*wGlobe-.012*wPerky-.004*wSculpt,.054,.098)
  // Saturated crown peak: nipple/areola settles smoothly to a realistic limit
  // and remains cleanly anchored rather than sliding off the bottom of the cup.
  const peak=clamp(-.008*posVol-.010*droop+.55*yShift+.012*wGlobe-.008*wTear+.010*wPerky+.014*wSculpt,-.024,.028)
  const wScale=1+.009*width
  // Circular base broadening with volume, Full Globe, and Heavy Pendulous;
  // narrower sculpted base on Sculpted Push-Up.
  const circBase=.08*smooth(.35,1.6,posVol)
  const wIn=Math.max(.050,.074*(1+.20*posVol+circBase+.14*iSlope-.05*Math.max(0,splayEff)-.08*rot+.09*wGlobe+.08*wTear+.05*wPerky-.12*wSculpt)*wScale)
  const wOut=Math.max(.060,.098*(1+.28*posVol+circBase+.18*sShape+.10*splayEff+.10*rot+.18*wGlobe+.16*wTear+.08*wPerky-.14*wSculpt)*wScale)
  // Balanced 3D pear volume scaling with strong profile expression.
  const baseAmp=.0315*vol+.001*projection
  const amp=baseAmp<-.012?-.012+.007*Math.tanh((baseAmp+.012)/.007):baseAmp
  // Asymmetric lateral expansion: breasts round naturally outward along the
  // curved ribcage while filling a soft curved medial cleavage (never a flat wall).
  const spreadOut=.039*vol+.012*(width/25)+.016*wGlobe+.014*wTear+.008*wPerky-.014*wSculpt
  const spreadIn=.024*vol+.010*(width/25)+.007*wGlobe+.007*wTear-.008*wSculpt
  const upExpand=.006*posVol+.008*tSlope-.006*droop+.012*wGlobe-.006*wPerky+.012*wSculpt
  // Active inward gathering drive (only when cleavage > 0, spacing < 0, or
  // inward rotation < 0). Zero for all other presets so saved characters such
  // as Petite 01 remain bit-identical.
  const clPos=Math.max(0,cl),spIn=Math.max(0,-sShift),rotIn=Math.max(0,-rot)
  const gatherDrive=clPos+spIn/.017+rotIn
  const gatherBlend=smooth(0,.22,gatherDrive)
  // Cap total whole-cup inward travel so stacking spacing + cleavage + rotation
  // brings the inner lobes smoothly together while keeping the apex naturally
  // placed and preventing the tip from ever overtaking the inner wall.
  const cupWant=spIn+.022*clPos*(1+.12*posVol)+.012*rotIn*(1+.15*posVol)
  const cupShift=gatherDrive>0?contact(cupWant,.028+.004*Math.min(1.5,posVol)):0
  const extraIn=Math.max(0,cupShift-spIn)
  // A narrow or gathered cup has less room on the side the tip turns toward.
  // Past that the slope would fold over itself.
  const slack=(direction<0?wIn:wOut)*.62-1.2*Math.max(0,Math.sign(direction)*sShift)-(direction<0?1.3*extraIn:0)-Math.max(0,-spreadIn)
  const turn=Math.sign(direction)*Math.min(Math.abs(.00014*direction)*(1+.45*posVol),Math.max(0,slack))
  const splayInCap=Math.max(0,wOut*.35-Math.max(0,-spreadOut))
  const splayAmp=splayEff>=0?.016*splayEff:-Math.min(.014*(-splayEff),splayInCap)
  // Breast rotation rolls the globe outward (+rot) or inward (-rot) around the
  // chest-wall root, clamped safely on the medial side so cups never cross.
  const rotInCap=Math.max(0,wIn*.45-1.1*Math.max(0,-sShift)-Math.max(0,-spreadIn))
  const rotLatAmp=rot>=0?.018*rot*(1+.3*posVol):-Math.min(.015*(-rot)*(1+.25*posVol),rotInCap)
  // When gathering is active, roll inward rotation through the monotone cup
  // shift rather than stacking an apex-only spike that could fold a narrow cup.
  const rotLatEff=rot<0&&gatherDrive>0?rotLatAmp*(1-.85*gatherBlend):rotLatAmp
  // Strictly-convex pear-sphere exponents on m = 1 - r^2:
  // - Natural upper-slope flattening behind the nipple as volume or droop grows
  // - Full Globe (wGlobe) fills the upper & lower dome into a bold spherical orb
  // - Heavy Pendulous (wTear) scoops upper slope & rounds the heavy circular lower drop
  // - Athletic Compact (wPerky) tightens into a firm compact dome
  // - Sculpted Push-Up (wSculpt) lifts a high, narrow-base push-up contour
  const upperFlat=.16*smooth(.45,1.8,posVol)*(1-.85*wGlobe-.55*Math.max(0,rnd))
  const pUpper=clamp(1.60+upperFlat-.34*uFull-.36*tSlope+.36*droopPos-.30*droopNeg-.72*wGlobe+.42*wTear+.22*wPerky-.46*wSculpt,.84,2.45)
  const pHoriz=clamp(1.25-.16*lFull-.10*droopPos+.08*droopNeg-.05*Math.min(1.5,posVol)-.24*wGlobe-.10*wTear+.34*wPerky-.16*wSculpt,.92,1.95)
  // Soft-tissue lower arc: smooth convex Z off the crease so Y drops fast
  // beside the ribcage before swelling roundly into the lower hanging belly.
  const pVert=clamp(1.16-.10*lFull-.10*uDepth-.06*droopPos+.10*droopNeg-.05*Math.min(1.5,posVol)-.16*wGlobe-.14*wTear+.30*wPerky-.12*wSculpt,.92,1.65)
  // Soft-tissue pendulum hang:
  // Scales smoothly with cup volume so a small chest hangs subtly while a large
  // chest hangs into a deep, lush pendulous teardrop right beside the ribcage
  // (zero horizontal air gap at the inframammary fold).
  const volHang=.14+.86*smooth(-.30,1.4,vol)
  const gravHang=.068*droopPos*volHang+.014*wTear*volHang
  const pushLift=.026*droopNeg*volHang+.012*wSculpt*volHang
  const bellyDrop=Math.max(-.010,.010*posVol+.005*Math.max(0,lFull)+.006*Math.max(0,uDepth)+.008*wTear-.008*wPerky-.004*wGlobe)
  const latCenter=sShift-.35*extraIn
  for(const {i,s:lat,y,wall,zwall} of growth){
    // Apply true Z-axis roll around each breast's center (latCenter, peak):
    // rotating evaluation coords by -tiltAngle spins the entire breast shape
    // counter-clockwise on the left / clockwise on the right for +tilt.
    const dLat=lat-latCenter,dY=y-peak
    const latRot=tiltAngle?dLat*cosT+dY*sinT:dLat
    const yR=tiltAngle?peak-dLat*sinT+dY*cosT:y
    if(yR>=top||yR<=-low)continue
    // Anatomical teardrop taper in the breast's own rotated frame:
    // Under positive gravity, upper tissue drains downward into a wider,
    // bag-like lower pole resting against the upper abdomen.
    const upperT=smooth(-.015,.048,yR-peak)
    const lowerBowl=1+(.06+.10*wTear+.20*droopPos+.05*wGlobe-.05*wPerky)*(1-upperT)
    const rndBroadOut=(.14*Math.max(0,rnd)+.26*wGlobe-.12*wTear-.08*wPerky-.08*wSculpt)*upperT
    // Keep inner medial widening gentler on Globe/Sculpted profiles so they
    // don't push steep vertical banks against the sternum (avoiding a U-trough).
    const rndBroadIn=(.06*Math.max(0,rnd)+.09*wGlobe-.12*wTear-.08*wPerky-.08*wSculpt)*upperT
    // Under positive gravity, upper tissue drains downward into the lower sack,
    // sleeking the upper-outer and upper-inner slopes into a natural teardrop.
    const gravTaperIn=.08*droopPos*upperT
    const gravTaperOut=.18*droopPos*upperT
    const wInEff=wIn*clamp(1-(.14-(uWidthIn>=0?.42:.20)*uWidthIn)*upperT+rndBroadIn-gravTaperIn,.50,1.72)*lowerBowl
    const wOutEff=wOut*clamp(1-(.09-(uWidthOut>=0?.45:.22)*uWidthOut)*upperT+rndBroadOut-gravTaperOut,.50,1.84)*lowerBowl
    const u=latRot/(latRot<0?wInEff:wOutEff)
    const up=yR>peak
    // Follow the real anatomical U-shaped inframammary arc (~28% lift toward
    // the inner/outer sides) so ribcage skin below the lateral/medial curve
    // stays 100% flush on the ribs (zero underboob webbing, round pear base).
    const imfLift=(.28-.06*wGlobe-.04*wTear)*Math.min(1,u*u)+.06*smooth(0,-.85,u)
    const lowEff=low*(1-imfLift)
    const q=up?(yR-peak)/(top-peak):(peak-yR)/(peak+lowEff)
    const r2=u*u+q*q
    let dx=0,dome=0,outer=0
    if(r2<1){
      const m=1-r2
      // Smooth curvature transition across yR=peak in the breast's own frame.
      const tUp=smooth(-.03,.045,yR-peak)
      const inner=smooth(.18,-.72,u)
      outer=smooth(-.15,.75,u)
      // Smooth C2 rim taper so power-sphere profiles meet the chest wall cleanly.
      const rim=smooth(1,.82,r2)
      const vWeight=r2>1e-6?(q*q)/r2:0
      const pLower=pHoriz+(pVert-pHoriz)*vWeight
      const pBase=clamp((pLower+(pUpper-pLower)*tUp)*(1+.18*inner*(1-.45*iSlope))*(1-.14*sShape*outer),.76,2.45)
      const pEff=rnd>=0?pBase+(1.05-pBase)*.80*rnd:pBase+(1.85-pBase)*.65*(-rnd)
      const shape=Math.pow(m,pEff)*rim
      dome=shape*wall
      const soft=m*rim*wall
      const qSigned=up?q:-q
      // Soft-tissue Gravity Z (soft-bag drape against upper abdomen):
      // - Upper slope scoops sleekly concave toward chest wall (-Z)
      // - Mid-lower projection settles slightly flatter against the upper
      //   abdomen instead of jutting forward, transferring volume into bottom
      //   width and vertical droop along the abdomen.
      // - Negative gravity (push-up) fills the upper pole and lifts the crown
      const upperScoop=up?Math.sin(Math.PI*clamp(q,0,1))*dome:0
      const lowerRound=smooth(.20,-.55,qSigned)*dome
      // Flatten the projecting front/mid-lower bag belly slightly toward the
      // upper abdomen while leaving the rear fold (qSigned < -0.55) untouched.
      const bagFlat=droopPos>0?-.008*droopPos*smooth(.45,-.15,qSigned)*smooth(-.60,-.18,qSigned)*dome:0
      const gravZ=-.017*droopPos*upperScoop+.008*droopPos*lowerRound+bagFlat+.012*droopNeg*tUp*dome
      const rotZ=.010*rot*(outer-inner)*dome
      // Gentle under-breast crease seating into the U-arc fold (fades out under
      // strong gravity so the hanging fold never gets pushed back into the ribs).
      const creaseDrive=Math.min(1.10,Math.max(0,.42*smooth(.20,1.1,posVol)+Math.max(0,uDepth)+.28*wSculpt+.15*wGlobe-.35*wPerky))*(1-.85*smooth(0,.65,droopPos))
      const imfTuck=creaseDrive>0?-.0042*creaseDrive*smooth(-.70,-.94,qSigned)*smooth(-1,-.88,qSigned)*wall:0
      const rndAmp=rnd>=0?.011*rnd*tUp*dome-.004*rnd*(1-tUp)*smooth(.35,-.35,qSigned)*dome:-.006*(-rnd)*dome
      const uZIn=(uWidthIn>=0?.015:.006)*uWidthIn,uZOut=(uWidthOut>=0?.016:.006)*uWidthOut
      const slopeZ=(.011*tSlope*tUp+.010*iSlope*inner+.011*sShape*outer+.012*uDepth*(1-tUp)+upperT*(uZIn*inner+uZOut*outer))*dome
      const poleAmp=amp*(1+.20*uFull*tUp+.22*lFull*(1-tUp))+.009*(uFull*tUp+lFull*(1-tUp))+.008*cl*inner
      // Tight local crown-pivot weight around the front apex.
      const crownPivot=(nipU||nipV)?Math.exp(-r2/.26)*dome:0
      const nipZ=crownPivot?(.0055*(nipU*u+nipV*qSigned)*crownPivot):0
      // Soften medial-sternum wall on Full Globe / Sculpted profiles when
      // Cleavage is not actively gathering, avoiding any rigid U-trough.
      const sternumEase=1-.35*(wGlobe+wSculpt+.5*Math.max(0,rnd))*smooth(.055,.012,sign*p[i])*(1-clPos)
      // Expressive 5-profile Z sculpting (calibrated to TWB DoubleMelon,
      // AntBody/Gravity2, Athletic, and PushUp):
      const profZ=(
        (.014+.018*tUp)*wGlobe+
        (-.010*upperScoop+.014*lowerRound)*wTear+
        (-.010+.005*smooth(.55,-.25,qSigned))*wPerky+
        (.018+.012*tUp)*wSculpt
      )*sternumEase*dome
      const zAdd=poleAmp*dome+rndAmp+profZ+slopeZ+gravZ+rotZ+imfTuck+nipZ
      p[i+2]+=zAdd
      // 3D lateral rounding: smooth radial pear/circular profile tapering
      // cleanly into the U-arc bottom rim.
      const spread=spreadIn+(spreadOut-spreadIn)*smooth(-.25,.25,u)
      const pearLat=m*(1-(.34-.18*wGlobe-.14*wTear-.10*wSculpt)*smooth(-.20,-.95,qSigned))*wall
      const uLatIn=(uWidthIn>=0?.022:.010)*uWidthIn,uLatOut=(uWidthOut>=0?.024:.010)*uWidthOut
      const profLat=(.007*rnd+.016*wGlobe+.014*wTear+.006*wPerky-.012*wSculpt)*(u<0?.35+.65*clPos:1)
      const rndLat=(profLat+.011*sShape*outer-.006*iSlope*inner+upperT*(uLatIn*inner+uLatOut*outer))*soft
      // Coherent Z-axis roll skin displacement (spins the flesh smoothly in
      // the front X-Y plane alongside the rotated dome shape).
      const tiltDx=tiltAngle?(dLat*(cosT-1)-dY*sinT)*.42*soft:0
      const tiltDy=tiltAngle?(dLat*sinT+dY*(cosT-1))*.42*soft:0
      const lowerMask=smooth(.45,-.35,qSigned)
      const splayLat=splayAmp*lowerMask*soft*(.35+.65*outer)
      const clMask=inner*smooth(.85,-.15,qSigned)
      const turnEff=turn<0&&gatherDrive>0?turn*(1-.45*gatherBlend):turn
      // Soft-bag gravity: compute smooth forward projection off the ribcage,
      // droop it along the upper abdomen, and stretch the bottom width laterally
      // as the lower pole flattens against the abdomen (volume conservation).
      const zProjRaw=Math.max(0,zAdd+.034*dome)
      const zProj=.108*Math.tanh(zProjRaw/.108)
      const bagMask=smooth(.30,-.50,qSigned)
      const bagLat=droopPos>0?.26*droopPos*zProj*bagMask*(u<0?.55:1):0
      dx=(spread*pearLat+rndLat+bagLat)*u+sShift*soft+tiltDx+nipDx*crownPivot+turnEff*dome*dome+rotLatEff*dome+splayLat-(cl<0?.011*cl*clMask*soft:0)
      // Pure C2 gravitational shear proportional to actual forward projection
      // zProj off the ribcage:
      // - Inherits the exact C2 smoothness of the breast surface everywhere
      //   (zero sternum pinch, zero side-profile crease, zero sawtooth even at
      //   Size 300% + Gravity 100%).
      // - Drapes downward along the upper abdomen right off the inframammary
      //   crease (zero hollow air gap) without needing any hard clamp or grid.
      const lowQ=up?0:clamp(q,0,1)
      const bellyArc=up?0:Math.sin(Math.PI*Math.pow(lowQ,.78))*smooth(.90,.32,lowQ)*Math.max(0,1-u*u)*wall
      const shearW=.65+.58*smooth(.55,-.45,qSigned)
      const shearDrive=droopPos+.20*wTear
      const hangY=-1.03*shearDrive*zProj*shearW+pushLift*smooth(-.85,.25,qSigned)*soft
      // Lift & downward tilt stay bounded near the crease when < 0 so
      // Lift=-15mm + Gravity + Tilt never pushes fold-adjacent skin into ribs.
      let liftY=yShift*soft,tiltDyEff=tiltDy
      if(!up&&(liftY+tiltDyEff)<0){
        const roomY=Math.max(0,Math.min(y,yR)+lowEff)
        const tot=-(liftY+tiltDyEff),capped=contact(tot,.55*roomY)
        const sc=tot>1e-6?capped/tot:1
        liftY*=sc;tiltDyEff*=sc
      }
      const yGrow=(up?(upExpand+.005*Math.max(0,rnd))*q*soft:0)-bellyDrop*bellyArc+hangY+tiltDyEff+nipDy*crownPivot
      // BHUNP-calibrated upper-inner rounding lift when gathering cleavage so
      // the top of the cleavage forms a lush curved arc rather than a triangle.
      const clUpperLift=clPos>0?.006*clPos*dome*smooth(.35,-.55,u)*smooth(-.20,.55,qSigned):0
      p[i+1]+=liftY+yGrow+.005*cl*clMask*soft+clUpperLift
    }
    // Whole-cup medial gathering on a C2-smooth vertical & outer window (not
    // clipped by r2=1 and without a steep sternum x-ramp), so d(push)/dx <= 0
    // across the inner lobe and contact() guarantees strict monotonicity.
    if(gatherDrive>0){
      const vWin=smooth(top,peak+.35*(top-peak),y)*smooth(-low,peak-.25*(peak+low),y)
      const outerFade=smooth(wOutEff*1.05,-.01,lat)
      dx-=extraIn*vWin*outerFade*zwall
    }
    if(dx===0)continue
    const from=sign*p[i]
    let movedIn=0,comp=0
    if(dx<0){
      const push=-dx
      if(gatherDrive>0){
        const oldRoom=Math.max(0,.74*(from-.005))
        const oldMove=oldRoom>0?oldRoom*Math.tanh(push/oldRoom):0
        const avail=Math.max(0,from-.0016)
        const newMove=contact(push,avail)
        movedIn=oldMove+(newMove-oldMove)*gatherBlend
        comp=Math.max(0,push-newMove)*gatherBlend
      }else{
        const room=Math.max(0,.74*(from-.005))
        movedIn=room>0?room*Math.tanh(push/room):0
      }
      p[i]-=sign*movedIn
    }else{
      p[i]+=sign*dx
    }
    // Volume-preserving soft-tissue response when gathered:
    // 1. Follow the convex ribcage arc forward as the cup rolls medially.
    // 2. Redistribute lateral midline compression into a broad, convex
    //    medial-anterior cushion while keeping the sternum valley recessed.
    if(gatherDrive>0&&dome>0&&(movedIn>0||comp>0)){
      const valleyRecess=smooth(.003,.024,from)
      const cushion=dome*smooth(.60,-.25,u)*valleyRecess
      const bulge=contact(.52*comp,.014)*cushion
      const arcFollow=.14*movedIn*dome*(.35+.65*outer)*gatherBlend
      p[i+2]+=bulge+arcFollow+.006*clPos*cushion
      p[i+1]+=.20*bulge
    }
  }
}

// Relax the band around the fold. The body's own fold, and the line
// where growth meets the ribs, both soften into one curved crease.
// ponytail: uniform Laplacian, a few passes; switch to cotangent weights if
// it ever shrinks the lower pole visibly.
function relaxFold(p,data,fold,amount){
  const {offsets,neighbors}=data.topology??=topology(data.anchor.length/3,data.triangles)
  const q=new Float32Array(fold.length/2*3)
  for(let pass=0;pass<2;pass++){
    for(let k=0,j=0;k<fold.length;k+=2,j+=3){
      const v=fold[k],s=offsets[v],e=offsets[v+1]
      let x=0,y=0,z=0
      for(let n=s;n<e;n++){const w=neighbors[n]*3;x+=p[w];y+=p[w+1];z+=p[w+2]}
      const t=.25*fold[k+1]*amount,c=e-s,i=v*3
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
