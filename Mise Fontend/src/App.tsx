import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Activity, ArrowDownToLine, ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, Bell, BellRing, CalendarDays, ChartNoAxesCombined, Check, ChefHat, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, ClipboardList, Clock3, CreditCard, Ellipsis, ExternalLink, Grid2X2, LayoutDashboard, LogIn, Menu, Moon, PanelLeftClose, Plus, QrCode, Search, Settings, ShieldCheck, ShoppingBag, Store, Sun, Users, Utensils, Volume2, VolumeX, Wallet, X } from 'lucide-react'
import { Button, Empty, Field, Mark, Modal, Section, buttonBase, input, raised, soft } from './ui'
import { useDemoState } from './demo-state'
import type { Layout, Table } from './floor-model'
import FloorPlan from './FloorPlan'
import { GuestRequests, RequestBadge, StaffCenter, isPending, requestInfo, requestTime } from './ServiceRequests'
import type { RequestStatus, RequestType, ServiceRequest } from './ServiceRequests'
import { LanguageContext, LanguagePicker, Localized, useLanguage } from './language'
import type { Language } from './language'
import { apiRequest, getAccessToken, getUserRole, setAccessToken, setUserRole } from './api'
const initialLanguage=():Language=>'en'

const statuses = ['New', 'Preparing', 'Ready', 'Served', 'Cancelled'] as const
type Status = typeof statuses[number]
type Product = {id: number; name: string; category: string; price: number; image: string; available: boolean; description: string; modifiers: string}
type Item = {key: string; productId?: number; name: string; qty: number; price: number; modifier?: string; note?: string}
type Order = {id: number; table: number; time: number; status: Status; items: Item[]; branch: string}
type Row = {id?: string; name: string; detail: string; extra: string; status: string; email?:string}
type ApiOrder = {id:number;table:number;branch:string;createdAt:string;status:Status;items:{key:string;productId?:number|null;name:string;quantity:number;price:number;modifier?:string|null;note?:string|null}[]}
type ApiRequest = Omit<ServiceRequest,'events'> & {events:Partial<Record<RequestStatus,number>> & {NEW:number}}
type ApiModule = {title:string;description:string;columns:string[];rows:Row[]}
type ApiSettings = {profile:string;contact:string;hours:string;branding:string;email:boolean;plan:string}
type ApiPlatformSettings = {contact:string;email:boolean}
type Bootstrap = {profile:string;products:Product[];orders:ApiOrder[];layout:Layout;requests:ApiRequest[];modifiers:Record<string,string[]>;modules:Record<string,ApiModule>;settings:ApiSettings}
type GuestMenu = {profile:string;tableId:number;tableName:string;areaName:string;branch:string;products:Product[];modifiers:Record<string,string[]>;requests:ApiRequest[]}
type AuthResponse = {accessToken:string;expiresAt:string;user:{id:string;email:string;name:string;role:string;tenantId:string}}
const fromApiOrder=(order:ApiOrder):Order=>({
  id:order.id,table:order.table,branch:order.branch,time:Date.parse(order.createdAt),status:order.status,
  items:order.items.map((item,index)=>({key:item.key||`${order.id}-${index}`,productId:item.productId??undefined,name:item.name,qty:item.quantity,price:item.price,modifier:item.modifier??undefined,note:item.note??undefined}))
})
const fromApiRequest=(request:ApiRequest):ServiceRequest=>request
const colors: Record<Status, string> = {New:'#8292e0', Preparing:'#e5ad62', Ready:'#77a9ca', Served:'#69b49c', Cancelled:'#d9868b'}
const badgeColors: Record<string, string> = {New:'bg-[#e3e8ff] text-[#3d509a]',Preparing:'bg-[#f7ead5] text-[#80511c]',Ready:'bg-[#dcecf6] text-[#305d78]',Served:'bg-[#ddf0e8] text-[#256452]',Cancelled:'bg-[#f7e0e3] text-[#963f50]',Active:'bg-[#ddf0e8] text-[#256452]',Occupied:'bg-[#e3e8ff] text-[#3d509a]',Available:'bg-[#ddf0e8] text-[#256452]'}
const restaurantNav = [
  {group:'WORKSPACE', links:[['dashboard','Overview',LayoutDashboard],['orders','Orders',ClipboardList],['kitchen','Kitchen display',ChefHat],['products','Menu management',Utensils],['tables','Tables & QR',QrCode],['service-requests','Staff Call Center',BellRing]]},
  {group:'BUSINESS', links:[['branches','Branches',Store],['staff','Staff & roles',Users],['reports','Reports',ChartNoAxesCombined],['billing','Subscription',CreditCard],['settings','Settings',Settings]]},
] as const
const adminNav = [
  {group:'PLATFORM', links:[['admin','Overview',LayoutDashboard],['tenants','Restaurants',Store],['users','Users',Users],['plans','Subscription plans',Grid2X2],['subscriptions','Subscriptions',CreditCard],['platform-revenue','Platform revenue',ChartNoAxesCombined]]},
  {group:'SYSTEM', links:[['activity','System activity',Activity],['audit','Audit logs',ShieldCheck],['support','Support',CircleHelp],['platform-settings','Platform settings',Settings]]},
] as const
const cash = (n: number) => new Intl.NumberFormat('vi-VN').format(n)+' ₫'
const compact = (n: number) => n >= 1e6 ? `${(n/1e6).toFixed(2)}M ₫` : cash(n)
const total = (o: Order) => o.items.reduce((n,i)=>n+i.price*i.qty,0)
const day = (ago = 0) => {const d = new Date(); d.setDate(d.getDate()-ago); d.setHours(0,0,0,0); return d}
const dates = (d: Date|number, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB',options).format(d)
const timeText = (d:number) => dates(d,{hour:'2-digit',minute:'2-digit'})
const headCell='px-3.5 py-3 text-left font-medium whitespace-nowrap'
const cell='px-3.5 py-3 whitespace-nowrap'
function Badge({value}:{value:string}) {const {t}=useLanguage();return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${badgeColors[value]||'bg-tint text-brand'}`}><span className="size-1.5 rounded-full bg-current"/>{t(value)}</span>}
function Photo({image,name,className=''}:{image:string;name:string;className?:string}) {const [failed,setFailed]=useState(false);return <div className={`relative grid shrink-0 place-items-center overflow-hidden bg-tint text-brand ${className}`}><Utensils size={20}/>{image&&!failed&&<img src={['pho','pork','rolls','coffee'].includes(image)?`/mise-${image}.webp`:image} alt={name} onError={()=>setFailed(true)} className="absolute inset-0 size-full object-cover"/>}</div>}
function Metric({label,value,detail,icon:Icon,tone,change}:{label:string;value:string;detail:string;icon:typeof Wallet;tone:string;change?:number}){
  return <Localized><article className={`${raised} min-w-0 px-4 py-4.5 sm:px-5`}><div className="flex items-center gap-3"><span className={`grid size-10 shrink-0 place-items-center rounded-[12px] ${tone}`}><Icon size={19} strokeWidth={1.9}/></span><span className="font-medium text-muted">{label}</span></div><div className="mt-3 text-[clamp(1.45rem,2.1vw,1.95rem)] leading-none font-bold tracking-[-0.055em]">{value}</div><div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted">{change!==undefined&&<span className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-bold ${change>=0?'bg-[#dceee7] text-[#286750]':'bg-[#f7e0e3] text-[#963f50]'}`}>{change>=0?<ArrowUpRight size={13}/>:<ArrowDownRight size={13}/>} {Math.abs(change).toFixed(1)}%</span>}<span>{detail}</span></div></article></Localized>
}
function Revenue({orders,range,mode,setMode}:{orders:Order[];range:number;mode:string;setMode:(s:string)=>void}){
  const [hover,setHover]=useState<number|null>(null)
  const {language}=useLanguage()
  const groups=Array.from({length: range===30?10:range===1?8:range},(_,i)=>{
    let start:number,end:number,label:string
    if(range===1){start=+day()+i*3*3600000;end=start+3*3600000;label=`${String(i*3).padStart(2,'0')}:00`}
    else {const step=range===30?3:1; start=+day(range-1-i*step);end=+day(range-1-(i+1)*step);label=language==='vi'?new Intl.DateTimeFormat('vi-VN',{day:'numeric',month:'numeric'}).format(start):dates(start,{day:'numeric',month:'short'})}
    const list=orders.filter(o=>o.time>=start&&o.time<end&&o.status!=='Cancelled')
    return {label,value:list.reduce((s,o)=>s+total(o),0), count:list.length}
  })
  const max=Math.max(...groups.map(g=>g.value),1)
  const step=Math.max(1e6,Math.ceil(max/4/1e6)*1e6), cap=step*4
  const points=groups.map((g,i)=>`${(i+.5)*100/groups.length},${100-g.value/cap*100}`).join(' ')
  return <Localized><section className={`${raised} min-w-0 p-5 sm:p-6`}><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold tracking-[-0.025em]">Revenue overview</h2><p className="mt-1 text-muted">Sales performance for the selected period</p></div><select aria-label="Revenue chart type" value={mode} onChange={e=>setMode(e.target.value)} className={`${input} w-auto min-w-24`}><option value="bar">Bar chart</option><option value="area">Area chart</option><option value="line">Line chart</option></select></div>
  <div className="mt-4 flex items-center gap-2 text-muted"><span className="size-2.5 rounded-[3px] bg-[#7587de]"/>Revenue <span className="ml-auto font-semibold text-ink">{compact(groups.reduce((s,g)=>s+g.value,0))}</span></div>
  <div className="mt-3 grid grid-cols-[43px_minmax(0,1fr)] gap-x-2"><div className="relative h-[153px] text-xs text-muted">{[4,3,2,1,0].map((n,i)=><span key={n} className="absolute right-1 -translate-y-1/2" style={{top:`${i*25}%`}}>{n?`${+(step*n/1e6).toFixed(1)}M`:'0'}</span>)}</div><div className="relative h-[153px] min-w-0"><div className="absolute inset-0 flex flex-col justify-between" aria-hidden="true">{[0,1,2,3,4].map(n=><span key={n} className="border-t border-dashed border-line"/>)}</div>
  {mode!=='bar'&&<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"><defs><linearGradient id="areaFill" x2="0" y2="1"><stop stopColor="#7587de" stopOpacity=".55"/><stop offset="1" stopColor="#7587de" stopOpacity=".02"/></linearGradient></defs>{mode==='area'&&<polygon points={`${50/groups.length},100 ${points} ${100-50/groups.length},100`} fill="url(#areaFill)"/>}<polyline points={points} fill="none" stroke="#7587de" strokeWidth="3" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round"/></svg>}
  <div className="absolute inset-0 flex">{groups.map((g,i)=><button key={g.label} aria-label={`${g.label}: ${cash(g.value)}, ${g.count} orders`} onFocus={()=>setHover(i)} onBlur={()=>setHover(null)} onMouseEnter={()=>setHover(i)} onMouseLeave={()=>setHover(null)} onClick={()=>setHover(hover===i?null:i)} className="relative flex h-full min-w-0 flex-1 items-end justify-center rounded-sm">{mode==='bar'&&<span className={`w-[63%] max-w-[48px] rounded-t-[6px] bg-gradient-to-t transition-colors ${hover===i?'from-[#4e60bb] to-[#6477d8]':'from-[#788ae0] to-[#a7b4f0]'}`} style={{height:`${g.value/cap*100}%`}}/>}{hover===i&&<span className={`pointer-events-none absolute z-10 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs font-semibold text-base ${i===0?'left-0':i===groups.length-1?'right-0':'left-1/2 -translate-x-1/2'}`} style={{bottom:`min(80%, calc(${g.value/cap*100}% + 8px))`}}>{cash(g.value)}</span>}</button>)}</div></div>
  <div/ ><div className="mt-2 flex text-center text-xs text-muted">{groups.map((g,i)=><span key={g.label} className={`min-w-0 flex-1 ${i%2===1&&groups.length>6?'max-sm:invisible':''}`}>{g.label.replace(' ','\u00a0')}</span>)}</div></div>
  </section></Localized>
}
function StatusChart({orders}:{orders:Order[]}) {
  const [selected,setSelected]=useState<Status|null>(null)
  let offset=0
  const counts=statuses.map(status=>({status,count:orders.filter(o=>o.status===status).length}))
  const gradient=counts.filter(x=>x.count>0).map(x=>{const start=offset;offset+=x.count/orders.length*100;return `${colors[x.status]} ${start}% ${offset}%`}).join(',')
  return <Localized><section className={`${raised} min-w-0 p-5 sm:p-6`}><h2 className="text-lg font-bold tracking-[-0.025em]">Order status</h2><p className="mt-1 text-muted">Breakdown by current status</p><div className="mt-5 flex flex-col items-center gap-4 min-[1280px]:flex-row min-[1280px]:gap-5"><div className="relative grid size-[146px] shrink-0 place-items-center rounded-full shadow-inset" style={{background:gradient?`conic-gradient(${gradient})`:'var(--line)'}}><div className="grid size-[111px] place-content-center rounded-full bg-panel text-center"><strong className="text-[27px] leading-tight tracking-[-0.05em]">{selected?counts.find(x=>x.status===selected)?.count:orders.length}</strong><span className="text-xs text-muted">{selected||'Total orders'}</span></div></div><div className="grid w-full flex-1 grid-cols-2 gap-x-3 min-[1280px]:grid-cols-1">{counts.map(({status,count})=><button key={status} aria-pressed={selected===status} onClick={()=>setSelected(selected===status?null:status)} className={`flex min-h-11 min-w-0 items-center gap-2 rounded-lg px-1.5 text-left transition-colors ${selected===status?'bg-tint text-brand':'text-muted hover:bg-base'}`}><span className="size-2.5 shrink-0 rounded-full" style={{background:colors[status]}}/><span>{status}</span><strong className="ml-auto text-ink">{count}</strong></button>)}</div></div></section></Localized>
}
function OrdersTable({orders,open,compactView=false}:{orders:Order[];open:(o:Order)=>void;compactView?:boolean}){
  return <Localized>{orders.length?<div className="overflow-x-auto"><table className="w-full border-collapse text-left"><thead className="bg-base text-muted"><tr>{(compactView?['Order ID','Table','Time','Total','Status']:['Order ID','Table','Location','Time','Total','Status','']).map(col=><th key={col} className={headCell}>{col}</th>)}</tr></thead><tbody>{orders.map(o=><tr key={o.id} className="border-b border-line last:border-0 hover:bg-base"><td className={`${cell} py-0`}><button className="min-h-11 font-bold text-brand" onClick={()=>open(o)}>#{o.id}</button></td><td className={cell}>Table {String(o.table).padStart(2,'0')}</td>{!compactView&&<td className={cell}>{o.branch}</td>}<td className={`${cell} text-muted`}>{+day()<=o.time?timeText(o.time):dates(o.time,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</td><td className={`${cell} font-semibold`}>{cash(total(o))}</td><td className={cell}><Badge value={o.status}/></td>{!compactView&&<td className={`${cell} py-0`}><Button title={`View order ${o.id}`} kind="ghost" onClick={()=>open(o)}><ChevronRight size={18}/></Button></td>}</tr>)}</tbody></table></div>:<Empty text="No orders found for this view."/>}</Localized>
}
function TopProducts({products,orders,all}:{products:Product[];orders:Order[];all:()=>void}) {
  const sales=products.map(p=>({...p,sold:orders.filter(o=>o.status!=='Cancelled').flatMap(o=>o.items).filter(i=>i.name===p.name).reduce((sum,i)=>sum+i.qty,0)})).sort((a,b)=>b.sold-a.sold)
  return <Localized><section className={`${raised} min-w-0 p-5 sm:p-6`}><div className="flex items-start justify-between gap-2"><div><h2 className="text-lg font-bold tracking-[-0.025em]">Best sellers</h2><p className="mt-1 text-muted">Top items by quantity sold</p></div><Button title="View menu management" kind="ghost" onClick={all}><ChevronRight size={19}/></Button></div><div className="mt-3 divide-y divide-line">{sales.slice(0,4).map((p,i)=><div key={p.id} className="flex items-center gap-3 py-2.5"><span className="w-3 text-center font-medium text-muted">{i+1}</span><Photo image={p.image} name="" className="size-10 rounded-xl"/><div className="min-w-0 flex-1"><p className="truncate font-semibold">{p.name}</p><p className="truncate text-muted">{p.category}</p></div><strong className="whitespace-nowrap">{p.sold} <span className="font-normal text-muted">sold</span></strong></div>)}</div></section></Localized>
}
function exportOrders(orders:Order[]) {
  const csv=['Order,Table,Branch,Time,Total VND,Status',...orders.map(o=>`${o.id},${o.table},${o.branch},${new Date(o.time).toISOString()},${total(o)},${o.status}`)].join('\n')
  const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'})); const a=document.createElement('a');a.href=url;a.download='mise-orders.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
function Login({go,notify,register,setRegister,authenticate}:{go:(p:string)=>void;notify:(s:string)=>void;register:boolean;setRegister:(v:boolean)=>void;authenticate:(values:{email:string;password:string;restaurantName?:string})=>Promise<void>}) {
  const [success,setSuccess]=useState(false)
  const [pending,setPending]=useState(false)
  const [error,setError]=useState('')
  const heading=useRef<HTMLHeadingElement>(null)
  const done=()=>{go('/');notify(register?'Workspace ready':'Sign-in successful')}
  useEffect(()=>{
    if(!success)return
    heading.current?.focus()
    const timer=setTimeout(done,matchMedia('(prefers-reduced-motion: reduce)').matches?500:1050)
    return ()=>clearTimeout(timer)
  },[success])
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    setPending(true);setError('')
    const form=new FormData(e.currentTarget)
    try{
      await authenticate({
        email:String(form.get('email')||''),
        password:String(form.get('password')||''),
        restaurantName:register?String(form.get('restaurantName')||''):undefined,
      })
      setSuccess(true)
    }catch(error){
      setError(error instanceof Error?error.message:'Unable to sign in.')
    }finally{
      setPending(false)
    }
  }
  return <Localized><main className="grid min-h-dvh place-items-center px-4 py-10"><section className={`${raised} w-full max-w-md p-7 sm:p-10`}><div className="mb-8 flex items-center justify-between gap-3"><div className="flex items-center gap-3"><Mark/><strong className="text-2xl tracking-tight">mise<span className="text-brand">.</span></strong></div><LanguagePicker/></div>
  {success?<div className="grid min-h-64 content-center justify-items-center gap-3 text-center motion-safe:animate-soft-enter"><div aria-hidden="true" className="grid size-18 place-items-center rounded-full bg-[#ddf0e8] text-[#256452] shadow-small motion-safe:animate-success-pop"><svg viewBox="0 0 32 32" className="size-9" fill="none"><path d="m7 16 6 6 12-13" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" pathLength="1" strokeDasharray="1" className="motion-safe:animate-success-draw"/></svg></div><h1 ref={heading} tabIndex={-1} className="text-2xl font-bold tracking-tight">{register?'Workspace ready':'Sign-in successful'}</h1><p role="status" className="text-muted">Opening your demo workspace…</p><Button kind="ghost" onClick={done}>Continue to dashboard <ArrowRight size={16}/></Button></div>:<>
  <h1 className="text-3xl font-bold tracking-tight">{register?'Create a workspace':'Welcome back'}</h1><p className="mt-2 text-muted">Sign in to your restaurant workspace.</p><form className="mt-6 grid gap-4" onSubmit={submit}>{register&&<Field label="Restaurant name"><input name="restaurantName" className={input} required placeholder="The Saigon Kitchen"/></Field>}<Field label="Email"><input name="email" type="email" className={input} required placeholder={register?'you@example.com':'owner@mise.demo'}/></Field><Field label="Password"><input name="password" type="password" minLength={8} className={input} required placeholder="At least 8 characters"/></Field>{error&&<p role="alert" className="rounded-lg bg-[#f7e0e3] p-3 font-semibold text-[#963f50]">{error}</p>}<Button type="submit" kind="primary" disabled={pending}>{pending?'Please wait…':register?'Create workspace':'Sign in'}</Button>{!register&&<p className="text-sm text-muted">Demo: owner@mise.demo · MiseDemo123! (Platform admin: admin@mise.demo · MiseAdmin123!)</p>}</form><div className="mt-4 flex justify-between gap-2"><Button kind="ghost" onClick={()=>go('/')}><ArrowLeft size={16}/> Dashboard</Button><Button kind="ghost" onClick={()=>setRegister(!register)}>{register?'Sign in':'Register'}</Button></div></>}</section></main></Localized>
}
function Customer({products,cart,setCart,order,table,areaName,profile,go,onSend,requests,sendRequest,cancelRequest,modifierGroups}:{products:Product[];cart:Item[];setCart:(c:Item[])=>void;order?:Order;table:Table;areaName:string;profile:string;go:(p:string)=>void;onSend:()=>Promise<void>;requests:ServiceRequest[];sendRequest:(type:RequestType,note:string)=>Promise<string>;cancelRequest:(id:string)=>void;modifierGroups:Record<string,string[]>}){
  const [category,setCategory]=useState('All dishes')
  const [search,setSearch]=useState('')
  const [cartOpen,setCartOpen]=useState(false)
  const [product,setProduct]=useState<Product|null>(null)
  const [service,setService]=useState<RequestType|null>(null)
  const pending=requests.filter(r=>r.tableId===table.id&&isPending(r))
  const menuLink=`/q/${table.token}`
  const list=products.filter(p=>p.available&&(category==='All dishes'||p.category===category)&&p.name.toLowerCase().includes(search.toLowerCase()))
  const qty=cart.reduce((n,i)=>n+i.qty,0), sum=cart.reduce((n,i)=>n+i.price*i.qty,0)
  function add(e:FormEvent<HTMLFormElement>){
    e.preventDefault(); if(!product)return
    const f=new FormData(e.currentTarget),modifier=String(f.get('modifier')||''),note=String(f.get('note')||''),amount=Number(f.get('qty')),key=[product.id,modifier,note].join('|')
    setCart(cart.some(i=>i.key===key)?cart.map(i=>i.key===key?{...i,qty:i.qty+amount}:i):[...cart,{key,productId:product.id,name:product.name,qty:amount,price:product.price,modifier,note}]);setProduct(null)
  }
  return <Localized><main className="mx-auto min-h-dvh max-w-[1040px] px-4 pb-28 sm:px-7"><header className="flex min-h-20 items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><Mark/><div className="min-w-0"><p className="truncate font-bold">{profile}</p><p className="text-muted">Table {table.name} · {areaName}</p></div></div><div className="flex shrink-0 items-center gap-1"><LanguagePicker/><Button title="Back to workspace" onClick={()=>go('/')}><ArrowLeft size={19}/></Button></div></header>
  {order?<section className={`${raised} mx-auto mt-7 max-w-xl p-6`}><Badge value={order.status}/><h1 className="mt-4 text-3xl font-bold">Order #{order.id}</h1><p className="mt-2 text-muted">Follow your order from the kitchen to your table.</p><ol className="my-6 grid gap-3">{statuses.slice(0,4).map((s,i)=><li key={s} aria-current={order.status===s?'step':undefined} className="flex items-center gap-3"><span className={`grid size-9 place-items-center rounded-full ${i<=statuses.indexOf(order.status)&&order.status!=='Cancelled'?'bg-tint text-brand':'bg-base text-muted shadow-inset'}`}>{i<statuses.indexOf(order.status)&&order.status!=='Cancelled'?<Check size={17}/>:i+1}</span><strong>{s}</strong></li>)}</ol><div className="mb-5 grid gap-2 border-y border-line py-4">{order.items.map(i=><div className="flex justify-between gap-3" key={i.key}><span>{i.qty} × {i.name}</span><strong>{cash(i.price*i.qty)}</strong></div>)}</div><Button onClick={()=>go(menuLink)}><ArrowLeft size={16}/> Back to menu</Button></section>:<>
  <section className="relative isolate flex min-h-[215px] items-end overflow-hidden rounded-[28px] bg-[#232a2b] p-6 text-white shadow-soft sm:p-9"><Photo image="pho" name="" className="absolute inset-0 -z-20 h-full w-full rounded-none"/><div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#151c22] via-[#151c22de] to-[#151c2252]"/><div><p className="mb-2 font-semibold uppercase tracking-[0.16em] text-[#dae2ff]">Made fresh, served here</p><h1 className="text-4xl font-bold tracking-tight">Good food starts here.</h1><p className="mt-2 max-w-md leading-6">Explore our Vietnamese kitchen and order straight to your table.</p></div></section>
  <div className="my-5 flex flex-wrap gap-3"><Button onClick={()=>setService('staff')}><Bell size={17}/> Gọi nhân viên {pending.length>0&&<span className="rounded-full bg-[#f7ead5] px-2 py-0.5 text-xs text-[#80511c]">{pending.length}</span>}</Button><Button onClick={()=>setService('bill')}><CreditCard size={17}/> Request bill</Button>{order===undefined&&<label className="ml-auto min-w-44 flex-1 sm:max-w-60"><span className="sr-only">Find a dish</span><input className={input} placeholder="Find a dish…" value={search} onChange={e=>setSearch(e.target.value)}/></label>}</div>
  <div className="mb-5 flex flex-wrap gap-2" aria-label="Menu categories">{['All dishes',...new Set(products.map(p=>p.category))].map(c=><button key={c} aria-pressed={c===category} onClick={()=>setCategory(c)} className={`${buttonBase} ${c===category?'bg-tint text-brand shadow-inset':soft}`}>{c}</button>)}</div>
  {list.length?<div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{list.map(p=><article key={p.id} className={`${raised} overflow-hidden`}><Photo image={p.image} name={p.name} className="aspect-[16/9] w-full"/><div className="p-4"><p className="font-semibold text-brand">{p.category}</p><h2 className="mt-1 text-lg font-bold">{p.name}</h2><p className="mt-1 min-h-12 leading-6 text-muted">{p.description}</p><div className="mt-3 flex items-center justify-between gap-2"><strong className="text-lg">{cash(p.price)}</strong><Button kind="primary" onClick={()=>setProduct(p)}><Plus size={17}/> Add</Button></div></div></article>)}</div>:<Empty text="No dishes match your search."/>}
  <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-base px-4 py-3"><div className="mx-auto flex max-w-[990px] items-center justify-between gap-2"><div><strong>{qty} {qty===1?'item':'items'}</strong><p className="text-muted">{cash(sum)}</p></div><div className="flex items-center gap-2"><Button title="Gọi nhân viên" onClick={()=>setService('staff')}><Bell size={18}/><span className="hidden sm:inline">Gọi nhân viên</span></Button><Button kind="primary" onClick={()=>setCartOpen(true)}><ShoppingBag size={18}/> View cart</Button></div></div></div></>}
  {service&&<GuestRequests table={table} requests={requests} send={sendRequest} cancel={cancelRequest} initial={service} close={()=>setService(null)}/>}
  {product&&<Modal title={product.name} close={()=>setProduct(null)}><Photo image={product.image} name={product.name} className="mb-4 aspect-[2.3] w-full rounded-xl"/><p className="mb-4 text-muted">{product.description}</p><form className="grid gap-4" onSubmit={add}>{(modifierGroups[product.modifiers]?.length??0)>0&&<Field label={product.modifiers}><select name="modifier" className={input}>{modifierGroups[product.modifiers].map(o=><option key={o}>{o}</option>)}</select></Field>}<Field label="Special instructions"><textarea className={input} name="note" placeholder="Optional"/></Field><Field label="Quantity"><input className={input} name="qty" type="number" min="1" max="25" defaultValue="1" required/></Field><Button kind="primary" type="submit"><Plus size={17}/> Add to cart · {cash(product.price)} each</Button></form></Modal>}
  {cartOpen&&<Modal title="Your cart" close={()=>setCartOpen(false)}>{cart.length===0?<Empty text="Your cart is empty. Add a dish to get started."/>:<div className="grid gap-3">{cart.map(i=><div key={i.key} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-base p-3"><div><strong>{i.name}</strong><p className="text-muted">{i.modifier||cash(i.price)}</p>{i.note&&<p className="text-muted">{i.note}</p>}</div><div className="flex items-center gap-2"><Button title={`Decrease ${i.name}`} onClick={()=>setCart(cart.map(x=>x.key===i.key?{...x,qty:x.qty-1}:x).filter(x=>x.qty>0))}>−</Button><strong>{i.qty}</strong><Button title={`Increase ${i.name}`} onClick={()=>setCart(cart.map(x=>x.key===i.key?{...x,qty:x.qty+1}:x))}>+</Button></div></div>)}<div className="my-2 flex justify-between text-lg font-bold"><span>Total</span>{cash(sum)}</div><Button kind="primary" onClick={()=>{setCartOpen(false);void onSend()}}>Confirm order <ArrowRight size={17}/></Button><p className="text-muted">Your order goes to the kitchen. No payment is collected.</p></div>}</Modal>}
  </main></Localized>
}
export default function App(){
  const [language,setLanguage]=useDemoState('mise-language-v1',initialLanguage)
  useEffect(()=>{document.documentElement.lang=language},[language])
  return <LanguageContext.Provider value={{language,setLanguage}}><Workspace/></LanguageContext.Provider>
}
function Workspace(){
  const {t,language}=useLanguage()
  const [path,setPath]=useState(location.pathname)
  const [accessToken,setToken]=useState(getAccessToken)
  const [userRole,setUserRoleState]=useState(getUserRole)
  const [dataReady,setDataReady]=useState(false)
  const [loading,setLoading]=useState(false)
  const [loadError,setLoadError]=useState('')
  const [guestMenu,setGuestMenu]=useState<GuestMenu|null>(null)
  const [guestOrder,setGuestOrder]=useState<Order|null>(null)
  const [guestError,setGuestError]=useState('')
  const [orders,setOrders]=useState<Order[]>([])
  const [ordersPage,setOrdersPage]=useState<Order[]>([])
  const [ordersTotal,setOrdersTotal]=useState(0)
  const [ordersPageError,setOrdersPageError]=useState('')
  const [ordersRefreshKey,setOrdersRefreshKey]=useState(0)
  const [products,setProducts]=useState<Product[]>([])
  const [layout,setLayout]=useState<Layout>({tables:[],areas:[],objects:[]})
  const {tables,areas}=layout
  const [modules,setModules]=useState<Record<string,ApiModule>>({})
  const [modifiers,setModifiers]=useState<Record<string,string[]>>({})
  const [cart,setCart]=useState<Item[]>([])
  const [dark,setDark]=useState(false)
  const [collapsed,setCollapsed]=useState(false)
  const [mobile,setMobile]=useState(false)
  const [popup,setPopup]=useState('')
  const [toast,setToast]=useState('')
  const [requests,setRequests]=useState<ServiceRequest[]>([])
  const [sound,setSound]=useState(false)
  const audio=useRef<AudioContext|null>(null)
  const seenRequests=useRef(new Set(requests.map(r=>r.id)))
  const [branch,setBranch]=useState('All branches')
  const [range,setRange]=useState(7)
  const [chart,setChart]=useState('bar')
  const [search,setSearch]=useState('')
  const [status,setStatus]=useState('All statuses')
  const [page,setPage]=useState(1)
  const [tab,setTab]=useState('Products')
  const [selectedOrder,setSelectedOrder]=useState<number|null>(null)
  const [editor,setEditor]=useState<Product|null>(null)
  const [rowEdit,setRowEdit]=useState<{index:number;row:Row}|null>(null)
  const [groupEdit,setGroupEdit]=useState<string|null>(null)
  const [plan,setPlan]=useState('')
  const [profile,setProfile]=useState('')
  const [settings,setSettings]=useState({contact:'', hours:'', branding:'#6477D8', email:true})
  const [dashboardReport,setDashboardReport]=useState('Revenue')
  const [queryOpen,setQueryOpen]=useState(false)
  const [query,setQuery]=useState('')
  const [clock,setClock]=useState(Date.now)
  const slug=path.split('/')[1]||'dashboard'
  const admin=adminNav.some(n=>n.links.some(([id])=>id===slug))
  const nav=admin?adminNav:restaurantNav
  const isCustomer=['q','restaurant','order'].includes(slug)
  const guestToken=slug==='q'?path.split('/')[2]:new URLSearchParams(location.search).get('token')||''
  const pending=requests.filter(isPending)
  const notifications=pending.slice().sort((a,b)=>Number(b.status==='NEW')-Number(a.status==='NEW')||b.events.NEW-a.events.NEW)
  function reset() {setSearch('');setPage(1);setStatus('All statuses');setTab('Products');setPopup('');setMobile(false);setQueryOpen(false)}
  function go(next:string){if(next!==path){history.pushState(null,'',next);setPath(next);reset();window.scrollTo(0,0)}else {setPopup('');setMobile(false);setQueryOpen(false)}}
  function visit(id:string){go(id==='dashboard'?'/':`/${id}`)}
  useEffect(()=>{const pop=()=>{setPath(location.pathname);reset()};window.addEventListener('popstate',pop);return ()=>window.removeEventListener('popstate',pop)},[])
  useEffect(()=>{
    if(accessToken||isCustomer||slug==='login'||slug==='register')return
    go('/login')
  },[accessToken,isCustomer,slug])
  useEffect(()=>{
    if(!accessToken||isCustomer||slug==='login'||slug==='register'||dataReady)return
    let active=true
    setLoading(true);setLoadError('')
    apiRequest<Bootstrap>('/api/workspace/bootstrap')
      .then(async data=>{
        if(!active)return
        setProfile(data.profile)
        setProducts(data.products)
        setOrders(data.orders.map(fromApiOrder))
        setLayout(data.layout)
        seenRequests.current=new Set(data.requests.map(request=>request.id))
        setRequests(data.requests.map(fromApiRequest))
        setModifiers(data.modifiers)
        setModules(data.modules)
        setPlan(data.settings.plan)
        setSettings({contact:data.settings.contact,hours:data.settings.hours,branding:data.settings.branding,email:data.settings.email})
        if(userRole==='PlatformAdmin'){
          const platformSettings=await apiRequest<ApiPlatformSettings>('/api/platform/settings')
          if(!active)return
          setSettings(current=>({...current,contact:platformSettings.contact,email:platformSettings.email}))
        }
        setDataReady(true)
      })
      .catch(error=>{
        if(!active)return
        if(error instanceof Error && 'status' in error && error.status===401){
          setAccessToken(null);setToken(null);setUserRoleState(null);setDataReady(false);setPath('/login');history.replaceState(null,'','/login')
        }else setLoadError(error instanceof Error?error.message:'Could not load workspace data.')
      })
      .finally(()=>{if(active)setLoading(false)})
    return ()=>{active=false}
  },[accessToken,isCustomer,slug,dataReady])
  useEffect(()=>{
    if(!accessToken||!dataReady||slug!=='orders')return
    let active=true
    setOrdersPageError('')
    const branchId=modules.branches?.rows.find(row=>row.name===branch)?.id
    const query=new URLSearchParams({page:String(page),pageSize:'8'})
    if(branchId)query.set('branchId',branchId)
    if(status!=='All statuses')query.set('status',status)
    if(search.trim())query.set('q',search.trim())
    apiRequest<{items:ApiOrder[];totalItems:number}>(`/api/orders?${query}`)
      .then(result=>{
        if(!active)return
        setOrdersPage(result.items.map(fromApiOrder));setOrdersTotal(result.totalItems)
      })
      .catch(error=>{if(active)setOrdersPageError(error instanceof Error?error.message:'Could not load orders.')})
    return()=>{active=false}
  },[accessToken,dataReady,slug,branch,status,search,page,ordersRefreshKey,modules.branches])
  useEffect(()=>{
    if(!isCustomer)return
    if(!guestToken){setGuestError('This QR link is missing its table token.');return}
    let active=true
    async function loadGuest(){
      try{
        const data=await apiRequest<GuestMenu>(`/api/public/tables/${encodeURIComponent(guestToken)}/menu`,{},false)
        if(!active)return
        setGuestMenu(data);setProfile(data.profile);setProducts(data.products);setModifiers(data.modifiers)
        setRequests(data.requests.map(fromApiRequest));setGuestError('')
        if(slug!=='order')setGuestOrder(null)
      }catch(error){
        if(active)setGuestError(error instanceof Error?error.message:'Could not load the QR menu.')
      }
    }
    async function refreshGuestState(){
      try{
        const requestList=await apiRequest<ApiRequest[]>(`/api/public/tables/${encodeURIComponent(guestToken)}/service-requests`,{},false)
        if(active)setRequests(requestList.map(fromApiRequest))
        if(slug==='order'){
          const orderId=Number(path.split('/')[2])
          const order=await apiRequest<ApiOrder>(`/api/public/tables/${encodeURIComponent(guestToken)}/orders/${orderId}`,{},false)
          if(active)setGuestOrder(fromApiOrder(order))
        }
      }catch(error){
        if(active)reportError(error)
      }
    }
    void loadGuest()
    const interval=window.setInterval(()=>void refreshGuestState(),5000)
    return()=>{active=false;window.clearInterval(interval)}
  },[isCustomer,guestToken,slug,path])
  useEffect(()=>{
    if(!accessToken||!dataReady||isCustomer||slug==='login'||slug==='register')return
    let active=true
    const refresh=async()=>{
      try{
        const result=await apiRequest<{items:ApiRequest[]}>(`/api/service-requests?page=1&pageSize=500`)
        if(active)setRequests(result.items.map(fromApiRequest))
      }catch(error){if(active)reportError(error)}
    }
    const interval=window.setInterval(()=>void refresh(),5000)
    return()=>{active=false;window.clearInterval(interval)}
  },[accessToken,dataReady,isCustomer,slug])
  useEffect(()=>{document.documentElement.dataset.theme=dark?'dark':'light'},[dark])
  useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(''),3500);return()=>clearTimeout(t)},[toast])
  useEffect(()=>{const t=setInterval(()=>setClock(Date.now()),30000);return()=>clearInterval(t)},[])
  useEffect(()=>{const handler=(e:KeyboardEvent)=>{if(e.key==='Escape'){setPopup('');setMobile(false)}};window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler)},[])
  function chime(){
    const ctx=audio.current
    if(!ctx||ctx.state!=='running')return
    const tone=ctx.createOscillator(), gain=ctx.createGain(),now=ctx.currentTime
    tone.type='sine';tone.frequency.setValueAtTime(660,now);tone.frequency.setValueAtTime(880,now+.11);gain.gain.setValueAtTime(.11,now);gain.gain.exponentialRampToValueAtTime(.001,now+.28)
    tone.connect(gain).connect(ctx.destination);tone.start();tone.stop(now+.3)
  }
  function toggleSound(){
    if(sound){setSound(false);return}
    try {const ctx=audio.current??new AudioContext();audio.current=ctx;void ctx.resume().then(()=>{setSound(true);chime()},()=>setToast('Sound is unavailable in this browser'))}catch{setToast('Sound is unavailable in this browser')}
  }
  useEffect(()=>{
    const incoming=requests.filter(r=>!seenRequests.current.has(r.id)&&r.status==='NEW')
    requests.forEach(r=>seenRequests.current.add(r.id))
    if(!isCustomer&&!admin&&incoming.length){const r=incoming[0];setToast(`${requestInfo(r.type).label} · ${tables.find(t=>t.id===r.tableId)?.name??`Table ${r.tableId}`}`);if(sound)chime()}
  },[requests,tables,isCustomer,admin,sound])
  const locationOrders=orders.filter(o=>branch==='All branches'||o.branch===branch)
  const period=locationOrders.filter(o=>o.time>=+day(range-1))
  const previous=locationOrders.filter(o=>o.time>=+day(range*2-1)&&o.time<+day(range-1))
  const revenue=(sample:Order[])=>sample.filter(o=>o.status!=='Cancelled').reduce((n,o)=>n+total(o),0)
  const avg=(sample:Order[])=>revenue(sample)/Math.max(1,sample.filter(o=>o.status!=='Cancelled').length)
  const change=(a:number,b:number)=>b?(a-b)/b*100:undefined
  const locationTables=tables.filter(t=>branch==='All branches'||areas.find(a=>a.id===t.areaId)?.branch===branch)
  const occupied=locationTables.filter(t=>t.status==='Occupied')
  const branchPending=pending.filter(r=>branch==='All branches'||locationTables.some(t=>t.id===r.tableId))
  const shownOrders=locationOrders.filter(o=>(status==='All statuses'||o.status===status)&&`${o.id} table ${o.table} ${o.branch} ${o.items.map(i=>i.name).join(' ')}`.toLowerCase().includes(search.toLowerCase().replace('#','')))
  const openOrder=orders.find(o=>o.id===selectedOrder)
  const activeOrder=slug==='order'?orders.find(o=>String(o.id)===path.split('/')[2]):undefined
  const sampleTable=tables.find(t=>t.id===5)??tables[0]
  const previewLink=sampleTable?`/q/${sampleTable.token}`:'/tables'
  const currentTable=tables.find(t=>activeOrder?t.id===activeOrder.table:t.token===path.split('/')[2])??(slug==='restaurant'?sampleTable:undefined)
  const currentArea=areas.find(a=>a.id===currentTable?.areaId)
  const localDate=(d:Date,year=false)=>new Intl.DateTimeFormat(language==='vi'?'vi-VN':'en-GB',{day:'numeric',month:language==='vi'?'numeric':'short',year:year?'numeric':undefined}).format(d)
  const dateLabel=range===1?localDate(day(),true):`${localDate(day(range-1))} – ${localDate(day(),true)}`
  const paths=[...restaurantNav,...adminNav].flatMap(n=>[...n.links])
  const title=paths.find(([id])=>id===slug)?.[1]||'Overview'
  async function authenticate(values:{email:string;password:string;restaurantName?:string}){
    const url=values.restaurantName?'/api/auth/register':'/api/auth/login'
    const body=values.restaurantName
      ?{restaurantName:values.restaurantName,email:values.email,password:values.password}
      :{email:values.email,password:values.password}
    const auth=await apiRequest<AuthResponse>(url,{method:'POST',body:JSON.stringify(body)},false)
    setAccessToken(auth.accessToken);setUserRole(auth.user.role);setToken(auth.accessToken);setUserRoleState(auth.user.role);setDataReady(false)
  }
  function reportError(error:unknown){
    setToast(error instanceof Error?error.message:'The request could not be completed.')
  }
  function persistLayout(next:Layout|((current:Layout)=>Layout)){
    const before=layout
    const updated=typeof next==='function'?next(before):next
    setLayout(updated)
    const writes=modules.branches.rows.map(row=>{
      if(!row.id)return Promise.resolve()
      return apiRequest(`/api/branches/${row.id}/floor-plan`,{method:'PUT',body:JSON.stringify(updated)})
    })
    void Promise.all(writes).then(()=>setToast('Floor plan saved')).catch(error=>{
      setLayout(before)
      reportError(error)
    })
  }
  async function advance(order:Order,next:Status){
    try{
      const updated=await apiRequest<ApiOrder>(`/api/orders/${order.id}/status`,{method:'PATCH',body:JSON.stringify({status:next})})
      const mapped=fromApiOrder(updated)
      setOrders(list=>list.map(x=>x.id===mapped.id?mapped:x))
      setOrdersRefreshKey(value=>value+1)
      setToast(`Order #${order.id} marked ${next.toLowerCase()}`)
    }catch(error){reportError(error)}
  }
  async function orderCart(){
    if(!cart.length||!guestMenu)return
    try{
      const order=await apiRequest<ApiOrder>(`/api/public/tables/${encodeURIComponent(guestToken)}/orders`,{
        method:'POST',
        body:JSON.stringify({tableId:guestMenu.tableId,items:cart.map(item=>({productId:item.productId,quantity:item.qty,modifier:item.modifier,note:item.note}))}),
      },false)
      setOrders(list=>[fromApiOrder(order),...list]);setCart([])
      go(`/order/${order.id}?token=${encodeURIComponent(guestToken)}`)
      setToast('Order sent to the kitchen')
    }catch(error){reportError(error)}
  }
  async function sendService(type:RequestType,note:string):Promise<string>{
    if(!guestMenu)throw new Error('The table QR menu is not available.')
    const request=await apiRequest<ApiRequest>(`/api/public/tables/${encodeURIComponent(guestToken)}/service-requests`,{
      method:'POST',body:JSON.stringify({type,note}),
    },false)
    setRequests(list=>[fromApiRequest(request),...list.filter(item=>item.id!==request.id)])
    return request.id
  }
  async function changeService(id:string,next?:RequestStatus,assignee?:string,guest=false){
    const url=guest
      ?`/api/public/tables/${encodeURIComponent(guestToken)}/service-requests/${encodeURIComponent(id)}`
      :`/api/service-requests/${encodeURIComponent(id)}`
    try{
      const updated=await apiRequest<ApiRequest>(url,{
        method:'PATCH',body:JSON.stringify({status:next??null,assignee:assignee??null}),
      },!guest)
      setRequests(list=>list.map(item=>item.id===id?fromApiRequest(updated):item))
      if(!guest)setToast('Service request updated')
    }catch(error){reportError(error)}
  }
  async function saveProduct(e:FormEvent<HTMLFormElement>){
    e.preventDefault(); if(!editor)return
    const f=new FormData(e.currentTarget), get=(s:string)=>String(f.get(s)||'').trim()
    if(!get('name')||!get('category'))return
    const payload={name:get('name'),category:get('category'),price:Number(get('price')),description:get('description'),image:get('image'),modifiers:get('modifiers'),available:editor.available}
    try{
      const saved=await apiRequest<Product>(editor.id?`/api/products/${editor.id}`:'/api/products',{
        method:editor.id?'PUT':'POST',body:JSON.stringify(payload),
      })
      setProducts(list=>editor.id?list.map(item=>item.id===saved.id?saved:item):[...list,saved])
      setEditor(null);setToast('Product saved')
    }catch(error){reportError(error)}
  }
  async function setProductAvailability(product:Product){
    try{
      const updated=await apiRequest<Product>(`/api/products/${product.id}/availability`,{
        method:'PATCH',body:JSON.stringify({available:!product.available}),
      })
      setProducts(list=>list.map(item=>item.id===updated.id?updated:item))
    }catch(error){reportError(error)}
  }
  async function changePlan(name:string){
    try{
      const updated=await apiRequest<ApiSettings>('/api/subscriptions/current/plan',{
        method:'POST',body:JSON.stringify({plan:name}),
      })
      setPlan(updated.plan)
      setToast(`Plan changed to ${name} · no payment taken`)
    }catch(error){reportError(error)}
  }
  async function saveModifierGroup(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    const form=new FormData(e.currentTarget)
    const name=String(form.get('name')||'').trim()
    const options=[...new Set(String(form.get('options')||'').split('\n').map(value=>value.trim()).filter(Boolean))]
    if(!name||!options.length)return
    try{
      const existing=groupEdit?await apiRequest<{id:number;name:string;options:string[]}[]>('/api/modifier-groups'):null
      const group=existing?.find(item=>item.name===groupEdit)
      const saved=await apiRequest<{id:number;name:string;options:string[]}>(group?`/api/modifier-groups/${group.id}`:'/api/modifier-groups',{
        method:group?'PUT':'POST',body:JSON.stringify({name,options}),
      })
      setModifiers(current=>{
        const next={...current}
        if(groupEdit&&groupEdit!==name)delete next[groupEdit]
        next[saved.name]=saved.options
        return next
      })
      if(groupEdit&&groupEdit!==name)setProducts(current=>current.map(product=>product.modifiers===groupEdit?{...product,modifiers:name}:product))
      setGroupEdit(null);setToast('Modifier group saved')
    }catch(error){reportError(error)}
  }
  async function saveSettings(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    const form=new FormData(e.currentTarget)
    if(admin){
      try{
        const updated=await apiRequest<ApiPlatformSettings>('/api/platform/settings',{method:'PUT',body:JSON.stringify({
          contact:String(form.get('contact')||'').trim(),email:form.get('email')!==null,
        })})
        setSettings(current=>({...current,contact:updated.contact,email:updated.email}))
        setToast('Settings saved')
      }catch(error){reportError(error)}
      return
    }
    const payload={
      profile:String(form.get('name')||profile).trim(),
      contact:String(form.get('contact')||'').trim(),
      hours:String(form.get('hours')||''),
      branding:String(form.get('branding')||settings.branding),
      email:form.get('email')!==null,
    }
    try{
      const updated=await apiRequest<ApiSettings>('/api/workspace/settings',{method:'PUT',body:JSON.stringify(payload)})
      setProfile(updated.profile)
      setSettings({contact:updated.contact,hours:updated.hours,branding:updated.branding,email:updated.email})
      setToast('Settings saved')
    }catch(error){reportError(error)}
  }
  async function saveModuleRecord(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    const module=modules[slug]
    if(!module||!rowEdit)return
    const f=new FormData(e.currentTarget)
    const request={
      name:String(f.get('name')||'').trim(),detail:String(f.get('detail')||'').trim(),
      extra:String(f.get('extra')||'').trim(),status:String(f.get('status')||'Active'),
      ...(slug==='staff'||slug==='users'?{email:String(f.get('email')||'').trim(),...(rowEdit.index<0?{password:String(f.get('password')||'')}:{})}:{}),
    }
    if(!request.name)return
    try{
      const route=`/api/modules/${slug}${rowEdit.row.id?`/${rowEdit.row.id}`:''}`
      const updated=await apiRequest<ApiModule>(route,{method:rowEdit.row.id?'PUT':'POST',body:JSON.stringify(request)})
      setModules(current=>({...current,[slug]:updated}))
      setRowEdit(null);setToast('Record saved')
    }catch(error){reportError(error)}
  }
  const toastView=toast&&<div key={toast} role="status" className="fixed right-4 bottom-5 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-xl bg-[#273247] px-4 py-3 font-medium text-white shadow-soft motion-safe:animate-soft-enter"><Check size={18}/>{t(toast)}</div>
  if(slug==='login'||slug==='register')return <><Login key={slug} go={go} notify={setToast} register={slug==='register'} setRegister={v=>go(v?'/register':'/login')} authenticate={authenticate}/>{toastView}</>
  if(isCustomer){
    if(guestError)return <main className="mx-auto max-w-lg p-6"><Empty text={guestError}/><Button onClick={()=>go('/login')}>Back to sign in</Button></main>
    if(!guestMenu)return <main className="mx-auto max-w-lg p-6" role="status">Loading menu…</main>
    const table:Table={id:guestMenu.tableId,name:guestMenu.tableName,areaId:'guest',seats:0,status:'Available',shape:'Square',rotation:0,token:guestToken,x:0,y:0,w:0,h:0}
    if(slug==='order'&&!guestOrder)return <main className="mx-auto max-w-lg p-6" role="status">Loading order…</main>
    return <><Customer key={path} products={guestMenu.products} cart={cart} setCart={setCart} order={guestOrder??undefined} table={table} areaName={guestMenu.areaName} profile={guestMenu.profile} go={go} onSend={orderCart} modifierGroups={guestMenu.modifiers} requests={requests} sendRequest={sendService} cancelRequest={id=>void changeService(id,'CANCELLED',undefined,true)}/>{toastView}</>
  }
  if(!dataReady){
    return <main className="grid min-h-dvh place-items-center px-4"><section className={`${raised} max-w-lg p-7 text-center`} aria-live="polite">
      {loading?<p>Loading workspace…</p>:loadError?<><p role="alert" className="font-semibold text-[#963f50]">{loadError}</p><Button kind="primary" onClick={()=>{setLoadError('');setDataReady(false)}}>Retry</Button></>:<p>Preparing workspace…</p>}
    </section></main>
  }
  if(admin&&userRole!=='PlatformAdmin'){
    return <main className="grid min-h-dvh place-items-center px-4"><section className={`${raised} max-w-lg p-7 text-center`}><h1 className="text-xl font-bold">Platform administrator access required</h1><p className="my-3 text-muted">Sign in with a platform administrator account to open this workspace.</p><Button kind="primary" onClick={()=>{setAccessToken(null);setToken(null);setUserRoleState(null);setDataReady(false);go('/login')}}>Sign out</Button></section></main>
  }

  const dashboard=slug==='dashboard'||slug==='reports'
  const changeLabel=range===1?'vs. yesterday':'vs. previous period'
  const rangeControl=<label className={`${input} inline-flex w-auto items-center gap-2 !bg-panel !shadow-small`}><CalendarDays size={17} className="shrink-0 text-brand"/><span className="sr-only">Date range</span><select className="min-h-5 max-w-full font-semibold" value={range} onChange={e=>setRange(+e.target.value)}><option value={1}>Today</option><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option></select></label>
  const seller=<TopProducts products={products} orders={period} all={()=>visit('products')}/>
  const ordersLookup=<label className="relative min-w-40 flex-1 sm:max-w-xs"><Search size={17} className="pointer-events-none absolute top-3.5 left-3.5 text-muted"/><span className="sr-only">Search this view</span><input className={`${input} pl-10`} placeholder="Search…" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/></label>
  return <Localized><div className="min-h-dvh">
  {mobile&&<button aria-label="Close navigation" className="fixed inset-0 z-20 bg-[#17223765] lg:hidden" onClick={()=>setMobile(false)}/>}
  <aside className={`fixed inset-y-0 left-0 z-30 flex w-[236px] flex-col border-r border-line bg-base px-4 transition-transform duration-200 lg:translate-x-0 ${mobile?'translate-x-0':'-translate-x-full'} ${collapsed?'lg:w-[80px] lg:px-3':''}`}>
    <div className={`flex min-h-[78px] items-center gap-2.5 px-2 ${collapsed?'lg:px-1':''}`}><Mark/><div className={collapsed?'lg:hidden':''}><p className="text-[25px] leading-none font-extrabold tracking-[-0.085em]">mise<span className="text-brand">.</span></p><p className="mt-1 text-xs font-semibold text-muted">Restaurant OS</p></div><button aria-label="Close navigation" onClick={()=>setMobile(false)} className="ml-auto grid size-11 place-items-center rounded-xl hover:bg-tint lg:hidden"><X size={19}/></button></div>
    <div className={`relative ${collapsed?'lg:flex lg:justify-center':''}`}><button aria-expanded={popup==='workspace'} aria-label="Switch workspace" onClick={()=>setPopup(popup==='workspace'?'':'workspace')} className={`flex min-h-14 w-full items-center gap-2.5 rounded-[14px] bg-panel px-2.5 text-left shadow-small hover:bg-tint active:shadow-inset ${collapsed?'lg:justify-center lg:px-0':''}`}><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-tint text-brand">{admin?<ShieldCheck size={17}/>:<Store size={17}/>}</span><span className={`min-w-0 flex-1 ${collapsed?'lg:hidden':''}`}><strong className="block truncate">{admin?'Mise Platform':profile}</strong><span className="block text-xs text-muted">{admin?'Platform administration':'Restaurant workspace'}</span></span><ChevronDown size={15} className={`shrink-0 text-muted ${collapsed?'lg:hidden':''}`}/></button>
    {popup==='workspace'&&<div className="absolute top-full left-0 z-40 mt-2 grid w-[220px] gap-1 rounded-xl border border-line bg-panel p-2 shadow-soft"><Button kind="ghost" onClick={()=>go('/')}><Store size={17}/> Restaurant workspace</Button><Button kind="ghost" onClick={()=>go('/admin')}><ShieldCheck size={17}/> Platform admin</Button></div>}</div>
    <nav aria-label={admin?'Platform navigation':'Restaurant navigation'} className="mt-5 flex-1 space-y-4 overflow-auto px-0.5 py-1">{nav.map(({group,links})=><div key={group}><p className={`mb-2 px-2.5 text-xs font-bold tracking-[0.105em] text-muted ${collapsed?'lg:sr-only':''}`}>{group}</p><div className="grid gap-0.5">{links.map(([id,label,Icon])=><a key={id} href={id==='dashboard'?'/':`/${id}`} onClick={e=>{if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey){e.preventDefault();visit(id)}}} aria-current={slug===id?'page':undefined} title={label} className={`relative flex min-h-11 items-center gap-3 rounded-xl px-3 font-medium transition-colors ${collapsed?'lg:justify-center lg:px-0':''} ${slug===id?'bg-tint font-bold text-brand shadow-inset':'text-muted hover:bg-panel hover:text-ink'}`}>{slug===id&&<span className="absolute inset-y-2.5 left-0 w-[3px] rounded-r bg-brand"/>}<Icon size={18} strokeWidth={1.85} className="shrink-0"/><span className={collapsed?'lg:sr-only':''}>{label}</span>{id==='service-requests'&&pending.length>0&&<span className={`ml-auto rounded-full bg-[#f7ead5] px-1.5 py-0.5 text-xs font-bold text-[#80511c] ${collapsed?'lg:absolute lg:top-0 lg:right-0':''}`} aria-label={`${pending.length} pending requests`}>{pending.length}</span>}</a>)}</div></div>)}</nav>
    <div className="grid gap-1 border-t border-line py-3"><button onClick={()=>go(previewLink)} title="Preview QR menu" className={`flex min-h-11 items-center gap-2.5 rounded-xl px-2.5 text-left font-semibold text-brand hover:bg-tint ${collapsed?'lg:justify-center lg:px-0':''}`}><ExternalLink size={17} className="shrink-0"/><span className={collapsed?'lg:sr-only':''}>Preview QR menu</span></button><button onClick={()=>setCollapsed(!collapsed)} aria-label={collapsed?'Expand sidebar':'Collapse sidebar'} aria-expanded={!collapsed} className={`hidden min-h-11 items-center gap-2.5 rounded-xl px-2.5 text-left text-muted hover:bg-tint lg:flex ${collapsed?'justify-center px-0':''}`}><PanelLeftClose size={17} className={collapsed?'rotate-180':''}/><span className={collapsed?'sr-only':''}>Collapse sidebar</span></button></div>
  </aside>
  <div className={`min-w-0 ${collapsed?'lg:ml-[80px]':'lg:ml-[236px]'}`}>
    <header className="relative z-10 flex min-h-[72px] items-center justify-between gap-3 border-b border-line px-4 sm:px-7 xl:px-8"><div className="flex min-w-0 items-center gap-2.5"><button aria-label="Open navigation" onClick={()=>setMobile(true)} className="grid size-11 shrink-0 place-items-center rounded-xl text-muted hover:bg-tint lg:hidden"><Menu size={22}/></button><span className="hidden font-medium text-muted sm:inline">{admin?'Platform':'Workspace'}</span><ChevronRight size={14} className="hidden text-muted sm:block"/><strong className="truncate">{title}</strong></div>
    <div className="flex items-center gap-0.5 sm:gap-2"><button onClick={()=>{setQuery('');setQueryOpen(true)}} className="hidden min-h-11 w-40 items-center gap-2 rounded-xl bg-base px-3 text-left text-muted shadow-inset md:flex xl:w-[210px]"><Search size={17}/> Search workspace</button><button aria-label="Search workspace" onClick={()=>{setQuery('');setQueryOpen(true)}} className="grid size-11 shrink-0 place-items-center rounded-xl text-muted hover:bg-tint md:hidden"><Search size={19}/></button><LanguagePicker/><Button kind="ghost" title={dark?'Switch to light theme':'Switch to dark theme'} onClick={()=>setDark(!dark)}>{dark?<Sun size={19}/>:<Moon size={19}/>}</Button>
    <div className="relative"><button aria-label={!admin&&pending.length?`Notifications, ${pending.length} pending requests`:'Notifications'} aria-expanded={popup==='notifications'} onClick={()=>setPopup(popup==='notifications'?'':'notifications')} className="relative grid size-11 place-items-center rounded-xl text-muted hover:bg-tint"><Bell size={19}/>{!admin&&pending.length>0&&<span className="absolute top-0.5 right-0.5 min-w-4 rounded-full bg-[#4e60bb] px-1 text-xs font-bold text-white">{pending.length}</span>}</button>{popup==='notifications'&&<div className="absolute top-full -right-12 mt-2 w-[min(82vw,330px)] rounded-2xl border border-line bg-panel p-4 shadow-soft"><div className="flex items-center justify-between gap-2"><div><h2 className="font-bold">Notifications</h2>{!admin&&<p className="text-muted">{pending.length} pending service requests</p>}</div>{!admin&&<Button title={sound?'Mute service alerts':'Enable service alert sound'} pressed={sound} kind="ghost" onClick={toggleSound}>{sound?<Volume2 size={18}/>:<VolumeX size={18}/>}</Button>}</div>{!admin&&notifications.length>0?<div className="my-2 max-h-64 overflow-auto">{notifications.map(r=><button key={r.id} onClick={()=>go(`/service-requests/${r.id}`)} className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-2 py-2.5 text-left hover:bg-tint ${r.status==='NEW'?'bg-tint':''}`}><span><strong className="block">{tables.find(t=>t.id===r.tableId)?.name??`Table ${r.tableId}`} · {requestInfo(r.type).label}</strong><span className="text-muted">{requestTime(r.events.NEW)}</span></span><RequestBadge status={r.status}/></button>)}</div>:<p className="my-2 text-muted">You're all caught up.</p>}{!admin&&<Button kind="ghost" onClick={()=>visit('service-requests')}>Open Staff Call Center <ArrowRight size={16}/></Button>}</div>}</div>
    <span className="mx-0.5 hidden h-7 w-px bg-line sm:block"/><div className="relative"><button aria-label="Profile menu" aria-expanded={popup==='profile'} onClick={()=>setPopup(popup==='profile'?'':'profile')} className="flex min-h-11 items-center gap-2 rounded-xl text-left hover:bg-tint sm:px-1.5"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#dce4fb] font-bold text-[#45579e]">MN</span><span className="hidden xl:block"><strong className="block">Minh Nguyen</strong><span className="block text-xs text-muted">{admin?'Platform admin':'Owner'}</span></span><ChevronDown size={15} className="hidden text-muted sm:block"/></button>{popup==='profile'&&<div className="absolute top-full right-0 mt-2 grid w-48 gap-1 rounded-xl border border-line bg-panel p-2 shadow-soft"><Button kind="ghost" onClick={()=>visit(admin?'platform-settings':'settings')}><Settings size={16}/> Settings</Button><Button kind="ghost" onClick={()=>{setAccessToken(null);setToken(null);setDataReady(false);go('/login')}}><LogIn size={16}/> Sign out</Button></div>}</div></div></header>
    <main key={slug} className="mx-auto max-w-[1680px] px-4 pt-6 pb-10 sm:px-7 xl:px-8 xl:pt-7 motion-safe:animate-soft-enter">
    {dashboard&&<>
      {slug==='dashboard'?<div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><div className="mb-2.5 flex items-center gap-2 text-xs font-bold tracking-[0.14em] text-brand"><span className="size-2 rounded-full bg-[#55a889] ring-4 ring-[#55a88924]"/> LIVE OVERVIEW</div><h1 className="text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.055em]">Restaurant overview</h1><p className="mt-1.5 text-muted">Here’s what’s happening at {profile}.</p></div><div className="flex flex-wrap items-center gap-2.5"><label className={`${input} inline-flex w-auto items-center gap-2 !bg-panel !shadow-small`}><Store size={17} className="text-brand"/><span className="sr-only">Filter by branch</span><select className="font-semibold" value={branch} onChange={e=>setBranch(e.target.value)}><option>All branches</option>{modules.branches.rows.map(r=><option key={r.name}>{r.name}</option>)}</select></label>{rangeControl}</div></div>:<Section title="Reports & analytics" description={`Review sales and operations · ${dateLabel}`}><div className="flex flex-wrap gap-2.5">{rangeControl}<Button onClick={()=>exportOrders(period)}><ArrowDownToLine size={17}/> Export CSV</Button></div></Section>}
      <div className="mb-5 grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 xl:grid-cols-4 xl:gap-5">
        <Metric label="Total revenue" value={compact(revenue(period))} detail={change(revenue(period),revenue(previous))===undefined?dateLabel:changeLabel} change={change(revenue(period),revenue(previous))} icon={Wallet} tone="bg-[#e2e7fc] text-[#4e60bb]"/>
        <Metric label={range===1?"Today's orders":'Total orders'} value={String(period.length)} detail={change(period.length,previous.length)===undefined?dateLabel:changeLabel} change={change(period.length,previous.length)} icon={ShoppingBag} tone="bg-[#dcefe8] text-[#286951]"/>
        <Metric label="Average order value" value={cash(Math.round(avg(period)))} detail={change(avg(period),avg(previous))===undefined?dateLabel:changeLabel} change={change(avg(period),avg(previous))} icon={ChartNoAxesCombined} tone="bg-[#f5eadb] text-[#865320]"/>
        <Metric label="Active tables" value={`${occupied.length} / ${locationTables.length}`} detail={`${locationTables.filter(t=>t.status==='Available').length} ${t('tables available')}`} icon={Grid2X2} tone="bg-[#e9e2f6] text-[#63458a]"/>
      </div>
      {slug==='dashboard'&&<section className={`${raised} mb-5 flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5`}><div className="flex items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#f7ead5] text-[#80511c]"><BellRing size={19}/></span><div><h2 className="font-bold">{branchPending.length} pending service {branchPending.length===1?'request':'requests'}</h2><p className="text-muted">{branchPending.filter(r=>r.status==='NEW').length} new · {branchPending.filter(r=>r.status==='IN_PROGRESS').length} in progress</p></div></div><Button kind="ghost" onClick={()=>visit('service-requests')}>Staff Call Center <ArrowRight size={16}/></Button></section>}
      {slug==='reports'&&<div className="mb-5 flex flex-wrap gap-2">{['Revenue','Orders','Products','Categories','Branches','Payments'].map(t=><button key={t} aria-pressed={t===dashboardReport} onClick={()=>setDashboardReport(t)} className={`${buttonBase} ${t===dashboardReport?'bg-tint text-brand shadow-inset':soft}`}>{t}</button>)}</div>}
      {slug==='dashboard'||dashboardReport==='Revenue'?<div className="mb-5 grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]"><Revenue orders={period} range={range} mode={chart} setMode={setChart}/><StatusChart orders={period}/></div>:dashboardReport==='Orders'?<div className="mb-5"><OrdersTable orders={period.slice(0,12)} open={o=>setSelectedOrder(o.id)}/></div>:dashboardReport==='Products'?seller:<section className={`${raised} p-5`}><h2 className="text-lg font-bold">{dashboardReport} summary</h2><div className="mt-4 divide-y divide-line">{(dashboardReport==='Branches'?modules.branches.rows.map(r=>[r.name,cash(revenue(period.filter(o=>o.branch===r.name)))]):dashboardReport==='Categories'?[...new Set(products.map(p=>p.category))].map(c=>[c,cash(period.filter(o=>o.status!=='Cancelled').flatMap(o=>o.items).filter(i=>products.some(p=>p.name===i.name&&p.category===c)).reduce((n,i)=>n+i.price*i.qty,0))]):[['Order value (unreconciled)',cash(revenue(period))],['Payments collected','Not tracked in this demo']]).map(([label,value])=><div key={label} className="flex justify-between gap-2 py-3"><span>{label}</span><strong>{value}</strong></div>)}</div></section>}
      {slug==='dashboard'&&<div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]"><section className={`${raised} min-w-0 overflow-hidden`}><div className="flex flex-wrap items-start justify-between gap-2 px-5 pt-5 pb-3 sm:px-6"><div><h2 className="text-lg font-bold tracking-[-0.025em]">Recent orders</h2><p className="mt-1 text-muted">Latest activity across your restaurant</p></div><Button kind="ghost" onClick={()=>visit('orders')}>View all <ArrowRight size={16}/></Button></div><div className="px-3 pb-3"><OrdersTable orders={period.slice(0,5)} open={o=>setSelectedOrder(o.id)} compactView/></div></section>{seller}</div>}
      {slug==='dashboard'&&<footer className="mt-6 flex flex-wrap justify-between gap-2 text-muted"><span>Mise · Restaurant workspace</span><span>{dateLabel} · Demo data</span></footer>}
    </>}
    {slug==='orders'&&<><Section title="Order management" description="Find, review and update orders across your restaurant."><Button onClick={()=>exportOrders(shownOrders)}><ArrowDownToLine size={17}/> Export CSV</Button></Section><section className={`${raised} min-w-0 overflow-hidden`}><div className="flex flex-wrap gap-3 p-4">{ordersLookup}<select aria-label="Order status" value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}} className={`${input} w-auto`}><option>All statuses</option>{statuses.map(s=><option key={s}>{s}</option>)}</select><select aria-label="Branch" value={branch} onChange={e=>{setBranch(e.target.value);setPage(1)}} className={`${input} w-auto`}><option>All branches</option>{modules.branches.rows.map(r=><option key={r.name}>{r.name}</option>)}</select></div>{ordersPageError&&<p role="alert" className="px-4 pb-2 font-semibold text-[#963f50]">{ordersPageError}</p>}<OrdersTable orders={ordersPage} open={o=>setSelectedOrder(o.id)}/><div className="flex flex-wrap items-center justify-between gap-3 p-4 text-muted"><span>{ordersTotal?`${(page-1)*8+1}–${Math.min(page*8,ordersTotal)} of `:''}{ordersTotal} orders</span><div className="flex items-center gap-2"><Button title="Previous page" disabled={page===1} onClick={()=>setPage(page-1)}><ChevronLeft size={17}/></Button><span>Page {page}</span><Button title="Next page" disabled={page*8>=ordersTotal} onClick={()=>setPage(page+1)}><ChevronRight size={17}/></Button></div></div></section></>}
    {slug==='kitchen'&&<><Section title="Kitchen display" description="Today’s tickets, from received to served."><select aria-label="Kitchen branch" className={`${input} w-auto`} value={branch} onChange={e=>setBranch(e.target.value)}><option>All branches</option>{modules.branches.rows.map(r=><option key={r.name}>{r.name}</option>)}</select></Section><div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">{statuses.slice(0,4).map((s,index)=>{const list=locationOrders.filter(o=>o.status===s&&o.time>=+day());return <section key={s} className="min-w-0 rounded-2xl bg-base p-3 shadow-inset"><div className="mb-3 flex items-center justify-between px-1"><Badge value={s}/><strong>{list.length}</strong></div><div className="grid gap-3">{list.map(o=><article key={o.id} className={`${raised} p-4`}><div className="flex flex-wrap items-center justify-between gap-1"><button className="min-h-11 font-bold text-brand" onClick={()=>setSelectedOrder(o.id)}>#{o.id} · Table {o.table}</button><span className="flex items-center gap-1 text-muted"><Clock3 size={14}/>{Math.max(0,Math.floor((clock-o.time)/60000))}m</span></div><ul className="mb-3 grid gap-2">{o.items.map(i=><li key={i.key}><strong>{i.qty} × {i.name}</strong>{(i.modifier||i.note)&&<div className="text-muted">{[i.modifier,i.note].filter(Boolean).join(' · ')}</div>}</li>)}</ul>{index<3&&<Button kind="primary" onClick={()=>advance(o,statuses[index+1])}>Mark {statuses[index+1].toLowerCase()} <ArrowRight size={16}/></Button>}</article>)}{!list.length&&<Empty text="No tickets here."/>}</div></section>})}</div></>}
    {slug==='products'&&<><Section title="Menu management" description="Manage dishes, categories and guest preferences."><Button kind="primary" onClick={()=>tab==='Modifiers'?setGroupEdit(''):setEditor({id:0,name:'',category:'Main dishes',price:0,image:'',available:true,description:'',modifiers:''})}><Plus size={18}/>{tab==='Modifiers'?'New modifier group':'New product'}</Button></Section><div className="mb-5 flex flex-wrap gap-2">{['Products','Categories','Modifiers'].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{setTab(t);setSearch('')}} className={`${buttonBase} ${t===tab?'bg-tint text-brand shadow-inset':soft}`}>{t}</button>)}</div>
    {tab==='Products'?<section className={`${raised} min-w-0 overflow-hidden`}><div className="flex p-4">{ordersLookup}</div><div className="overflow-x-auto"><table className="w-full text-left"><thead className="bg-base text-muted"><tr>{['Product','Category','Price','Availability',''].map(s=><th key={s} className={headCell}>{s}</th>)}</tr></thead><tbody>{products.filter(p=>`${p.name} ${p.category}`.toLowerCase().includes(search.toLowerCase())).map(p=><tr key={p.id} className="border-b border-line last:border-0"><td className={cell}><div className="flex items-center gap-3"><Photo image={p.image} name="" className="size-11 rounded-xl"/><strong>{p.name}</strong></div></td><td className={cell}>{p.category}</td><td className={cell}>{cash(p.price)}</td><td className={cell}><button role="switch" aria-checked={p.available} aria-label={`${p.name} availability`} onClick={()=>void setProductAvailability(p)} className="flex min-h-11 items-center gap-2"><span className={`flex h-6 w-11 items-center rounded-full p-1 ${p.available?'justify-end bg-[#4e60bb]':'bg-base shadow-inset'}`}><span className={`size-4 rounded-full ${p.available?'bg-white':'bg-muted'}`}/></span>{p.available?'Available':'Hidden'}</button></td><td className={cell}><Button onClick={()=>setEditor(p)}>Edit</Button></td></tr>)}</tbody></table>{!products.some(p=>`${p.name} ${p.category}`.toLowerCase().includes(search.toLowerCase()))&&<Empty text="No products match your search."/>}</div></section>:<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{(tab==='Modifiers'?Object.entries(modifiers):[...new Set(products.map(p=>p.category))].map(c=>[c,products.filter(p=>p.category===c).map(p=>p.name)] as [string,string[]])).map(([name,list])=><article key={name} className={`${raised} p-5`}><h2 className="text-lg font-bold">{name}</h2><ul className="my-3 grid gap-2 text-muted">{list.map(s=><li key={s}>{s}</li>)}</ul>{tab==='Modifiers'&&<Button onClick={()=>setGroupEdit(name)}>Edit options</Button>}</article>)}</div>}</>}
    {slug==='tables'&&<FloorPlan layout={layout} save={persistLayout} orders={orders.map(o=>({id:o.id,table:o.table,time:o.time,status:o.status,total:total(o)}))} requests={requests} branches={[...new Set([...modules.branches.rows.map(r=>r.name),...areas.map(a=>a.branch)])]} profile={profile} go={go} openOrder={setSelectedOrder} notify={setToast}/>}
    {slug==='service-requests'&&<StaffCenter requests={requests} tables={tables} areas={areas} staff={modules.staff.rows.filter(r=>r.status==='Active').map(r=>({name:r.name,branch:r.extra}))} branch={path.includes('/table-')?'All branches':branch} selected={path.split('/')[2]} tableFilter={Number(path.match(/\/table-(\d+)$/)?.[1])||undefined} go={go} change={changeService} sound={sound} toggleSound={toggleSound}/>}
    {slug==='billing'&&<><Section title="Subscription & billing" description="Review your workspace plan and compare available options."/><section className={`${raised} mb-5 flex flex-wrap items-center justify-between gap-3 p-6`}><div><p className="font-semibold text-brand">CURRENT PLAN</p><h2 className="mt-1 text-2xl font-bold">{plan}</h2><p className="mt-1 text-muted">Demo renewal: {dates(new Date(Date.now()+30*86400000),{day:'numeric',month:'long',year:'numeric'})}</p></div><Badge value="Active"/></section><div className="grid gap-4 md:grid-cols-3">{modules.plans.rows.filter(p=>p.status==='Active').map(p=><article key={p.name} className={`${raised} grid gap-3 p-5`}><h2 className="text-xl font-bold">{p.name}</h2><strong>{p.detail}</strong><p className="text-muted">{p.extra}</p><p className="text-muted">{modules.branches.rows.length} branches and {tables.length} tables in use</p><Button disabled={plan===p.name} kind={plan===p.name?'soft':'primary'} onClick={()=>void changePlan(p.name)}>{plan===p.name?'Current plan':`Switch to ${p.name}`}</Button></article>)}</div></>}
    {(slug==='settings'||slug==='platform-settings')&&<><Section title={admin?'Platform settings':'Restaurant settings'} description="Update workspace preferences for the current session."/><form className={`${raised} grid max-w-2xl gap-4 p-5 sm:p-6`} onSubmit={saveSettings}>
    {!admin&&<Field label="Restaurant name"><input name="name" className={input} required defaultValue={profile}/></Field>}<Field label="Contact email"><input type="email" name="contact" className={input} required defaultValue={settings.contact}/></Field>{!admin&&<><Field label="Opening hours"><input name="hours" className={input} defaultValue={settings.hours}/></Field><Field label="Brand color"><input type="color" name="branding" className={`${input} max-w-24`} defaultValue={settings.branding}/></Field></>}<label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="email" className="size-5 accent-[#4e60bb]" defaultChecked={settings.email}/> Email notifications preference (no emails sent)</label><div><Button kind="primary" type="submit">Save settings</Button></div></form></>}
    {(slug==='admin'||slug==='platform-revenue')&&<><Section title={slug==='admin'?'Platform overview':'Platform revenue'} description="Monitor restaurant workspaces, order activity and subscription revenue.">{rangeControl}</Section><div className="mb-5 grid gap-4 min-[480px]:grid-cols-2 xl:grid-cols-3">{[
      ['Total restaurants',String(modules.tenants.rows.length),'Across sample workspaces',Store,'bg-[#e2e7fc] text-[#4e60bb]'],
      ['Active restaurants',String(modules.tenants.rows.filter(r=>r.status==='Active').length),'Currently active',Check,'bg-[#dcefe8] text-[#286951]'],
      ['Total users',String(modules.users.rows.length),'Sample platform accounts',Users,'bg-[#e9e2f6] text-[#63458a]'],
      ['Total orders',String(orders.filter(o=>o.time>=+day(range-1)).length),dateLabel,ShoppingBag,'bg-[#dcefe8] text-[#286951]'],
      ['Subscription revenue',cash(modules.subscriptions.rows.filter(r=>r.status==='Active').reduce((n,r)=>n+Number(modules.plans.rows.find(p=>p.name===r.detail)?.detail.replace(/\D/g,'')||0),0)),'Estimated monthly recurring',Wallet,'bg-[#e2e7fc] text-[#4e60bb]'],
    ].filter((_,i)=>slug==='admin'||i>=3).map(([label,value,detail,Icon,tone])=><Metric key={String(label)} label={String(label)} value={String(value)} detail={String(detail)} icon={Icon as typeof Wallet} tone={String(tone)}/>)}</div><div className="mb-3 font-semibold text-muted">Restaurant order revenue · activity trend</div><Revenue orders={orders} range={range} mode={chart} setMode={setChart}/></>}
    {modules[slug]&&(()=>{const mod=modules[slug], readOnly=['activity','audit'].includes(slug)||(slug==='staff'&&userRole!=='Owner'), rows=mod.rows.map((row,index)=>({row,index})).filter(({row})=>Object.values(row).join(' ').toLowerCase().includes(search.toLowerCase()));return <><Section title={mod.title} description={mod.description}>{!readOnly&&<Button kind="primary" onClick={()=>setRowEdit({index:-1,row:{name:'',detail:'',extra:'',status:slug==='support'?'Open':'Active',email:''}})}><Plus size={17}/> Add record</Button>}</Section><section className={`${raised} min-w-0 overflow-hidden`}><div className="flex p-4">{ordersLookup}</div>{rows.length?<div className="overflow-x-auto"><table className="w-full text-left"><thead className="bg-base text-muted"><tr>{[...mod.columns,'Status',...(!readOnly?['']:[])].map(t=><th className={headCell} key={t}>{t}</th>)}</tr></thead><tbody>{rows.map(({row:r,index})=><tr key={index} className="border-b border-line last:border-0"><td className={`${cell} font-bold`}>{r.name}</td><td className={cell}>{r.detail}</td><td className={cell}>{r.extra}</td><td className={cell}><Badge value={r.status}/></td>{!readOnly&&<td className={cell}><Button title={`Edit ${r.name}`} onClick={()=>setRowEdit({index,row:r})}><Ellipsis size={19}/></Button></td>}</tr>)}</tbody></table></div>:<Empty/>}</section></>})()}
    {!dashboard&&!modules[slug]&&!['orders','kitchen','products','tables','service-requests','billing','settings','platform-settings','admin','platform-revenue'].includes(slug)&&<><Section title="Page not found" description="This view isn’t in the demo workspace."/><Button onClick={()=>go('/')}>Back to overview</Button></>}
    </main>
  </div>
  {queryOpen&&<Modal title="Search workspace" close={()=>setQueryOpen(false)}><label className="block"><span className="sr-only">Search by page, product or order ID</span><input autoFocus className={input} placeholder="Try ‘Kitchen’ or ‘#1084’" value={query} onChange={e=>setQuery(e.target.value)}/></label><div className="mt-3 grid gap-1">{paths.filter(([,l])=>l.toLowerCase().includes(query.toLowerCase())).slice(0,6).map(([id,l,Icon])=><Button key={id} kind="ghost" onClick={()=>visit(id)}><Icon size={17}/> {l}</Button>)}{query.trim()&&orders.filter(o=>String(o.id).includes(query.trim().replace('#',''))).slice(0,3).map(o=><Button key={o.id} kind="ghost" onClick={()=>{setQueryOpen(false);setSelectedOrder(o.id)}}><ClipboardList size={17}/> #{o.id} · Table {o.table}</Button>)}{query.trim()&&products.filter(p=>p.name.toLowerCase().includes(query.toLowerCase())).slice(0,3).map(p=><Button key={p.id} kind="ghost" onClick={()=>{visit('products');setEditor(p)}}><Utensils size={17}/> {p.name}</Button>)}</div></Modal>}
  {openOrder&&<Modal title={`Order #${openOrder.id}`} close={()=>setSelectedOrder(null)}><div className="mb-4 flex flex-wrap items-center justify-between gap-2"><p className="text-muted">Table {openOrder.table} · {openOrder.branch} · {timeText(openOrder.time)}</p><Badge value={openOrder.status}/></div><div className="divide-y divide-line rounded-xl bg-base p-3 shadow-inset">{openOrder.items.map(i=><div key={i.key} className="flex justify-between gap-2 py-2.5"><div><strong>{i.qty} × {i.name}</strong>{(i.modifier||i.note)&&<p className="text-muted">{[i.modifier,i.note].filter(Boolean).join(' · ')}</p>}</div><strong className="whitespace-nowrap">{cash(i.qty*i.price)}</strong></div>)}</div><div className="my-4 flex justify-between font-bold"><span>Total</span>{cash(total(openOrder))}</div><label className="grid gap-2 font-medium">Update status<select value={openOrder.status} className={input} onChange={e=>advance(openOrder,e.target.value as Status)}>{statuses.map(s=><option key={s}>{s}</option>)}</select></label><div className="mt-4"><Button onClick={()=>{setSelectedOrder(null);go(`/order/${openOrder.id}`)}}><ExternalLink size={16}/> View guest tracking</Button></div></Modal>}
  {editor&&<Modal title={editor.id?'Edit product':'Create product'} close={()=>setEditor(null)}><form className="grid gap-4" onSubmit={saveProduct}><Field label="Product name"><input name="name" className={input} defaultValue={editor.name} required/></Field><div className="grid gap-3 sm:grid-cols-2"><Field label="Category"><input name="category" className={input} list="product-categories" defaultValue={editor.category} required/><datalist id="product-categories">{[...new Set(products.map(p=>p.category))].map(c=><option key={c} value={c}/>)}</datalist></Field><Field label="Price (VND)"><input type="number" name="price" className={input} min="0" defaultValue={editor.price} required/></Field></div><Field label="Description"><textarea name="description" className={input} defaultValue={editor.description}/></Field><Field label="Image URL or sample key (pho, pork, rolls, coffee)"><input name="image" className={input} defaultValue={editor.image}/></Field><Field label="Modifier group"><select name="modifiers" className={input} defaultValue={editor.modifiers}><option value="">None</option>{Object.keys(modifiers).map(m=><option key={m}>{m}</option>)}</select></Field><Button kind="primary" type="submit">Save product</Button></form></Modal>}
  {groupEdit!==null&&<Modal title={groupEdit?'Edit modifier group':'New modifier group'} close={()=>setGroupEdit(null)}><form className="grid gap-4" onSubmit={saveModifierGroup}><Field label="Group name"><input name="name" className={input} required defaultValue={groupEdit}/></Field><Field label="Options (one per line)"><textarea name="options" className={`${input} min-h-28`} required defaultValue={modifiers[groupEdit]?.join('\n')}/></Field><Button kind="primary" type="submit">Save modifier group</Button></form></Modal>}
  {rowEdit&&modules[slug]&&<Modal title={`${rowEdit.index<0?'Add':'Edit'} record`} close={()=>setRowEdit(null)}><form className="grid gap-4" onSubmit={saveModuleRecord}>{(['name','detail','extra'] as const).map((key,i)=><Field key={key} label={modules[slug].columns[i]}>{slug==='users'&&key==='detail'?<select name={key} className={input} defaultValue={rowEdit.row[key]||''} required><option value="" disabled>Select tenant</option><option value="Platform">Platform</option>{modules.tenants?.rows.map(tenant=><option key={tenant.id} value={tenant.name}>{tenant.name}</option>)}</select>:slug==='users'&&key==='extra'?<select name={key} className={input} defaultValue={rowEdit.row[key]||''} required><option value="" disabled>Select role</option>{['Owner','Manager','Chef','Server','PlatformAdmin'].map(role=><option key={role}>{role}</option>)}</select>:slug==='staff'&&key==='detail'?<select name={key} className={input} defaultValue={rowEdit.row[key]||''} required><option value="" disabled>Select role</option>{['Owner','Manager','Chef','Server'].map(role=><option key={role}>{role}</option>)}</select>:slug==='staff'&&key==='extra'?<select name={key} className={input} defaultValue={rowEdit.row[key]||''} required><option value="" disabled>Select branch</option><option>All branches</option>{modules.branches?.rows.map(branch=><option key={branch.id}>{branch.name}</option>)}</select>:<input name={key} defaultValue={rowEdit.row[key]} className={input} required/>}</Field>)}{(slug==='staff'||slug==='users')&&<Field label="Email address"><input name="email" type="email" autoComplete="email" defaultValue={rowEdit.row.email} className={input} required/></Field>}{(slug==='staff'||slug==='users')&&rowEdit.index<0&&<Field label="Initial password"><input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} className={input} required/></Field>}<Field label="Status"><select name="status" className={input} defaultValue={rowEdit.row.status}>{(slug==='support'?['Open','Resolved']:['Active','Inactive']).map(s=><option key={s}>{s}</option>)}</select></Field><Button kind="primary" type="submit">Save record</Button></form></Modal>}
  {toastView}
  </div></Localized>
}
