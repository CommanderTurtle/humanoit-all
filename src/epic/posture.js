import {smooth} from '../math/mesh.js'

// Measurement 28 is Masculine/Feminine. The upper-body refinement is meant for
// feminine bodies: neutral ones get about a quarter of it, masculine ones none.
export const upperBodyStrength=values=>smooth(-.5,1,values?.[28]??1)

// The generated idle rolls both collarbones 5 degrees forward. On a narrow
// shoulder that sets the arm in front of the rib cage and leaves the back
// standing out behind it, so open the shoulders by 3 degrees. Works on pose
// channels, nine per joint, with the forward roll in the sixth.
const open=3*Math.PI/180
export function openShoulders({engine,jointNames},values){
  const angle=engine==='epic'?open*upperBodyStrength(values):0
  if(!angle)return null
  const roll=['clavicle_l','clavicle_r'].map(name=>jointNames.indexOf(name)).filter(i=>i>=0).map(i=>9*i+5)
  return channels=>{for(const k of roll)channels[k]+=angle}
}
