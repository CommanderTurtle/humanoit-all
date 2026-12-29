import pkg from '../../package.json' with {type:'json'}
import {attr,div,h,span,tool,toggle} from './ui.js'
import {brandIcon} from './nixie/brand.js'
import {usagePreference,setUsagePreference} from '../platform/web/usage.js'

export function showAbout(){
  const dialog=attr(h('dialog','window about-window'),{'aria-label':'About humanoit-intosica'})
  const close=()=>dialog.close()
  const logo=brandIcon(42)
  const credits=attr(h('a','','Licenses and credits'),{
    href:'./licenses/index.html',target:'_blank',rel:'noopener'
  })
  dialog.append(
    div('modal-top',h('h2','','About humanoit-intosica'),tool('X','Close dialog',close)),
    div('modal-main',
      div('about-brand',logo,div('',h('strong','','humanoit-intosica'),span('','Version '+pkg.version))),
      h('p','','Create and animate 3D characters in your browser. Fork of Humanoit with expanded parametric body, anatomy, and UV controls for game-mod character creation.'),
      div('about-technology',credits)))
  const usage=import.meta.env.MODE==='web'?usagePreference():null
  if(usage!==null){
    const control=toggle('Include this browser in usage counts',usage,enabled=>{
      if(!setUsagePreference(enabled))control.querySelector('input').checked=!enabled
    })
    dialog.querySelector('.modal-main').append(div('about-technology',control,
      h('small','','Humanoit stores a random ID in this browser to count visits, editor loads and active days. No project data or input contents are sent. Turning this off removes the ID and stops future counts.')))
  }
  dialog.onclose=()=>dialog.remove()
  dialog.onclick=e=>{
    if(e.target!==dialog)return
    const r=dialog.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()
  }
  document.body.append(dialog)
  dialog.showModal()
}
