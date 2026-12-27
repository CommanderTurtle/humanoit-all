import {gluteControls,gluteSettings} from '../epic/glutes.js'
import {breastControls,breastSettings,physicsControls,physicsSettings} from '../epic/breasts.js'
import {button,choose,div,fmt,slider,span,toggle} from './ui.js'

export function torsoPanel(ctx,measurements,pin,factor,lower){
  const key=lower?'glutes':'breasts',label=lower?'Glute':'Breast'
  const tab=lower?'gluteTab':'breastTab',selection=lower?'gluteSide':'breastSide'
  const validate=lower?gluteSettings:breastSettings
  const sliders=lower?gluteControls:breastControls
  const keywords=lower?'glutes glute hips buttocks':'breasts breast bust chest'
  const side=ctx[selection]??'both'
  const sides=side==='both'?['left','right']:[side]
  const get=(which,id)=>ctx.s.detail[key]?.[which]?.[id]??0
  const switcher=choose(lower?'Lower torso controls':'Upper torso controls',[['measure','Measurements'],['shape',lower?'Glutes':'Breasts']],
    ctx[tab]??'measure',key=>{if(key==='measure'&&!ctx.motion.dynamic)ctx.motion.stop();ctx[tab]=key;ctx.panel(true)},'torso-tabs')
  const select=choose(label+' side',[['both','Both'],['left','Left'],['right','Right']],side,key=>{
    ctx[selection]=key;ctx.panel(true)
  })
  const reset=button('Reset',()=>ctx.edit(s=>{
    const base=ctx.origin.state.detail[key]
    if(side==='both'){
      if(base)s.detail[key]=structuredClone(base)
      else delete s.detail[key]
    }else{
      const shape=s.detail[key]??={}
      if(base?.[side])shape[side]={...base[side]}
      else delete shape[side]
      if(!validate(shape))delete s.detail[key]
    }
  }),'RotateCcw','link','Reset '+label.toLowerCase()+' shape for the selected side')
  const readings=span('breast-readings')
  function updateReadings(){
    const value=i=>fmt((ctx.stage.model?.values??ctx.model.values)[i]*factor[ctx.units],2)+' '+ctx.units
    readings.textContent=lower?'Hips '+value(7)+'  ·  Waist '+value(4):'Chest '+value(1)+'  ·  Bust span '+value(2)
  }
  ctx.watch(()=>{
    const scope=shape=>side==='both'?shape:shape?.[side]
    reset.disabled=JSON.stringify(scope(ctx.s.detail[key]))===JSON.stringify(scope(ctx.origin.state.detail[key]))
    reset.title='Reset '+label.toLowerCase()+' shape to '+ctx.resetLabel
    updateReadings()
    if(pin)pin.hidden=ctx[tab]==='shape'
  })
  // Splitting moves one slider's value into two finer controls without snapping
  // the current shape or marking a split alone as an unsaved edit.
  const stored=(s,which,id)=>{
    const v=s.detail[key]?.[which]??{},now=ctx.s.detail[key]?.[which]??{}
    const halves=o=>((o.upperWidthIn??0)+(o.upperWidthOut??0))/2
    if(id==='upperWidth')return (v.upperWidth??0)+halves(v)-halves(now)
    if(id==='upperWidthIn'||id==='upperWidthOut')return (v[id]??0)+(v.upperWidth??0)-(now.upperWidth??0)
    return v[id]??0
  }
  function addSplit(row,{flag,title,aria,split,join,replaces}){
    const btn=document.createElement('button')
    btn.type='button'
    btn.className='param-split'
    btn.title=title
    btn.setAttribute('aria-label',aria)
    btn.setAttribute('aria-pressed','false')
    btn.innerHTML='<span class="split-glyph" aria-hidden="true">⇄</span><span>Split</span>'
    btn.onclick=()=>ctx.edit(s=>{
      const shape=s.detail.breasts??={}
      const next=shape[flag]!==true
      if(shape.left||shape.right)shape.physics??=physicsSettings()
      if(next)shape[flag]=true
      else delete shape[flag]
      for(const k of ['left','right'])if(shape[k])(next?split:join)(shape[k])
      const result=validate(shape)
      if(result)s.detail.breasts=result
      else delete s.detail.breasts
    },'commit',{torso:key,updateReadings})
    const name=row.querySelector('.param-label'),head=name.parentElement,cell=div('param-split-cell')
    name.replaceWith(cell);cell.append(name,btn)
    const whole=replaces?[...head.children,...row.querySelectorAll('.range-ends')].filter(el=>el!==cell):[]
    ctx.watch(()=>{
      const b=ctx.s.detail.breasts,id=row.dataset.control,on=b?.[flag]===true
      btn.setAttribute('aria-pressed',String(on))
      row.classList.toggle('is-split',on)
      for(const el of whole)el.hidden=on&&!b?.left?.[id]&&!b?.right?.[id]
    })
  }
  const controls=sliders.map(c=>{
    const read=()=>sides.reduce((sum,k)=>sum+get(k,c.id),0)/sides.length
    const set=(v,phase)=>ctx.edit(s=>{
      const shape=s.detail[key]??={}
      shape.physics??=physicsSettings()
      for(const k of sides)(shape[k]??={})[c.id]=v
      const result=validate(shape)
      if(result)s.detail[key]=result
      else delete s.detail[key]
    },phase,{torso:key,updateReadings})
    const tape=lower?(c.id==='high'?8:7):c.id==='spacing'?2:c.id==='lift'?23:1
    const row=slider(ctx,c,read,set,{
      inspect:{side},aria:label+' '+c.label.toLowerCase(),tip:c.tip,ends:ctx.showEnds,
      actual:()=>side==='both'&&get('left',c.id)!==get('right',c.id)?'Mixed':'',
      hover:on=>ctx.hoverTape(on?tape:null),saved:s=>sides.map(k=>stored(s,k,c.id)),
      restore:base=>ctx.edit(s=>{
        const shape=s.detail[key]??={}
        for(const k of sides)(shape[k]??={})[c.id]=stored(base,k,c.id)
        const result=validate(shape)
        if(result)s.detail[key]=result
        else delete s.detail[key]
      })
    })
    row.dataset.search=keywords.split(' ').map(name=>name+' '+c.label).join(' ')
    if(!lower&&c.id==='tilt')addSplit(row,{
      flag:'splitTilt',title:'Control Breast tilt and Lower splay separately',aria:'Split breast tilt and lower splay',
      split(v){if(v.tilt&&!v.splay)v.splay=Math.round(v.tilt*.75)},
      join(v){delete v.splay}
    })
    if(!lower&&c.id==='upperWidth')addSplit(row,{
      flag:'splitUpperWidth',title:'Control upper inner and outer slope width separately',aria:'Split upper slope width into inner and outer',
      split(v){
        const whole=v.upperWidth??0
        for(const id of ['upperWidthIn','upperWidthOut'])v[id]=(v[id]??0)+whole
        delete v.upperWidth
      },
      join(v){
        v.upperWidth=Math.round((v.upperWidth??0)+((v.upperWidthIn??0)+(v.upperWidthOut??0))/2)
        delete v.upperWidthIn;delete v.upperWidthOut
      },
      replaces:true
    })
    const parent=lower?null:{splay:'splitTilt',upperWidthIn:'splitUpperWidth',upperWidthOut:'splitUpperWidth'}[c.id]
    if(parent){
      row.classList.add('param-sub')
      ctx.watch(()=>{
        const b=ctx.s.detail.breasts
        row.hidden=!(b?.[parent]===true||b?.left?.[c.id]||b?.right?.[c.id])
      })
    }
    return row
  })
  const physics=()=>ctx.s.detail[key]?.physics
  const enabled=()=>!!physics()&&physics().enabled!==false
  const enable=toggle(lower?'Glute physics':'Soft-body physics',enabled(),on=>ctx.edit(s=>{
    const shape=s.detail[key]??={}
    shape.physics=physicsSettings(shape.physics)
    if(!on)shape.physics.enabled=false
  }))
  enable.title='New shape edits enable physics automatically. Turn it off to compare with the sculpt alone.'
  const preview=button(lower?'Preview hip motion':'Preview motion',async()=>{
    if(ctx.motion.active||ctx.motion.loading)ctx.motion.stop()
    else await ctx.motion.previewBody()
    ctx.refresh()
  },'Play','link')
  const previewText=preview.querySelector('span')
  const fields=physicsControls.map(c=>{
    const set=(v,phase)=>ctx.edit(s=>{
      const shape=s.detail[key]??={}
      shape.physics=physicsSettings(shape.physics)
      shape.physics[c.id]=v
    },phase,{torso:key,updateReadings})
    const row=slider(ctx,{...c,min:0,max:100,step:1,unit:'%'},()=>physics()?.[c.id]??c.default,set,{
      inspect:{side},aria:label+' '+c.label.toLowerCase(),tip:c.tip,saved:s=>s.detail[key]?.physics?.[c.id]??c.default
    })
    row.dataset.search=label+' physics '+label+' '+c.label
    return row
  })
  const group=div('breast-physics',fields)
  ctx.watch(()=>{
    enable.querySelector('input').checked=enabled()
    group.hidden=!enabled()
    previewText.textContent=ctx.motion.active?(lower?'Stop hip motion':'Stop motion'):(lower?'Preview hip motion':'Preview motion')
  })
  const fabric=[]
  if(lower){
    const tailored=toggle('Tailored base layer',ctx.s.look.tailored,on=>ctx.edit(s=>{
      s.look.tailored=on
      if(on)s.look.clothing=false
    }))
    const tension=slider(ctx,{label:'Seam tension',min:0,max:100,step:1,unit:'%'},
      ()=>ctx.s.look.seamTension??70,(v,phase)=>ctx.edit(s=>s.look.seamTension=v,phase),
      {saved:s=>s.look.seamTension??70})
    tension.dataset.search='glutes seam tension shorts fabric'
    ctx.watch(()=>{
      const on=ctx.s.look.clothing===false&&!!ctx.s.look.tailored
      tailored.querySelector('input').checked=on
      tension.style.display=on?'':'none'
    })
    fabric.push(tailored,tension)
  }
  const body=div('torso-controls',switcher,
    div('torso-measures',measurements),
    div('breast-controls',div('breast-tools',select,reset),...controls,readings,div('breast-tools',enable,preview),group,...fabric))
  body.dataset.region=key
  body.dataset.page=ctx[tab]??'measure'
  return body
}
