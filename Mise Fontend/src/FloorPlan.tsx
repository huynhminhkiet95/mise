import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent, PointerEvent } from 'react'
import { Armchair, ArrowDownToLine, ArrowUpRight, Bell, Check, ChefHat, ClipboardList, Copy, DoorOpen, ExternalLink, Eye, Grid2X2, Layers3, Maximize, Minus, Pencil, Plus, Printer, QrCode, Redo2, RotateCcw, RotateCw, Save, Sofa, Square, Trash2, Undo2, Users, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Button, Empty, Field, Mark, Modal, Section, input, raised } from './ui'
import { GRID, HEIGHT, WIDTH, furniture, inBounds, mintToken, overlaps, qrUrl, shapeSize, shapes, tableStatuses, tableTone } from './floor-model'
import type { Area, Box, FloorObject, Furniture, Layout, Shape, Table, TableStatus } from './floor-model'
import { duration, isPending } from './ServiceRequests'
import type { ServiceRequest } from './ServiceRequests'
import { Localized, useLanguage } from './language'

type OrderSummary={id:number;table:number;time:number;status:string;total:number}
type Editor={kind:'table';value:Table|null}|{kind:'object';value:FloorObject|null}|{kind:'area';value:Area|null}|{kind:'delete';value:Table|FloorObject}|{kind:'session';value:Table}
type Filter='All'|TableStatus|'Sessions'|'Requests'
const objectIcon={Chair:Armchair,Sofa,'Bar counter':Square,Kitchen:ChefHat,Entrance:DoorOpen,Wall:Minus,Decoration:Layers3,'Service counter':ClipboardList}
const money=(n:number)=>`${new Intl.NumberFormat('vi-VN').format(n)} ₫`
const boardKey=(value:Table|FloorObject)=>String(value.id)
const isTable=(value:Table|FloorObject):value is Table=>typeof value.id==='number'
const propStyle=({x,y,w,h}:Box)=>({left:x,top:y,width:w,height:h})
const round=(shape:Shape)=>shape==='Round'||shape==='Oval'?'rounded-[50%]':shape==='Long'?'rounded-xl':'rounded-[18px]'
const shapeDefault:Record<Furniture,[number,number]>={Chair:[60,60],Sofa:[140,65],'Bar counter':[140,65],Kitchen:[160,90],Entrance:[120,48],Wall:[140,48],Decoration:[65,60],'Service counter':[150,64]}
const snapTo=(n:number,grid:boolean)=>grid?Math.round(n/GRID)*GRID:Math.round(n)
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n))
function valid(layout:Layout,areaId:string,box:Box,except?:string){
  return inBounds(box)&&![...layout.tables,...layout.objects].some(o=>o.areaId===areaId&&boardKey(o)!==except&&overlaps(o,box))
}
function place(layout:Layout,areaId:string,w:number,h:number){
  for(let y=20;y+h<=HEIGHT-12;y+=GRID)for(let x=20;x+w<=WIDTH-12;x+=GRID)if(valid(layout,areaId,{x,y,w,h}))return {x,y,w,h}
}
function StateBadge({status}:{status:TableStatus}){const {t}=useLanguage();return <span key={status} className={`inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold motion-safe:animate-soft-enter ${tableTone[status].badge}`}><span className="size-1.5 rounded-full bg-current"/>{t(status)}</span>}
function CountBadge({count}:{count:number}){return <span className="inline-flex min-w-6 items-center justify-center gap-1 rounded-full bg-[#f7ead5] px-1.5 py-0.5 text-xs font-bold text-[#80511c]"><Bell size={12}/>{count}</span>}
function Chairs({table}:{table:Table}) {
  const count=Math.min(10,table.seats), vertical=table.rotation%180!==0
  return Array.from({length:count},(_,i)=>{
    const group=Math.ceil(count/2), first=i<group, pos=18+64*((i%group+.5)/group)
    return <span aria-hidden="true" key={i} className="pointer-events-none absolute rounded-[5px] border border-line bg-panel shadow-small" style={vertical?{width:13,height:18,top:`${pos}%`,transform:'translateY(-50%)',[first?'left':'right']:-12}:{width:18,height:13,left:`${pos}%`,transform:'translateX(-50%)',[first?'top':'bottom']:-12}}/>
  })
}
function download(blob:Blob,name:string) {const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function QRPreview({tables,profile,close,notify}:{tables:Table[];profile:string;close:()=>void;notify:(text:string)=>void}) {
  const {t}=useLanguage()
  const cards=useRef<HTMLDivElement>(null)
  const fileBase=tables.length===1?`mise-${tables[0].name.replace(/[^a-zA-Z0-9_-]/g,'-')}`:'mise-table-qr-sheet'
  const svgNs='http://www.w3.org/2000/svg'
  function build(sheet:boolean){
    const qr=[...(cards.current?.querySelectorAll('svg[data-qr]')||[])];if(!qr.length)return
    const make=(tag:string,attrs:Record<string,string>,text?:string)=>{const node=document.createElementNS(svgNs,tag);Object.entries(attrs).forEach(([k,v])=>node.setAttribute(k,v));if(text)node.textContent=text;return node}
    const root=make('svg',{width:sheet?'720':'180',height:sheet?String(Math.ceil(qr.length/3)*258):'180'})
    if(!sheet){root.append(qr[0].cloneNode(true));return root}
    qr.forEach((source,i)=>{const x=(i%3)*240,y=Math.floor(i/3)*258,code=source.cloneNode(true) as SVGElement
      root.append(make('rect',{x:String(x+6),y:String(y+6),width:'228',height:'246',rx:'12',fill:'white',stroke:'#d4dce8'}))
      const label=(offset:number,text:string,size:string)=>make('text',{x:String(x+120),y:String(y+offset),'text-anchor':'middle','font-family':'sans-serif','font-size':size,fill:'#273247'},text)
      code.setAttribute('x',String(x+30));code.setAttribute('y',String(y+50));root.append(label(27,profile,'14'),label(46,`${t('Table')} ${tables[i].name}`,'16'),code,label(239,t('Scan to View Menu & Order'),'12'))
    })
    return root
  }
  function saveSvg(){const svg=build(tables.length>1);if(svg)download(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml;charset=utf-8'}),`${fileBase}.svg`)}
  function savePng(){const svg=build(tables.length>1);if(!svg)return;const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml;charset=utf-8'}));const image=new Image()
    image.onload=()=>{const canvas=document.createElement('canvas');canvas.width=image.naturalWidth*2;canvas.height=image.naturalHeight*2;const ctx=canvas.getContext('2d');if(ctx){ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);canvas.toBlob(blob=>{if(blob)download(blob,`${fileBase}.png`);else notify('PNG export was unavailable')})}URL.revokeObjectURL(url)};image.onerror=()=>{URL.revokeObjectURL(url);notify('PNG export was unavailable')};image.src=url
  }
  function print(){const page=window.open('','_blank','width=800,height=650');if(!page||!cards.current){notify('Allow pop-ups to print QR cards');return}
    page.document.title='Mise · QR print sheet';const style=page.document.createElement('style');style.textContent='body{font:14px system-ui;color:#273247;margin:22px}.sheet{display:flex;flex-wrap:wrap;gap:12px}.card{width:205px;padding:14px;border:1px solid #ccd5e2;border-radius:14px;text-align:center;break-inside:avoid}.card>svg{display:block;margin:auto}.card strong,.card p{display:block;margin:5px 0}.card span svg{width:22px;height:22px;color:#4e60bb}@page{margin:12mm}';page.document.head.append(style)
    const sheet=page.document.createElement('div');sheet.className='sheet';[...cards.current.children].forEach(source=>{const card=page.document.importNode(source,true);card.className='card';sheet.append(card)});page.document.body.append(sheet);page.focus();page.print()
  }
  return <Localized><Modal title={tables.length===1?`${t('QR preview')} · ${tables[0].name}`:`${t('QR print preview')} · ${tables.length}`} close={close} wide><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" ref={cards}>{tables.map(t=><div key={t.id} className="grid justify-items-center gap-1 rounded-2xl border border-[#d4dce8] bg-white p-4 text-center text-[#273247]"><Mark/><p className="mt-1 font-semibold">{profile}</p><strong className="text-xl">Table {t.name}</strong><QRCodeSVG data-qr="" value={qrUrl(t)} size={180} marginSize={4} title={`Menu QR for ${t.name}`}/><p>Scan to View Menu &amp; Order</p></div>)}</div>
  <div className="mt-5 flex flex-wrap gap-2"><Button onClick={savePng}><ArrowDownToLine size={16}/> Download PNG</Button><Button onClick={saveSvg}><ArrowDownToLine size={16}/> Download SVG</Button><Button kind="primary" onClick={print}><Printer size={16}/> {tables.length===1?'Print QR':'Print sheet'}</Button></div></Modal></Localized>
}

export default function FloorPlan({layout,save,orders,requests,branches,profile,go,openOrder,notify}:{layout:Layout;save:(l:Layout|((l:Layout)=>Layout))=>void;orders:OrderSummary[];requests:ServiceRequest[];branches:string[];profile:string;go:(p:string)=>void;openOrder:(id:number)=>void;notify:(s:string)=>void}){
  const [branch,setBranch]=useState(branches[0]||'District 1')
  const [areaId,setAreaId]=useState('indoor')
  const [selected,setSelected]=useState<string|null>('5')
  const [filter,setFilter]=useState<Filter>('All')
  const [grid,setGrid]=useState(true)
  const [batch,setBatch]=useState<number[]|null>(null)
  const [draft,setDraft]=useState<Layout|null>(null)
  const baseline=useRef<Layout|null>(null)
  const [past,setPast]=useState<Layout[]>([]),[future,setFuture]=useState<Layout[]>([])
  const [preview,setPreview]=useState<number[]|null>(null)
  const [layoutPreview,setLayoutPreview]=useState(false)
  const [editor,setEditor]=useState<Editor|null>(null)
  const [confirmation,setConfirmation]=useState<{title:string;detail:string;apply:()=>void}|null>(null)
  const [zoom,setZoom]=useState(1)
  const [fit,setFit]=useState(1)
  const [error,setError]=useState('')
  const viewport=useRef<HTMLDivElement>(null)
  const [dragView,setDragView]=useState<{id:string;box:Box;ok:boolean}|null>(null)
  const drag=useRef<{id:string;areaId:string;clientX:number;clientY:number;original:Box;box:Box;ok:boolean;resize:boolean;changed:boolean}|null>(null)
  const [now,setNow]=useState(Date.now)
  const model=draft||layout
  const areas=model.areas.filter(a=>a.branch===branch)
  const area=areas.find(a=>a.id===areaId)||areas[0]
  const onFloor=model.tables.filter(t=>t.areaId===area?.id)
  const objects=model.objects.filter(o=>o.areaId===area?.id)
  const pending=requests.filter(isPending)
  const pendingFor=(id:number)=>pending.filter(r=>r.tableId===id).length
  const matches=(t:Table)=>filter==='All'||(filter==='Sessions'?!!t.session:filter==='Requests'?pendingFor(t.id)>0:t.status===filter)
  const current=[...onFloor,...objects].find(v=>boardKey(v)===selected)
  const currentTable=current&&isTable(current)?current:undefined
  const sessionOrders=currentTable?.session?orders.filter(o=>o.table===currentTable.id&&o.time>=currentTable.session!.at&&o.status!=='Cancelled'):[]
  const scale=fit*zoom
  const editing=!!draft&&!layoutPreview
  useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),15000);return()=>clearInterval(t)},[])
  useEffect(()=>{const node=viewport.current;if(!node)return;const observer=new ResizeObserver(()=>setFit(Math.min(1.35,Math.max(.68,(node.clientWidth-20)/WIDTH))));observer.observe(node);return()=>observer.disconnect()},[])
  function chooseArea(id:string){setAreaId(id);setSelected(null);setBatch(null);setFilter('All');setZoom(1);if(viewport.current)viewport.current.scrollTo(0,0)}
  function startEdit(){baseline.current=layout;setDraft(layout);setLayoutPreview(false);setPast([]);setFuture([]);setBatch(null);setFilter('All')}
  function change(next:Layout){if(!draft){save(next);return}setPast([...past,draft].slice(-40));setFuture([]);setDraft(next)}
  function undo(){if(!draft||!past.length)return;setFuture([draft,...future]);setDraft(past[past.length-1]);setPast(past.slice(0,-1))}
  function redo(){if(!draft||!future.length)return;setPast([...past,draft]);setDraft(future[0]);setFuture(future.slice(1))}
  function saveLayout(){
    if(!draft)return
    const original=baseline.current
    save(latest=>{
      const known=new Set(original?.tables.map(t=>t.id))
      const latestById=new Map(latest.tables.map(t=>[t.id,t]))
      return {...draft,tables:draft.tables.map(t=>{const live=latestById.get(t.id);return live&&known.has(t.id)?{...t,status:live.status,session:live.session,token:live.token}:t})}
    });setDraft(null);setLayoutPreview(false);setPast([]);setFuture([]);notify('Floor plan saved in this browser')
  }
  function withBox(id:string,box:Box){change({...model,tables:model.tables.map(t=>String(t.id)===id?{...t,...box}:t),objects:model.objects.map(o=>o.id===id?{...o,...box}:o)})}
  function pointerStart(e:PointerEvent<HTMLElement>,item:Table|FloorObject,resize=false){
    if(e.button!==0)return
    setSelected(boardKey(item));if(!editing||batch)return
    e.preventDefault();e.currentTarget.focus();e.currentTarget.setPointerCapture(e.pointerId)
    drag.current={id:boardKey(item),areaId:item.areaId,clientX:e.clientX,clientY:e.clientY,original:item,box:item,ok:true,resize,changed:false}
  }
  function pointerMove(e:PointerEvent<HTMLElement>){const d=drag.current;if(!d)return
    const dx=(e.clientX-d.clientX)/scale,dy=(e.clientY-d.clientY)/scale
    if(!d.changed&&Math.abs(dx)+Math.abs(dy)<3)return
    d.changed=true
    const a=d.original
    const box=d.resize?{x:a.x,y:a.y,w:clamp(snapTo(a.w+dx,grid),64,WIDTH-a.x-12),h:clamp(snapTo(a.h+dy,grid),48,HEIGHT-a.y-12)}:{w:a.w,h:a.h,x:clamp(snapTo(a.x+dx,grid),12,WIDTH-a.w-12),y:clamp(snapTo(a.y+dy,grid),12,HEIGHT-a.h-12)}
    d.box=box;d.ok=valid(model,d.areaId,box,d.id);setDragView({id:d.id,box,ok:d.ok})
  }
  function pointerEnd(){const d=drag.current;if(d?.changed){if(d.ok)withBox(d.id,d.box);else notify('That position overlaps another item.')}drag.current=null;setDragView(null)}
  function keyboardMove(e:KeyboardEvent<HTMLElement>,item:Table|FloorObject,resize=false){if(!editing||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault()
    const step=grid?GRID:5,dx=e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0,dy=e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0
    const box=resize?{...item,w:Math.max(64,item.w+dx),h:Math.max(48,item.h+dy)}:{...item,x:item.x+dx,y:item.y+dy}
    if(valid(model,item.areaId,box,boardKey(item)))withBox(boardKey(item),box);else notify('No space in that direction.')
  }
  function select(item:Table|FloorObject){setSelected(boardKey(item));if(batch&&isTable(item))setBatch(batch.includes(item.id)?batch.filter(id=>id!==item.id):[...batch,item.id])}
  function openEditor(next:Editor){setError('');setEditor(next)}
  function rotate(t:Table){const box={...t,w:t.h,h:t.w,rotation:(t.rotation+90)%360};if(valid(model,t.areaId,box,String(t.id)))change({...model,tables:model.tables.map(x=>x.id===t.id?box:x)});else notify('Move the table to make room before rotating.')}
  function nextId(){return Math.max(Date.now(),...model.tables.map(t=>t.id+1))}
  function duplicate(item:Table|FloorObject){const box=place(model,item.areaId,item.w,item.h);if(!box){notify('No free space to duplicate this item.');return}
    if(isTable(item)){const id=nextId();let suffix=2;while(model.tables.some(t=>t.name===`${item.name}-${suffix}`&&t.areaId===item.areaId))suffix++;change({...model,tables:[...model.tables,{...item,...box,id,name:`${item.name}-${suffix}`,status:'Available',session:undefined,token:mintToken()}]});setSelected(String(id))}
    else {const id=crypto.randomUUID();change({...model,objects:[...model.objects,{...item,...box,id}]});setSelected(id)}
  }
  function liveTable(id:number,update:(t:Table)=>Table){save(l=>({...l,tables:l.tables.map(t=>t.id===id?update(t):t)}))}
  function discard(){setDraft(null);setLayoutPreview(false);setPast([]);setFuture([]);setDragView(null)}
  function regenerate(ids:number[]){setConfirmation({title:'Regenerate QR links?',detail:`The previous ${ids.length===1?'link for this table':'links for these tables'} will stop working in this browser.`,apply:()=>{save(l=>({...l,tables:l.tables.map(t=>ids.includes(t.id)?{...t,token:mintToken()}:t)}));notify(ids.length===1?'New QR token generated':'New QR tokens generated')}})}
  function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(!editor)return
    const f=new FormData(e.currentTarget), str=(k:string)=>String(f.get(k)||'').trim()
    if(editor.kind==='session'){const t=editor.value;liveTable(t.id,row=>({...row,status:'Occupied',session:{at:Date.now(),guests:Number(f.get('guests'))}}));setEditor(null);notify(`Session started at ${t.name}`);return}
    if(editor.kind==='area'){const name=str('name');if(!name||model.areas.some(a=>a.branch===branch&&a.name.toLowerCase()===name.toLowerCase()&&a.id!==editor.value?.id)){setError('Enter a unique area name for this branch.');return}
      const id=editor.value?.id||crypto.randomUUID(),next={id,name,branch}
      change({...model,areas:editor.value?model.areas.map(a=>a.id===id?next:a):[...model.areas,next]});chooseArea(id);setEditor(null);return
    }
    if(editor.kind==='delete')return
    const name=str('name'),target=str('area'),existing=editor.value
    const kind=editor.kind==='object'?str('kind') as Furniture:undefined,shape=editor.kind==='table'?str('shape') as Shape:undefined
    if(!name||!target){setError('Enter a name and select an area.');return}
    if(editor.kind==='table'&&model.tables.some(t=>t.areaId===target&&t.name.toLowerCase()===name.toLowerCase()&&String(t.id)!==String(existing?.id))){setError('This table name is already in use in that area.');return}
    const w=Number(f.get('width')),h=Number(f.get('height'))
    const preferred=existing?{x:existing.x,y:existing.y,w,h}:undefined
    const box=preferred&&valid(model,target,preferred,String(existing?.id))?preferred:!existing||existing.areaId!==target?place(model,target,w,h):undefined
    if(!box){setError('Not enough space for this size. Try smaller dimensions or move the item first.');return}
    if(editor.kind==='table'&&shape){const old=editor.value,id=old?.id||nextId(),row:Table={...box,id,name,areaId:target,shape,seats:Number(f.get('seats')),rotation:old?.rotation||0,status:old?.status??'Available',session:old?.session,token:old?.token||mintToken()};change({...model,tables:old?model.tables.map(t=>t.id===id?row:t):[...model.tables,row]});setSelected(String(id))}
    if(editor.kind==='object'&&kind){const old=editor.value,id=old?.id||crypto.randomUUID(),row={...box,id,name,areaId:target,kind};change({...model,objects:old?model.objects.map(o=>o.id===id?row:o):[...model.objects,row]});setSelected(id)}
    setAreaId(target);setEditor(null)
  }
  const kpis:[string,number,Filter][]=[['Total tables',onFloor.length,'All'],['Available',onFloor.filter(t=>t.status==='Available').length,'Available'],['Occupied',onFloor.filter(t=>t.status==='Occupied').length,'Occupied'],['Reserved',onFloor.filter(t=>t.status==='Reserved').length,'Reserved'],['Active sessions',onFloor.filter(t=>t.session).length,'Sessions'],['Pending requests',onFloor.reduce((n,t)=>n+pendingFor(t.id),0),'Requests']]
  const qrTables=preview?layout.tables.filter(t=>preview.includes(t.id)):[]
  const batchTables=batch?layout.tables.filter(t=>batch.includes(t.id)):[]
  return <Localized>
  <div className="mb-2 flex items-center gap-2 text-xs font-bold tracking-[0.14em] text-brand"><Layers3 size={15}/> RESTAURANT OPERATIONS</div>
  <Section title="Table & Floor Plan Management" description="Arrange your floor, manage table sessions and share QR menus."><Field label="Branch"><select className={`${input} min-w-40`} value={branch} onChange={e=>{setBranch(e.target.value);chooseArea('')}}>{branches.map(b=><option key={b}>{b}</option>)}</select></Field></Section>
  <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">{kpis.map(([name,count,key])=><button key={key} aria-pressed={filter===key} onClick={()=>setFilter(filter===key?'All':key)} className={`min-w-0 rounded-2xl bg-panel p-3.5 text-left shadow-small hover:bg-tint ${filter===key&&key!=='All'?'ring-2 ring-brand':''}`}><span className="flex items-center gap-2 text-muted">{key==='Requests'?<Bell size={15} className="shrink-0 text-brand"/>:key==='Sessions'?<Users size={15} className="shrink-0 text-brand"/>:<span className={`size-2.5 shrink-0 rounded-full ${key==='All'?'bg-brand':tableTone[key].dot}`}/>} {name}</span><strong className="mt-1 block text-2xl tracking-tight">{count}</strong></button>)}</div>
  <section className={`${raised} mb-4 p-3 sm:p-4`}>
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3"><div className="flex flex-wrap items-center gap-2" aria-label="Floor areas">{areas.map(a=><Button key={a.id} pressed={a.id===area?.id} onClick={()=>chooseArea(a.id)}>{a.name}</Button>)}<Button kind="ghost" onClick={()=>openEditor({kind:'area',value:null})}><Plus size={17}/> Add area</Button>{area&&<Button kind="ghost" title={`Edit ${area.name} area`} onClick={()=>openEditor({kind:'area',value:area})}><Pencil size={17}/></Button>}</div>
    {draft?<Button kind="primary" onClick={saveLayout}><Save size={17}/> Save layout</Button>:<Button kind="primary" onClick={startEdit}><Pencil size={16}/> Edit layout</Button>}</div>
    <div className="flex flex-wrap items-center justify-between gap-2 pt-3"><div className="flex flex-wrap items-center gap-1.5"><Button disabled={!area||layoutPreview} onClick={()=>openEditor({kind:'table',value:null})}><Plus size={16}/> Table</Button><Button disabled={!area||layoutPreview} onClick={()=>openEditor({kind:'object',value:null})}><Layers3 size={16}/> Object</Button><Button title="Undo layout change" kind="ghost" disabled={!past.length||layoutPreview} onClick={undo}><Undo2 size={19}/></Button><Button title="Redo layout change" kind="ghost" disabled={!future.length||layoutPreview} onClick={redo}><Redo2 size={19}/></Button>{draft&&<><Button pressed={layoutPreview} onClick={()=>setLayoutPreview(!layoutPreview)}><Eye size={16}/> Preview</Button><Button kind="ghost" onClick={()=>past.length?setConfirmation({title:'Discard layout changes?',detail:'The last saved layout will be restored.',apply:discard}):discard()}>Cancel edit</Button></>}</div>
    <div className="flex flex-wrap items-center gap-1.5"><Button title="Toggle floor grid" pressed={grid} onClick={()=>setGrid(!grid)}><Grid2X2 size={17}/></Button><Button title="Zoom out" kind="ghost" disabled={zoom<=.65} onClick={()=>setZoom(Math.max(.65,zoom-.15))}><Minus size={17}/></Button><span className="min-w-[42px] text-center tabular-nums text-muted">{Math.round(zoom*100)}%</span><Button title="Zoom in" kind="ghost" disabled={zoom>=1.9} onClick={()=>setZoom(Math.min(1.9,zoom+.15))}><Plus size={17}/></Button><Button title="Fit to screen" kind="ghost" onClick={()=>{const v=viewport.current;if(v){setZoom(Math.min(1,(v.clientWidth-20)/WIDTH/fit,(v.clientHeight-20)/HEIGHT/fit));v.scrollTo(0,0)}}}><Maximize size={17}/></Button><Button title="Reset view" kind="ghost" onClick={()=>{setZoom(1);setGrid(true);setFilter('All');viewport.current?.scrollTo(0,0)}}><RotateCcw size={17}/></Button><Button disabled={!!draft} pressed={batch!==null} onClick={()=>setBatch(batch?null:[])}><QrCode size={17}/> Bulk QR</Button></div></div>
    {batch&&<div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-tint p-2.5"><strong className="mr-auto px-1">{batch.length} selected</strong><Button onClick={()=>setBatch(onFloor.map(t=>t.id))}>Select area</Button><Button disabled={!batch.length} onClick={()=>regenerate(batch)}>Generate QR</Button><Button kind="primary" disabled={!batchTables.length} onClick={()=>setPreview(batch)}>Preview, download &amp; print</Button></div>}
  </section>
  <div className="grid min-w-0 items-start gap-4 min-[1170px]:grid-cols-[minmax(0,1fr)_300px] min-[1450px]:grid-cols-[minmax(0,1fr)_320px]">
    <section aria-label="Interactive floor plan" className={`${raised} min-w-0 overflow-hidden`}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5"><div><h2 className="text-lg font-bold">{area?.name??'No area yet'}</h2><p className="text-muted">{branch} · {onFloor.filter(matches).length} {filter==='All'?'tables':'matching tables'}</p></div><span className={`rounded-full px-3 py-1 text-xs font-bold ${draft?'bg-tint text-brand':'bg-base text-muted shadow-inset'}`}>{layoutPreview?'Layout preview':draft?'Edit mode':'View mode'}</span></div>
      <div ref={viewport} className="max-h-[65vh] min-h-50 overflow-auto border-y border-line bg-base p-2.5 shadow-inset">
        {area?<div className="relative mx-auto overflow-hidden rounded-xl" style={{width:WIDTH*scale,height:HEIGHT*scale}}><div onClick={e=>{if(e.target===e.currentTarget)setSelected(null)}} className="absolute top-0 left-0 rounded-xl border-2 border-line bg-panel" style={{width:WIDTH,height:HEIGHT,transform:`scale(${scale})`,transformOrigin:'top left',backgroundImage:grid?'radial-gradient(circle, var(--line) 1.25px, transparent 1.5px)':undefined,backgroundSize:'20px 20px'}}>
          <div className="pointer-events-none absolute inset-3 rounded-lg border border-dashed border-line"/>
          {[...objects,...onFloor].map(item=>{
            const id=boardKey(item), obj=!isTable(item),active=selected===id, ghost=dragView?.id===id?dragView:null, faded=!obj&&!matches(item), pendingCount=obj?0:pendingFor(item.id)
            const Icon=obj?objectIcon[item.kind]:Users
            return <div key={id} className={`absolute ${active?'z-10':''}`} style={propStyle(ghost?.ok?ghost.box:item)}>
              {!obj&&<Chairs table={item}/>}
              <button type="button" aria-label={obj?`${item.name}, ${item.kind}`:`Table ${item.name}, ${item.status}, ${item.seats} seats${pendingCount?`, ${pendingCount} pending requests`:''}`} aria-pressed={batch&&!obj?batch.includes(item.id):active} onClick={()=>select(item)} onPointerDown={e=>pointerStart(e,item)} onPointerMove={pointerMove} onPointerUp={pointerEnd} onLostPointerCapture={()=>{if(drag.current){drag.current=null;setDragView(null)}}} onKeyDown={e=>keyboardMove(e,item)} className={`relative z-1 flex size-full items-center justify-center border text-center font-bold ${draft?'touch-none cursor-grab active:cursor-grabbing':''} ${obj?'gap-1.5 rounded-xl border-dashed border-line bg-base px-1 text-muted shadow-inset':`${round(item.shape)} flex-col ${tableTone[item.status].surface} shadow-small`} ${active||(!obj&&batch?.includes(item.id))?'ring-[3px] ring-brand ring-offset-2 ring-offset-panel':''} ${faded?'opacity-40':''} ${ghost&&!ghost.ok?'outline-2 outline-dashed outline-[#a34655]':''}`}>
                {obj?<><Icon size={16} className="shrink-0"/><span className="truncate">{item.name}</span></>:<><span className="max-w-[90%] truncate text-[17px] leading-tight">{item.name}</span><span className="mt-1 flex items-center gap-1 text-xs font-semibold"><Icon size={13}/> {item.seats}</span></>}
              </button>
              {pendingCount>0&&<span className="pointer-events-none absolute -top-3 -right-3 z-2"><CountBadge count={pendingCount}/></span>}
              {editing&&active&&<button type="button" aria-label={`Resize ${item.name} with arrow keys`} onPointerDown={e=>pointerStart(e,item,true)} onPointerMove={pointerMove} onPointerUp={pointerEnd} onLostPointerCapture={()=>{drag.current=null;setDragView(null)}} onKeyDown={e=>keyboardMove(e,item,true)} className="absolute right-[-18px] bottom-[-18px] z-3 grid size-11 touch-none cursor-nwse-resize place-items-center rounded-xl"><span className="grid size-5 place-items-center rounded bg-brand text-base"><Maximize size={13}/></span></button>}
            </div>
          })}
          {!onFloor.length&&!objects.length&&<div className="pointer-events-none absolute inset-0 grid place-content-center text-center text-muted"><Grid2X2 className="mx-auto mb-2" size={25}/><strong>Empty area</strong><p>Add a table or object to start arranging this floor.</p></div>}
        </div></div>:<Empty text="Add an area to start your floor plan."/>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 sm:px-5"><div className="flex flex-wrap items-center gap-x-3 gap-y-1">{tableStatuses.map(s=><span key={s} className="inline-flex items-center gap-1.5 text-muted"><span className={`size-2.5 rounded-full ${tableTone[s].dot}`}/>{s}</span>)}</div><span className="text-muted">{editing?'Drag or use arrow keys · Resize from corner':batch?'Select tables for the QR sheet':'Select a table to view details'}</span></div>
    </section>
    <aside aria-label="Floor item details" className={`${raised} min-w-0 overflow-hidden`}>
    <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-3"><div><p className="text-xs font-bold tracking-[0.12em] text-brand">DETAILS</p><h2 className="mt-0.5 text-xl font-bold">{currentTable?`Table ${currentTable.name}`:current?.name||'Select an item'}</h2><p className="mt-1 text-muted">{area?.name||'Floor plan'}{currentTable?` · ${currentTable.seats} seats`:''}</p></div>{current&&<Button kind="ghost" title="Clear selected floor item" onClick={()=>setSelected(null)}><X size={18}/></Button>}</div>
    {currentTable?<div className="grid gap-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><StateBadge status={currentTable.status}/><Button kind="ghost" disabled={layoutPreview} onClick={()=>openEditor({kind:'table',value:currentTable})}><Pencil size={15}/> Edit table</Button></div>
      {pendingFor(currentTable.id)>0&&<button onClick={()=>go(`/service-requests/table-${currentTable.id}`)} className="flex min-h-11 items-center gap-2 rounded-xl bg-[#f7ead5] px-2.5 text-left font-semibold text-[#80511c]"><CountBadge count={pendingFor(currentTable.id)}/> <span className="flex-1">Pending service requests</span><ArrowUpRight size={16}/></button>}
      {draft?<div className="grid grid-cols-2 gap-2"><Button disabled={layoutPreview} onClick={()=>rotate(currentTable)}><RotateCw size={16}/> Rotate 90°</Button><Button disabled={layoutPreview} onClick={()=>duplicate(currentTable)}><Copy size={16}/> Duplicate</Button><Button kind="ghost" disabled={layoutPreview||!!currentTable.session||pendingFor(currentTable.id)>0} onClick={()=>openEditor({kind:'delete',value:currentTable})}><Trash2 size={16}/> Delete</Button><p className="self-center text-muted">{currentTable.w} × {currentTable.h} units</p></div>:<>
      <Field label="Change table status"><select className={input} value={currentTable.status} onChange={e=>{const status=e.target.value as TableStatus,apply=()=>{liveTable(currentTable.id,t=>({...t,status,session:status==='Occupied'?t.session:undefined}));notify(`Table ${currentTable.name} is ${status.toLowerCase()}`)};if(status!=='Occupied'&&currentTable.session)setConfirmation({title:'Close session and change status?',detail:`This ends the current session at ${currentTable.name} and marks the table ${status.toLowerCase()}.`,apply});else apply()}}>{tableStatuses.map(s=><option key={s}>{s}</option>)}</select></Field>
      <section className="rounded-xl bg-base p-3 shadow-inset"><h3 className="flex items-center gap-2 font-bold"><Users size={16} className="text-brand"/> Current session</h3>
        {currentTable.session?<><p className="mt-2 text-muted">{currentTable.session.guests} guests · {duration(now-currentTable.session.at)} seated</p><p className="mt-1 font-semibold">{money(sessionOrders.reduce((n,o)=>n+o.total,0))} · {sessionOrders.length} orders</p>{sessionOrders.length>0&&<div className="mt-2 flex flex-wrap gap-1" aria-label="Current orders">{sessionOrders.map(o=><Button key={o.id} kind="ghost" onClick={()=>openOrder(o.id)}>#{o.id}</Button>)}</div>}<div className="mt-2"><Button onClick={()=>setConfirmation({title:`Close session · ${currentTable.name}?`,detail:'The table will become available. Orders and service history are kept.',apply:()=>{liveTable(currentTable.id,t=>({...t,status:'Available',session:undefined}));notify('Table session closed')}})}>Close session</Button></div></>:<><p className="mt-1 mb-3 text-muted">No active session.</p><Button disabled={currentTable.status==='Disabled'} onClick={()=>openEditor({kind:'session',value:currentTable})}><Plus size={16}/> Start session</Button></>}
      </section>
      <section className="border-t border-line pt-3"><h3 className="mb-2 flex items-center gap-2 font-bold"><QrCode size={17} className="text-brand"/> Table QR</h3><div className="flex items-center gap-3"><div className="shrink-0 rounded-lg bg-white p-1"><QRCodeSVG value={qrUrl(currentTable)} size={64} marginSize={2} title={`QR code for ${currentTable.name}`}/></div><div className="min-w-0"><p className="break-all text-muted">{qrUrl(currentTable)}</p></div></div>
        <div className="mt-3 flex flex-wrap gap-2"><Button onClick={()=>setPreview([currentTable.id])}><QrCode size={16}/> Preview &amp; print</Button><Button title="Copy QR URL" onClick={()=>{navigator.clipboard?.writeText(qrUrl(currentTable)).then(()=>notify('QR URL copied'),()=>notify('Copy the URL shown in the QR panel.'));if(!navigator.clipboard)notify('Copy the URL shown in the QR panel.')}}><Copy size={16}/></Button><Button kind="ghost" onClick={()=>go(`/q/${currentTable.token}`)}><ExternalLink size={16}/> Open menu</Button><Button kind="ghost" onClick={()=>regenerate([currentTable.id])}><RotateCw size={16}/> Regenerate QR</Button></div>
      </section></>}
    </div>:current&&!isTable(current)?<div className="grid gap-3 p-4"><p className="text-muted">{current.kind} · {current.w} × {current.h} units</p><Button disabled={layoutPreview} onClick={()=>openEditor({kind:'object',value:current})}><Pencil size={16}/> Edit object</Button>{editing&&<><Button onClick={()=>duplicate(current)}><Copy size={16}/> Duplicate</Button><Button kind="ghost" onClick={()=>openEditor({kind:'delete',value:current})}><Trash2 size={16}/> Delete</Button></>}</div>:<Empty text="Select a table or object on the floor to open its details."/>}
    </aside>
  </div>
  {editor&&<Modal title={editor.kind==='delete'?`Delete ${editor.value.name}?`:editor.kind==='session'?`Start session · ${editor.value.name}`:`${editor.value?'Edit':'Add'} ${editor.kind}`} close={()=>setEditor(null)}>
    {editor.kind==='delete'?<><p className="mb-4 text-muted">This removes the item from the layout. You can undo until you save.</p><div className="flex gap-2"><Button onClick={()=>setEditor(null)}>Cancel</Button><Button kind="primary" onClick={()=>{const item=editor.value;if(isTable(item)&&(pendingFor(item.id)>0||item.session)){setEditor(null);notify('Close the session and resolve requests before deleting.');return}change({...model,tables:model.tables.filter(t=>t.id!==item.id),objects:model.objects.filter(o=>o.id!==item.id)});setSelected(null);setEditor(null)}}><Trash2 size={16}/> Delete item</Button></div></>:<form className="grid gap-4" onSubmit={submit}>
      {editor.kind==='session'?<Field label={`Guests · up to ${editor.value.seats}`}><input className={input} name="guests" type="number" required min="1" max={editor.value.seats} defaultValue={1}/></Field>:<><Field label={editor.kind==='table'?'Table number or name':editor.kind==='area'?'Area name':'Object name'}><input name="name" className={input} defaultValue={editor.value?.name||''} required maxLength={36} placeholder={editor.kind==='area'?'e.g. Garden':editor.kind==='table'?'e.g. A08':'e.g. Service counter'}/></Field>
      {editor.kind!=='area'&&<><Field label="Area"><select name="area" className={input} defaultValue={editor.value?.areaId||area?.id}>{areas.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></Field><Dimensions editor={editor}/></>}</>}
      {error&&<p role="alert" className="rounded-lg bg-[#f7e0e3] p-3 font-semibold text-[#963f50]">{error}</p>}
      <Button kind="primary" type="submit"><Check size={17}/>{editor.kind==='session'?'Start session':`Save ${editor.kind}`}</Button>
    </form>}
  </Modal>}
  {qrTables.length>0&&<QRPreview tables={qrTables} profile={profile} notify={notify} close={()=>setPreview(null)}/>}
  {confirmation&&<Modal title={confirmation.title} close={()=>setConfirmation(null)}><p className="mb-5 text-muted">{confirmation.detail}</p><div className="flex gap-2"><Button onClick={()=>setConfirmation(null)}>Cancel</Button><Button kind="primary" onClick={()=>{confirmation.apply();setConfirmation(null)}}>Confirm</Button></div></Modal>}
  </Localized>
}

function Dimensions({editor}:{editor:Extract<Editor,{kind:'table'|'object'}>}){
  const table=editor.kind==='table'?editor.value:null, object=editor.kind==='object'?editor.value:null
  const [width,setWidth]=useState<string>(String(editor.value?.w??80)),[height,setHeight]=useState<string>(String(editor.value?.h??80))
  function apply([w,h]:[number,number]){setWidth(String(w));setHeight(String(h))}
  return <Localized>
    {editor.kind==='table'?<div className="grid gap-3 sm:grid-cols-2"><Field label="Shape"><select name="shape" defaultValue={table?.shape??'Square'} onChange={e=>{const [w,h]=shapeSize[e.target.value as Shape];apply(table&&table.rotation%180?[h,w]:[w,h])}} className={input}>{shapes.map(s=><option key={s}>{s}</option>)}</select></Field><Field label="Capacity"><input className={input} name="seats" type="number" required min="1" max="50" defaultValue={table?.seats??4}/></Field></div>:<Field label="Object type"><select name="kind" defaultValue={object?.kind??'Chair'} onChange={e=>apply(shapeDefault[e.target.value as Furniture])} className={input}>{furniture.map(x=><option key={x}>{x}</option>)}</select></Field>}
    <div className="grid grid-cols-2 gap-3"><Field label="Width"><input type="number" name="width" className={input} value={width} onChange={e=>setWidth(e.target.value)} min={editor.kind==='table'?64:44} max="300" required/></Field><Field label="Height"><input type="number" name="height" className={input} value={height} onChange={e=>setHeight(e.target.value)} min={editor.kind==='table'?48:40} max="300" required/></Field></div>
  </Localized>
}
