// The browser-shaped half of the duel: instantiate the Blood wasm32 cdylib in
// V8 (the engine the editor ships on) and time `grid_best` by its slope between
// two rep counts, which cancels the one-off patch build inside the call.
import {readFileSync} from 'node:fs'

const n=+(process.argv[2]??150)
const bytes=readFileSync(new URL('./grid.wasm',import.meta.url))
const inst=await WebAssembly.instantiate(await WebAssembly.compile(bytes),{})
const e=inst.exports
if(e.__wasm_call_ctors)e.__wasm_call_ctors()

const call=reps=>{
  const t=process.hrtime.bigint()
  const keep=e.grid_best(n,reps)
  return {ns:Number(process.hrtime.bigint()-t),keep}
}
call(8)
const sample=(reps,tries=15)=>{
  let best=Infinity,keep=0n
  for(let k=0;k<tries;k++){const r=call(reps);if(r.ns<best){best=r.ns;keep=r.keep}}
  return {ns:best,keep}
}
const few=sample(8),many=sample(192)
const perRep=(many.ns-few.ns)/(192-8)
console.log(`wasm   n=${n} per_rep_ns=${Math.round(perRep)} module_bytes=${bytes.length} exports=${Object.keys(e).join(',')} keep=${many.keep.toString()}`)
