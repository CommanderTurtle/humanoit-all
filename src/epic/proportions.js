import {clamp,extent,normals,smooth} from '../math/mesh.js'
import {footProportions,footProfile} from './foot-profile.js'
import {armBone,armCarry} from '../survey/correct.js'
import {readMeasures} from './tapes.js'

// Relative to the fitted identity, before posing. Linear dimensions are
// percentages, landmark shifts are millimetres in the standing bind frame.
export const primaryProportions=[
  ['headScale','Head size',-15,25],['head','Head size, same height',-12,35],['headWidth','Head width',-15,20],['neck','Neck width',-32,20],['neckTop','Upper neck width',-30,30],['neckLength','Neck length',-40,25,'mm'],
  ['shoulderY','Shoulder height',-60,30,'mm'],['shoulder','Shoulder span',-22,18],['shoulderSlope','Shoulder slope',-30,30,'mm'],['shoulderZ','Shoulder forward',-30,30,'mm'],
  ['upperBack','Upper back',-35,35,'mm'],
  ['underarm','Underarm fullness',-8,16,'mm'],['arm','Arm length',-20,25],['upper','Upper arm width',-30,30],
  ['lower','Forearm width',-30,30],['wrist','Wrist width',-35,30],['hand','Hand size',-26,20],
  ['chestSide','Upper rib flare',-8,24,'mm'],['chest','Rib width',-24,28],['waist','Waist width',-30,30],['hip','Hip width',-22,32],
  ['pelvisY','Pelvis height',-55,65,'mm'],['kneeY','Knee height',-50,55,'mm'],
  ['thigh','Thigh width',-22,30],['knee','Knee width',-25,25],
  ['calf','Calf width',-30,30],['ankle','Ankle width',-25,30],['foot','Foot size',-22,20],
  ['ribDepth','Rib depth',-25,30],['waistDepth','Waist depth',-25,30],
  ['seatDepth','Hip depth',-20,30],['legDepth','Thigh depth',-22,30],['shinDepth','Shin depth',-25,30],
  ['headZ','Head forward',-45,45,'mm'],['ribZ','Chest forward',-40,40,'mm'],
  ['waistZ','Waist forward',-36,36,'mm'],['seatZ','Hips forward',-40,40,'mm'],
  ['kneeZ','Knees forward',-40,40,'mm'],['ankleZ','Ankles forward',-30,30,'mm']
].map(([id,label,min,max,unit='%'])=>({id,label,min,max,unit,step:1,default:0}))

export const proportions=[...primaryProportions,...footProportions]

// Existing fits (including rigged saves) rely on the original arm mask.
// Only start a new mapping when there is no authored proportion field.
export function editProportions(detail){
  const values=detail.proportions??={}
  if(!Object.keys(values).length)detail.proportionVersion=2
  return values
}

export function checkProportions(values){
  if(!values||typeof values!=='object'||Array.isArray(values))throw Error('Invalid body proportions')
  for(const [key,v] of Object.entries(values)){
    const field=proportions.find(p=>p.id===key)
    if(!field||!Number.isFinite(v)||v<field.min||v>field.max)throw Error('Invalid body proportion '+key)
  }
}

