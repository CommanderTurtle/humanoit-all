import pkg from '../../../package.json' with {type:'json'}
import {attr,h,span} from '../ui.js'

const version='v'+pkg.version.replace(/^(\d+\.\d+)\.0$/,'$1')
export const brandIcon=(size=22)=>{
  const el=attr(h('span','brand-icon','🦄'),{'aria-hidden':'true'})
  el.style.cssText=`font-size:${size}px;width:${size+2}px;height:${size+2}px`
  return el
}
export const versionLabel=()=>h('small','pg-brand-version',version)
export const editorName=()=>h('strong','pg-brand-name','humanoit-intosica',brandIcon(18),versionLabel())
