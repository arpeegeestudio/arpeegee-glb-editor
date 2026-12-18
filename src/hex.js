// Use the same input event as the native picker for rendering and history.
export function hexInput(swatch){
 const wrap=document.createElement('div')
 wrap.className='colourPair'
 const field=document.createElement('input')
 field.type='text'
 field.className='hex'
 field.autocomplete='off'
 field.spellcheck=false
 field.ariaLabel=swatch.ariaLabel+' hex'
 field.title='Hex colour · #RRGGBB or #RGB · Enter to apply · Esc to cancel'
 field.disabled=swatch.disabled
 swatch.before(wrap)
 wrap.append(swatch,field)
 function sync(){
  if(document.activeElement!==field)field.value=swatch.value.toUpperCase()
 }
 swatch.syncHex=sync
 swatch.addEventListener('input',sync)
 sync()
 let start
 function parse(){
  const raw=field.value.trim().replace(/^#/,'')
  if(!/^(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(raw))return null
  return '#'+(raw.length===3?raw.replace(/./g,'$&$&'):raw).toLowerCase()
 }
 function apply(hex){
  if(hex===swatch.value)return
  swatch.value=hex
  swatch.dispatchEvent(new Event('input',{bubbles:true}))
 }
 field.onfocus=()=>{start=swatch.value;field.select()}
 field.oninput=()=>{
  const hex=parse()
  field.setAttribute('aria-invalid',String(!hex))
  if(hex&&field.value.trim().replace(/^#/,'').length===6)apply(hex)
 }
 field.onkeydown=e=>{
  if(e.key==='Escape'){field.value=start;field.blur()}
  else if(e.key==='Enter'){
   e.preventDefault()
   if(parse())field.blur()
   else field.select()
  }
 }
 field.onblur=()=>{
  const hex=parse()||start
  apply(hex)
  field.removeAttribute('aria-invalid')
  sync()
  if(hex!==start)swatch.dispatchEvent(new Event('change',{bubbles:true}))
 }
}