const mix=(x,y,t)=>x+(y-x)*t
// Piecewise smooth changes across neighbouring anatomical stations. Keep
// the crown and soles fixed and taper each limb into the common trunk.
export function proportionField(data,rest,settings,version=2){
  const fitFoot=footProfile(rest,data,settings)
  const v=Object.fromEntries(primaryProportions.map(p=>[p.id,(settings[p.id]??0)/(p.unit==='mm'?1000:100)]))
  const joint=name=>{
    const k=data.jointNames.indexOf(name)*3
    return Array.from(rest.joints.subarray(k,k+3))
  }
  const [,hy,hz]=joint('head'),top=extent(rest.positions)[1]
  const [ax,ay,az]=joint('upperarm_l'),[ex,ey,ez]=joint('lowerarm_l'),[wx,wy,wz]=joint('hand_l')
  const [px,py]=joint('thigh_l'),[kx,ky]=joint('calf_l'),[fx,fy,fz]=joint('foot_l')
  const mid=(py+ay)*.5
  const neckBase=hy-.082
  // Joints pass their name so an arm bone can follow the shoulder rigidly.
  function warp(a,i,anchor=a,unit=1,bone){
    const side=Math.sign(a[i]),x=Math.abs(a[i]),y=a[i+1],z=a[i+2]
    const leg=smooth(py,py-.16,y),foot=smooth(fy+.1,fy,y)
    const shin=smooth(ky+.13,ky-.08,y),knee=smooth(fy,ky,y)
    const waist=smooth(py,mid,y),chest=smooth(mid,ay-.07,y),neck=smooth(ay-.02,hy-.06,y)
    const skull=smooth(neckBase,hy,y)
    const torso=mix(mix(v.hip,v.waist,waist),v.chest,chest)
    const depth=mix(mix(v.seatDepth,v.waistDepth,waist),v.ribDepth,chest)
    const forward=mix(mix(v.seatZ,v.waistZ,waist),v.ribZ,chest)
    const legX=mix(mix(fx,kx,knee),px,smooth(ky,py,y))
    const width=mix(mix(v.ankle,v.calf,smooth(fy,ky-.16,y)),v.knee,smooth(ky-.16,ky,y))
    const legWidth=mix(width,v.thigh,smooth(ky,py-.2,y))
    const shift=mix(v.kneeY*knee,v.pelvisY,smooth(ky,py,y))
    const up=mix(shift,v.shoulderY,smooth(py,ay,y))
    const collar=smooth(ay-.13,ay+.04,y)
    const frame=mix(v.neck,v.shoulder,smooth(ax*.25,ax,x))
    let X=x+mix(x*mix(torso,frame,collar),(x-legX)*legWidth*smooth(0,px*.65,x),leg)
    let Y=y+up
    let Z=z+mix(z*mix(depth,v.neck,neck)+forward,
      z*mix(v.legDepth,v.shinDepth,shin)+mix(v.ankleZ,v.kneeZ,knee)*smooth(py,ky,y),leg)
    X=mix(X,fx+(x-fx)*(1+v.foot),foot)
    Z=mix(Z,fz+v.ankleZ+(z-fz)*(1+v.foot),foot)
    X=mix(X,x*(1+v.head+v.headWidth),skull)
    // Distribute the extra head height down the spine instead of
    // compressing a short band at the base of the skull.
    const skullLine=hy-.055
    Y=mix(Y,y+(Math.max(y,skullLine)-top)*v.head,smooth(ay-.04,skullLine,y))
    // Allow a rounded cap instead of a hard corner at the deltoid.
    Y+=Math.min(0,v.shoulder)*.07*smooth(ax*.47,ax+.04,x)*smooth(ay-.03,ay+.065,y)
    Z=mix(Z,z+(z-hz)*v.head+v.headZ,smooth(ay-.04,hy-.012,y))
    // The fingertips hang at pelvis height. Separate the distal arms from
    // the hips in the template, where there is a clear lateral gap even
    // when a fitted identity brings the hands close to the body. Preserve
    // the fitted shoulder blend above the forearm.
    const templateX=Math.abs(anchor[i])*unit,templateY=anchor[i+1]*unit
    const shoulder=smooth(ax*.65,ax+.08,x)
    const arm=version===1?shoulder*smooth(py-.12,py+.08,y):
      mix(smooth(.21,.28,templateX),shoulder,smooth(1,1.12,templateY))
    if(arm){
      const ux=ex-ax,uy=ey-ay,uz=ez-az,uLen2=ux*ux+uy*uy+uz*uz
      const fx=wx-ex,fy=wy-ey,fz=wz-ez,fLen2=fx*fx+fy*fy+fz*fz
      const along=clamp(((x-ax)*ux+(y-ay)*uy+(z-az)*uz)/uLen2,0,1)
      // Keep foreRaw unclamped past the wrist so wrist->palm blending is C1-smooth
      // with zero step or bulge at the wrist plane (foreRaw = 1).
      const foreRaw=((x-ex)*fx+(y-ey)*fy+(z-ez)*fz)/fLen2
      const fore=clamp(foreRaw,0,1)
      const hand=smooth(.85,1.15,foreRaw)
      // Blend upper->forearm along the limb axis, and fade forearm width smoothly
      // through the wrist into the palm (radial only, never pulling the hand axially).
      const elbowBlend=smooth(.65,1.0,along)*smooth(-.10,.30,foreRaw)
      const wristZone=Math.exp(-(((foreRaw-.96)/.22)**2))
      const radialScale=mix(v.upper,v.lower,elbowBlend)*smooth(1.22,.82,foreRaw)+v.wrist*wristZone
      // Project onto limb centerline for purely radial (perpendicular) width scaling.
      const cx=mix(ax,ex,along)+fx*fore,cy=mix(ay,ey,along)+fy*fore,cz=mix(az,ez,along)+fz*fore
      const rx=x-cx,ry=y-cy,rz=z-cz
      // Remove axial component along the forearm near the wrist so radial scaling stays perpendicular.
      const fDot=(rx*fx+ry*fy+rz*fz)/fLen2
      const pWeight=smooth(.05,.35,foreRaw)
      const px=rx-pWeight*fDot*fx,py_=ry-pWeight*fDot*fy,pz=rz-pWeight*fDot*fz
      // Length + 3D hand scale around wrist.
      const lx=(mix(cx,wx,hand)-ax)*v.arm+(x-wx)*v.hand*hand
      const ly=(mix(cy,wy,hand)-ay)*v.arm+(y-wy)*v.hand*hand
      const lz=(mix(cz,wz,hand)-az)*v.arm+(z-wz)*v.hand*hand
      X=mix(X,x+ax*v.shoulder+lx+px*radialScale,arm)
      Y=mix(Y,y+v.shoulderY+ly+py_*radialScale,arm)
      // The inward-facing arm and the ribs need independent clearance.
      const inner=smooth(.18,.44,along)*smooth(.95,.53,along)*
        smooth(.012,-.035,x-mix(ax,ex,along))*smooth(ax*.9,ax+.036,x)
      X-=inner*v.underarm
      Z=mix(Z,z+v.ribZ+lz+pz*radialScale,arm)
    }
    // Slope and depth carry the whole arm with the shoulder, skin and joints
    // alike, so the deltoid never slides over its own pivot.
    if(v.shoulderSlope||v.shoulderZ){
      const carry=armCarry(templateX,templateY,bone!==undefined&&armBone.test(bone))
      Y-=v.shoulderSlope*carry;Z+=v.shoulderZ*carry
    }
    // Straighten or round the upper back in template coordinates, so it finds
    // the same anatomy at every stature. It ends below the skull and, like
    // other rear relief, stays off the skeleton.
    if(v.upperBack&&bone===undefined&&templateX<.255&&templateY<1.5){
      const hump=Math.exp(-(((templateY-1.365)/.11)**2))*smooth(1.5,1.41,templateY)
      Z+=v.upperBack*hump*smooth(.01,-.072,anchor[i+2]*unit)*smooth(.255,.075,templateX)
    }
    // Flare the lateral rib surface in front of the arm. This can
    // close a gap in projection without pushing the arm through the ribs.
    const rib=smooth(ax*.42,ax*.82,x)*smooth(ax*1.2,ax*.88,x)*
      smooth(ay-.2,ay-.11,y)*smooth(ay,ay-.075,y)*smooth(az,az+.056,z)
    X+=v.chestSide*rib
    // Neck and head-only controls work in template coordinates, so they find
    // the same anatomy at every stature and leave the shoulders alone.
    if(v.neckTop||v.neckLength||v.headScale){
      const tx=Math.abs(anchor[i])*unit,ty=anchor[i+1]*unit,tz=anchor[i+2]*unit
      // The throat and chin sit lower than the nape and skull base.
      const front=smooth(-.052,.06,tz),lateral=smooth(.143,.102,tx)
      if(v.neckTop){
        // Under the jaw only: the window drops at the throat and stops
        // inside the jaw corners.
        const w=smooth(1.445,1.49,ty)*smooth(1.575-.075*front,1.525-.06*front,ty)*smooth(.064,.048,tx)*smooth(.07,.04,tz)
        X+=X*v.neckTop*w
        Z+=(Z-hz+.012)*v.neckTop*w
      }
      // Scale the head about the top of the neck.
      if(v.headScale){
        const w=smooth(1.505-.06*smooth(-.02,.05,tz),1.565-.08*smooth(-.02,.05,tz),ty)*lateral*v.headScale
        X+=X*w;Y+=(y-(hy-.045))*w;Z+=(z-hz)*w
      }
      // Jaw and skull move rigidly, easing into the neck.
      Y+=v.neckLength*smooth(1.427-.042*front,1.568-.078*front,ty)*lateral
    }
    a[i]=side*X;a[i+1]=Y;a[i+2]=Z
    fitFoot?.(a,i)
  }
  return warp
}

export function shapeProportions(data,rest,settings,version=2){
  if(!settings||!Object.values(settings).some(Boolean))return rest
  const warp=proportionField(data,rest,settings,version)
  const positions=rest.positions.slice(),joints=rest.joints.slice()
  for(let i=0;i<positions.length;i+=3)warp(positions,i,data.anchor)
  // The template joint archive uses centimetres, while anchors use metres.
  const unit=data.jointBase ? .01 : 1
  for(let i=3;i<joints.length;i+=3)warp(joints,i,data.jointBase,unit,data.jointNames[i/3])
  const cm=Float32Array.from(positions,x=>x*100)
  const values=readMeasures(data,rest.samples,cm,rest.raw)
  return {...rest,positions,joints,values,normals:normals(positions,data.triangles)}
}
