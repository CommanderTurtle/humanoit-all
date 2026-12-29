// Hand shape compute to the Blood engine on this computer. The same ported
// kernels the editor runs through the JavaScript fallback answer here as raw
// float buffers; see docs/compute-native.md. Binary in and out, so the only
// thing crossing the process boundary is the bytes the kernels read.
import {request} from 'node:http'

// Not under /api, which the website's own worker answers.
const route='/compute'
const loopback=['127.0.0.1','::1','::ffff:127.0.0.1']
// Float payloads, sized for the largest fitted bodies: a 300k-vertex rebuild
// sends anchor+regions+positions in one POST.
const limits={grid:64<<20,arms:96<<20,tissue:4<<20}
function enginePort(){
  const port=Number(process.env.HUMANOIT_COMPUTE_PORT||5881)
  if(!Number.isInteger(port)||port<1024||port>65535)throw Error('HUMANOIT_COMPUTE_PORT must be a port from 1024 to 65535.')
  return port
}

// Servers strip the route before they call this.
export function computeEngine(port=enginePort(),wait={status:5000,grid:15000,arms:15000,tissue:5000}){
  return async function compute(req,res){
    const fail=(code,error)=>{
      if(res.headersSent)return res.destroy()
      res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify({error}))
    }
    const {host,origin}=req.headers,site=req.headers['sec-fetch-site']
    if(!loopback.includes(req.socket.remoteAddress)||!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)||
      origin&&origin!=='http://'+host||site&&site!=='same-origin')return fail(403,'Use the local editor or Companion.')
    const path=req.url.slice(1)
    const status=req.method==='GET'&&path==='status'
    const kernel=path==='grid'||path==='arms'||path==='tissue'
    if(!status&&!(kernel&&req.method==='POST'))return fail(404,'Not found.')
    if(kernel&&!/^application\/octet-stream\b/.test(req.headers['content-type']||''))return fail(415,'Send the raw float buffers.')
    if(kernel&&+(req.headers['content-length']||0)>limits[path])return fail(413,'That body is larger than this kernel can hold.')
    const upstream=request({host:'127.0.0.1',port,path:'/'+path,method:req.method,
      headers:{Host:'127.0.0.1:'+port,...kernel?{'Content-Type':'application/octet-stream',
        ...(req.headers['content-length']?{'Content-Length':req.headers['content-length']}:{})}:{}}},reply=>{
      // Relay an answer or an engine fault to the page. Anything else is a
      // fault in the engine, or another program on its port.
      const {statusCode}=reply,known=statusCode===200||(statusCode>=400&&statusCode<600)
      res.writeHead(known?statusCode:502,{'Content-Type':statusCode===200&&kernel?'application/octet-stream':'application/json',
        'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
        ...(reply.headers['content-length']?{'Content-Length':reply.headers['content-length']}:{})})
      reply.pipe(res)
      reply.on('error',()=>res.destroy())
    })
    const late=setTimeout(()=>upstream.destroy(Object.assign(Error(),{code:'ETIMEDOUT'})),wait[path]??5000)
    upstream.on('error',({code})=>code==='ECONNREFUSED'?fail(503,'The Blood compute engine is not running.'):
      code==='ETIMEDOUT'?fail(504,'The Blood compute engine took too long.'):fail(502,'The Blood compute engine stopped before it finished.'))
    res.on('close',()=>{clearTimeout(late);upstream.destroy()})
    if(status)upstream.end()
    else req.pipe(upstream) // The kernels read bytes, so stream them through.
  }
}

// Companion and the development profiles mount every service this way.
export const computeNative={name:'humanoit-compute-native',configureServer(server){
  server.middlewares.use(route,computeEngine())
}}
