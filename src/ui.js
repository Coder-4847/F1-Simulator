// Small markup helpers shared by every screen.
export {icon} from './icons.js';
export const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const opts=(items,selected)=>items.map(x=>{const v=typeof x==='object'?x.value:x,l=typeof x==='object'?x.label:x;return `<option value="${esc(v)}" ${String(v)===String(selected)?'selected':''} ${x.disabled?'disabled':''}>${esc(l)}</option>`;}).join('');
export const field=(label,id,value,type='text',extra='')=>`<div class="field"><label for="${id}">${label}</label><input id="${id}" type="${type}" value="${esc(value)}" ${extra}></div>`;
export const select=(label,id,items,value,extra='')=>`<div class="field"><label for="${id}">${label}</label><select id="${id}" ${extra}>${opts(items,value)}</select></div>`;
export const range=(label,key,value,min,max,unit='',group='car')=>`<div class="field"><label for="${group}-${key}">${label}<output>${value}${unit}</output></label><input id="${group}-${key}" type="range" min="${min}" max="${max}" value="${value}" data-group="${group}" data-key="${key}" data-unit="${unit}"></div>`;
export const checkbox=(label,id,on)=>`<label class="check"><input id="${id}" type="checkbox" ${on?'checked':''}> ${label}</label>`;
export const capital=s=>s[0].toUpperCase()+s.slice(1);
let timer;export function toast(text){const el=document.querySelector('#toast');el.textContent=text;el.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>el.classList.remove('show'),3200);}
