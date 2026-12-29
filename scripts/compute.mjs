// Build and run the Blood compute engine the local editor passes shape
// kernels to. See docs/compute-native.md.
import {spawn} from 'node:child_process'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {homedir} from 'node:os'

const root=fileURLToPath(new URL('../',import.meta.url))
const binary=join(root,'compute','compute-server')
const blood=process.env.BLOOD_BIN||join(homedir(),'.blood','bin','blood')
const port=process.env.HUMANOIT_COMPUTE_PORT||'5881'
const [command='run',...rest]=process.argv.slice(2)

function run(program,args,cwd){
  return new Promise((resolve,reject)=>{
    const child=spawn(program,args,{cwd,stdio:'inherit',env:process.env})
    child.on('error',reject)
    child.on('close',code=>code===0?resolve():reject(Error(program+' '+args.join(' ')+' failed')))
  })
}

async function status(){
  try{
    const reply=await fetch('http://127.0.0.1:'+port+'/status',{signal:AbortSignal.timeout(3000)})
    console.log(await reply.text())
  }catch{
    console.log(JSON.stringify({ready:false,error:'The compute engine is not running on port '+port+'.'}))
    process.exitCode=1
  }
}

if(command==='build')await run(blood,['build','.','--lto','thin','-o','compute-server'],join(root,'compute')).catch(e=>{console.error(String(e.message));process.exit(1)})
else if(command==='status')await status()
else if(command==='run'){
  if(!existsSync(binary)){
    console.error('The engine is not built. Run: npm run compute:build')
    console.error('(or set BLOOD_BIN to a blood other than ~/.blood/bin/blood)')
    process.exit(1)
  }
  console.log('Blood compute engine on http://127.0.0.1:'+port+'/ - Ctrl-C stops it.')
  await run(binary,rest,join(root,'compute')).catch(e=>{if(e?.code!=='ERR_CHILD_PROCESS_STDIO_MAXBUFFER')throw e})
}
else{
  console.error('Usage: npm run compute[:build|:status] [extra engine arguments]')
  process.exit(2)
}
