import { useEffect, useState } from 'react'
import { ArrowRight, Bell, BellRing, Check, ChevronRight, CircleHelp, ClipboardList, Clock3, CreditCard, Droplets, HandHelping, MapPin, MessageSquare, UserRound, Utensils, Volume2, VolumeX, X } from 'lucide-react'
import { Button, Empty, Field, Modal, Section, input, raised } from './ui'
import type { Area, Table } from './floor-model'
import { Localized, useLanguage } from './language'

export const requestTypes = [
  {id:'staff', label:'Gọi nhân viên', description:'Mời nhân viên đến bàn của bạn.', icon:Bell},
  {id:'water', label:'Thêm nước', description:'Xin thêm nước hoặc đá.', icon:Droplets},
  {id:'utensils', label:'Thêm chén, đũa, muỗng', description:'Bổ sung dụng cụ ăn uống.', icon:Utensils},
  {id:'napkin', label:'Thêm khăn giấy', description:'Mang thêm khăn giấy đến bàn.', icon:ClipboardList},
  {id:'help', label:'Yêu cầu hỗ trợ', description:'Nhờ nhân viên giải đáp hoặc hỗ trợ.', icon:HandHelping},
  {id:'bill', label:'Yêu cầu thanh toán', description:'Mang hóa đơn đến để thanh toán.', icon:CreditCard},
  {id:'other', label:'Yêu cầu khác', description:'Cho nhà hàng biết bạn cần gì.', icon:MessageSquare},
] as const
export type RequestType = typeof requestTypes[number]['id']
export type RequestStatus = 'NEW'|'ACCEPTED'|'IN_PROGRESS'|'COMPLETED'|'CANCELLED'
export type ServiceRequest = {id:string;tableId:number;type:RequestType;note:string;status:RequestStatus;assignee?:string;events:Partial<Record<RequestStatus,number>> & {NEW:number}}
export const isPending=(r:ServiceRequest)=>r.status!=='COMPLETED'&&r.status!=='CANCELLED'
export const requestInfo=(type:RequestType)=>requestTypes.find(t=>t.id===type)!
const workflow=['NEW','ACCEPTED','IN_PROGRESS','COMPLETED'] as const
const stateInfo={
  NEW:{label:'New',guest:'Đã gửi yêu cầu',color:'bg-[#e5eafa] text-[#3d509a]',icon:Bell},
  ACCEPTED:{label:'Accepted',guest:'Nhân viên đã nhận',color:'bg-[#dcecf6] text-[#305d78]',icon:Check},
  IN_PROGRESS:{label:'In progress',guest:'Nhân viên đang đến',color:'bg-[#f7ead5] text-[#80511c]',icon:Clock3},
  COMPLETED:{label:'Completed',guest:'Đã phục vụ · Hoàn thành',color:'bg-[#ddf0e8] text-[#256452]',icon:Check},
  CANCELLED:{label:'Cancelled',guest:'Đã hủy yêu cầu',color:'bg-[#f7e0e3] text-[#963f50]',icon:X},
}
export const requestTime=(ms:number)=>new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit'}).format(ms)
export function duration(ms:number){const sec=Math.max(0,Math.floor(ms/1000));return sec<60?`${sec}s`:sec<3600?`${Math.floor(sec/60)}m ${sec%60}s`:`${Math.floor(sec/3600)}h ${Math.floor(sec%3600/60)}m`}
export function seedRequests():ServiceRequest[]{
  const t=Date.now()
  return [
    {id:'SR-104',tableId:5,type:'water',note:'Cho mình xin thêm đá.',status:'NEW',events:{NEW:t-182000}},
    {id:'SR-103',tableId:6,type:'water',note:'Hai ly nước lọc, cảm ơn!',status:'ACCEPTED',assignee:'Linh Tran',events:{NEW:t-293000,ACCEPTED:t-251000}},
    {id:'SR-102',tableId:9,type:'bill',note:'',status:'IN_PROGRESS',assignee:'Minh Nguyen',events:{NEW:t-430000,ACCEPTED:t-376000,IN_PROGRESS:t-326000}},
    {id:'SR-101',tableId:4,type:'utensils',note:'',status:'COMPLETED',assignee:'Linh Tran',events:{NEW:t-800000,ACCEPTED:t-742000,IN_PROGRESS:t-720000,COMPLETED:t-660000}},
  ]
}
export function RequestBadge({status,guest=false}:{status:RequestStatus;guest?:boolean}){const {t}=useLanguage(),s=stateInfo[status],Icon=s.icon;return <span key={status} className={`inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold motion-safe:animate-soft-enter ${s.color}`}><Icon size={13}/>{t(guest?s.guest:s.label)}</span>}
function Timeline({request,guest=false}:{request:ServiceRequest;guest?:boolean}){
  const {t}=useLanguage()
  const steps=request.status==='CANCELLED'?[...workflow.filter(s=>request.events[s]!==undefined),'CANCELLED' as const]:workflow
  return <ol className="grid gap-2.5">{steps.map(s=>{const at=request.events[s],Icon=stateInfo[s].icon;return <li key={s} aria-current={request.status===s?'step':undefined} className="flex min-h-9 items-center gap-2.5"><span className={`grid size-8 shrink-0 place-items-center rounded-full transition-colors ${at?stateInfo[s].color:'bg-base text-muted shadow-inset'}`}><Icon size={15}/></span><span className={at?'font-semibold':'text-muted'}>{t(guest?stateInfo[s].guest:stateInfo[s].label)}</span>{at&&<time className="ml-auto text-muted" dateTime={new Date(at).toISOString()}>{requestTime(at)}</time>}</li>})}</ol>
}
export function GuestRequests({table,requests,send,cancel,initial='staff',close}:{table:Table;requests:ServiceRequest[];send:(type:RequestType,note:string)=>Promise<string>;cancel:(id:string)=>void;initial?:RequestType;close:()=>void}){
  const {t,language}=useLanguage()
  const own=requests.filter(r=>r.tableId===table.id)
  const [type,setType]=useState<RequestType>(initial)
  const [tracking,setTracking]=useState<string|null>(()=>own.find(r=>r.type===initial&&isPending(r))?.id??null)
  const [note,setNote]=useState('')
  const [submitting,setSubmitting]=useState(false)
  const [error,setError]=useState('')
  const active=own.find(r=>r.id===tracking)
  return <Localized><Modal title={active?'Theo dõi yêu cầu':'Gọi nhân viên'} close={close}>
    <p className="mb-4 flex items-center gap-2 text-muted"><MapPin size={17}/> Bàn {table.name}</p>
    {active?<><div className="mb-4 rounded-xl bg-base p-3.5 shadow-inset" aria-live="polite"><RequestBadge status={active.status} guest/><h3 className="mt-2 font-bold">{requestInfo(active.type).label}</h3><p className="mt-1 text-muted">{active.status==='NEW'?'Yêu cầu của bạn đã được gửi!':active.status==='IN_PROGRESS'?(language==='vi'?`Nhân viên đang đến bàn ${table.name}.`:`A staff member is on the way to table ${table.name}.`):t(stateInfo[active.status].guest)+'.'}</p>{active.note&&<p className="mt-2 break-words">{active.note}</p>}</div><Timeline request={active} guest/><div className="mt-5 flex flex-wrap gap-2"><Button onClick={()=>setTracking(null)}>Yêu cầu khác</Button>{active.status==='NEW'&&<Button kind="ghost" onClick={()=>cancel(active.id)}>Hủy yêu cầu</Button>}</div></>:<form className="grid gap-4" onSubmit={async e=>{e.preventDefault();setSubmitting(true);setError('');try{setTracking(await send(type,note.trim()));setNote('')}catch(error){setError(error instanceof Error?error.message:'Could not send request.')}finally{setSubmitting(false)}}}>
      <fieldset className="grid gap-2 sm:grid-cols-2"><legend className="mb-2 font-semibold">Bạn cần hỗ trợ gì?</legend>{requestTypes.map(({id,label,description,icon:Icon})=><label key={id} className={`relative flex min-h-16 cursor-pointer items-center gap-2.5 rounded-xl p-2.5 outline-offset-2 focus-within:outline-2 focus-within:outline-brand ${type===id?'bg-tint shadow-inset':'bg-panel shadow-small hover:bg-base'}`}><input type="radio" name="service-type" value={id} checked={type===id} onChange={()=>setType(id)} className="sr-only"/><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-base text-brand"><Icon size={17}/></span><span><strong className="block">{label}</strong><span className="block text-muted">{description}</span></span></label>)}</fieldset>
      <Field label="Ghi chú (không bắt buộc)"><textarea maxLength={240} className={`${input} resize-y`} value={note} onChange={e=>setNote(e.target.value)} placeholder="Ví dụ: Cho mình xin thêm đá"/></Field>
      {error&&<p role="alert" className="rounded-lg bg-[#f7e0e3] p-3 font-semibold text-[#963f50]">{error}</p>}
      <Button kind="primary" type="submit" disabled={submitting}><Bell size={17}/>{submitting?'Đang gửi…':own.some(r=>r.type===type&&isPending(r))?'Theo dõi yêu cầu đang xử lý':'Gửi yêu cầu'}</Button>
    </form>}
    {own.some(r=>r.id!==tracking)&&<div className="mt-5 border-t border-line pt-3"><p className="font-semibold">Yêu cầu tại bàn</p><div className="max-h-44 overflow-auto">{own.filter(r=>r.id!==tracking).slice(0,6).map(r=><button key={r.id} onClick={()=>setTracking(r.id)} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left hover:bg-base"><span className="flex-1">{requestInfo(r.type).label}</span><RequestBadge status={r.status} guest/><ChevronRight size={15}/></button>)}</div></div>}
  </Modal></Localized>
}

type Staff = {name:string;branch:string}
export function StaffCenter({requests,tables,areas,staff,selected,tableFilter,branch,go,change,sound,toggleSound}:{requests:ServiceRequest[];tables:Table[];areas:Area[];staff:Staff[];selected?:string;tableFilter?:number;branch:string;go:(path:string)=>void;change:(id:string,status?:RequestStatus,assignee?:string)=>void;sound:boolean;toggleSound:()=>void}){
  const [status,setStatus]=useState('All'),[area,setArea]=useState('All'),[type,setType]=useState('All')
  const [now,setNow]=useState(Date.now)
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer)},[])
  const tableFor=(r:ServiceRequest)=>tables.find(t=>t.id===r.tableId)
  const areaFor=(r:ServiceRequest)=>areas.find(a=>a.id===tableFor(r)?.areaId)
  const scope=requests.filter(r=>(branch==='All branches'||areaFor(r)?.branch===branch)&&(!tableFilter||r.tableId===tableFilter))
  const today=new Date().setHours(0,0,0,0)
  const responded=scope.filter(r=>r.events.ACCEPTED&&r.events.NEW>=today)
  const metrics=[
    {label:'New requests',value:scope.filter(r=>r.status==='NEW').length,filter:'NEW',icon:BellRing},
    {label:'Pending requests',value:scope.filter(isPending).length,filter:'Pending',icon:ClipboardList},
    {label:'In progress',value:scope.filter(r=>r.status==='IN_PROGRESS').length,filter:'IN_PROGRESS',icon:Clock3},
    {label:'Completed today',value:scope.filter(r=>(r.events.COMPLETED||0)>=today).length,filter:'Today',icon:Check},
    {label:'Avg. response today',value:responded.length?duration(responded.reduce((n,r)=>n+r.events.ACCEPTED!-r.events.NEW,0)/responded.length):'—',filter:'Responded',icon:Clock3},
  ]
  const rows=scope.filter(r=>(area==='All'||areaFor(r)?.id===area)&&(type==='All'||r.type===type)&&(status==='All'||r.status===status||(status==='Pending'&&isPending(r))||(status==='Today'&&(r.events.COMPLETED||0)>=today)||(status==='Responded'&&responded.includes(r)))).sort((a,b)=>Number(b.status==='NEW')-Number(a.status==='NEW')||b.events.NEW-a.events.NEW)
  const current=requests.find(r=>r.id===selected)
  function actions(r:ServiceRequest,detail=false) {
    const people=staff.filter(p=>p.branch==='All branches'||p.branch===areaFor(r)?.branch)
    return <div className="flex flex-wrap items-center gap-2">{r.status==='NEW'&&<Button kind="primary" onClick={()=>change(r.id,'ACCEPTED','Minh Nguyen')}><Check size={16}/> Accept request</Button>}{r.status==='ACCEPTED'&&<Button kind="primary" onClick={()=>change(r.id,'IN_PROGRESS')}>Mark in progress <ArrowRight size={16}/></Button>}{r.status==='IN_PROGRESS'&&<Button kind="primary" onClick={()=>change(r.id,'COMPLETED')}><Check size={16}/> Mark completed</Button>}
    {detail&&isPending(r)&&<><Button disabled={r.assignee==='Minh Nguyen'} onClick={()=>change(r.id,undefined,'Minh Nguyen')}>Assign to me</Button><select aria-label="Assign to staff" className={`${input} w-auto max-w-full`} value={people.some(p=>p.name===r.assignee)?r.assignee:''} onChange={e=>{if(e.target.value)change(r.id,undefined,e.target.value)}}><option value="">Assign to staff…</option>{people.map(p=><option key={p.name}>{p.name}</option>)}</select><Button kind="ghost" onClick={()=>change(r.id,'CANCELLED')}>Cancel request</Button></>}
    {!detail&&<Button kind="ghost" onClick={()=>go(`/service-requests/${r.id}${tableFilter?`/table-${tableFilter}`:''}`)}>View details <ChevronRight size={16}/></Button>}</div>
  }
  return <Localized><Section title="Staff Call Center" description="Triage guest requests and coordinate service across the floor."><Button pressed={sound} onClick={toggleSound}>{sound?<Volume2 size={17}/>:<VolumeX size={17}/>} {sound?'Sound on':'Sound off'}</Button></Section>
  <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">{metrics.map(({label,value,filter,icon:Icon})=><button key={label} aria-pressed={status===filter} onClick={()=>setStatus(status===filter?'All':filter)} className={`${raised} min-w-0 px-3.5 py-4 text-left hover:bg-tint ${status===filter?'ring-2 ring-brand':''}`}><Icon size={19} className="mb-2 text-brand"/><strong className="block text-2xl tracking-tight">{value}</strong><span className="text-muted">{label}</span></button>)}</div>
  <section className={`${raised} overflow-hidden`}><div className="flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5"><div><h2 className="text-lg font-bold">{tableFilter?`Requests · ${tables.find(t=>t.id===tableFilter)?.name??'Table'}`:'Service queue'}</h2><p className="mt-1 text-muted">{rows.length} {rows.length===1?'request':'requests'} · {branch}</p></div>{tableFilter?<Button onClick={()=>go('/service-requests')}>Show all tables</Button>:<span className="inline-flex items-center gap-2 rounded-full bg-[#ddf0e8] px-3 py-1 text-xs font-bold text-[#256452]"><span className="size-2 rounded-full bg-current"/> Live in this browser</span>}</div>
  <div className="flex flex-wrap gap-2 border-b border-line px-4 pb-4 sm:px-5"><select className={`${input} w-auto max-w-full`} aria-label="Request status" value={status} onChange={e=>setStatus(e.target.value)}><option value="All">All statuses</option><option value="Pending">Pending</option>{Object.entries(stateInfo).map(([id,s])=><option key={id} value={id}>{s.label}</option>)}<option value="Today">Completed today</option><option value="Responded">Responded today</option></select><select className={`${input} w-auto max-w-full`} aria-label="Request area" value={area} onChange={e=>setArea(e.target.value)}><option value="All">All areas</option>{areas.filter(a=>branch==='All branches'||a.branch===branch).map(a=><option key={a.id} value={a.id}>{a.name} · {a.branch}</option>)}</select><select className={`${input} w-auto max-w-full`} aria-label="Request type" value={type} onChange={e=>setType(e.target.value)}><option value="All">All request types</option>{requestTypes.map(r=><option key={r.id} value={r.id}>{r.label}</option>)}</select></div>
  {rows.length?<div className="grid gap-3 p-4 sm:p-5">{rows.map(r=>{const t=tableFor(r), a=areaFor(r), {icon:Icon,label}=requestInfo(r.type);return <article key={r.id} className={`flex flex-wrap justify-between gap-3 rounded-2xl border bg-base p-3.5 sm:p-4 ${r.status==='NEW'?'border-brand/50 bg-tint':'border-line'}`}><div className="flex min-w-0 flex-1 items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-panel text-brand shadow-small"><Icon size={19}/></span><div className="min-w-0"><h3 className="text-base font-bold">{t?.name??`Table ${r.tableId}`} · {label}</h3><p className="mt-1 text-muted">{a?`${a.name} · ${a.branch}`:'Archived table'} · {requestTime(r.events.NEW)}</p>{r.note&&<p className="mt-2 break-words">“{r.note}”</p>}<p className="mt-2 flex items-center gap-1.5 text-muted"><UserRound size={15}/>{r.assignee||'Unassigned'}</p></div></div><div className="flex w-full flex-col items-start gap-2 sm:w-auto sm:items-end"><div className="flex flex-wrap items-center gap-2"><RequestBadge status={r.status}/><span className="text-muted">{r.events.ACCEPTED?`Response ${duration(r.events.ACCEPTED-r.events.NEW)}`:r.status==='NEW'?`Waiting ${duration(now-r.events.NEW)}`:''}</span></div>{actions(r)}</div></article>})}</div>:<Empty text="No service requests match these filters."/>}</section>
  {current&&<Modal title={`Service request · ${tableFor(current)?.name??current.tableId}`} close={()=>go(tableFilter?`/service-requests/table-${tableFilter}`:'/service-requests')}><div className="mb-5 rounded-xl bg-base p-4 shadow-inset"><RequestBadge status={current.status}/><h3 className="mt-2 text-lg font-bold">{requestInfo(current.type).label}</h3><p className="mt-1 text-muted">{areaFor(current)?.name} · {areaFor(current)?.branch} · Sent {requestTime(current.events.NEW)}</p><p className="mt-2 break-words">{current.note||'No guest note.'}</p><p className="mt-2 font-semibold">Assigned to: {current.assignee||'Unassigned'}</p><p className="text-muted">{current.events.ACCEPTED?`Response time: ${duration(current.events.ACCEPTED-current.events.NEW)}`:current.status==='NEW'?`Waiting: ${duration(now-current.events.NEW)}`:''}</p></div><Timeline request={current}/><div className="mt-5">{actions(current,true)}</div></Modal>}</Localized>
}
