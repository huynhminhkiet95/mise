import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { ClipboardList, UtensilsCrossed, X } from 'lucide-react'
import { useLanguage } from './language'

export const raised='rounded-[22px] bg-panel shadow-soft'
export const input='min-h-11 w-full rounded-xl bg-base px-3.5 py-2.5 text-ink shadow-inset placeholder:text-muted focus-visible:outline-brand'
export const buttonBase='inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3.5 font-semibold transition duration-200 enabled:motion-safe:active:scale-[0.97] active:shadow-inset focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50'
export const primary='bg-[#4e60bb] text-white shadow-small hover:bg-[#4153af] active:shadow-none'
export const soft='bg-panel text-ink shadow-small hover:bg-tint'
export function Button({children,onClick,kind='soft',title,disabled=false,type='button',pressed}:{children:ReactNode;onClick?:()=>void;kind?:'soft'|'primary'|'ghost';title?:string;disabled?:boolean;type?:'button'|'submit';pressed?:boolean}) {
  const {t}=useLanguage(), label=title?t(title):undefined
  return <button type={type} onClick={onClick} disabled={disabled} title={label} aria-label={label} aria-pressed={pressed} className={`${buttonBase} ${kind==='primary'?primary:pressed?'bg-tint text-brand shadow-inset':kind==='ghost'?'text-muted hover:bg-tint':soft} ${title?'min-w-11 px-2.5':''}`}>{typeof children==='string'?t(children):children}</button>
}
export function Mark(){return <span className="grid size-10 shrink-0 place-items-center rounded-[13px] bg-gradient-to-br from-[#7183e5] to-[#4e60bb] text-white shadow-small"><UtensilsCrossed size={21} strokeWidth={2.25}/></span>}
export function Modal({title,close,children,wide=false}:{title:string;close:()=>void;children:ReactNode;wide?:boolean}) {
  const ref=useRef<HTMLDialogElement>(null), id=useId()
  const {t}=useLanguage()
  useEffect(()=>{const dialog=ref.current,previous=document.activeElement;dialog?.showModal();return()=>{dialog?.close();if(previous instanceof HTMLElement&&previous.isConnected)previous.focus()}},[])
  return <dialog ref={ref} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===e.currentTarget)close()}} aria-labelledby={id} className={`m-auto max-h-[88dvh] ${wide?'w-[min(94vw,860px)]':'w-[min(94vw,560px)]'} overflow-auto rounded-3xl bg-panel p-0 text-ink shadow-soft open:motion-safe:animate-soft-enter`}><div className="p-5 sm:p-7"><div className="mb-5 flex items-center justify-between gap-2"><h2 id={id} className="text-xl font-bold">{t(title)}</h2><Button kind="ghost" title="Close dialog" onClick={close}><X size={20}/></Button></div>{children}</div></dialog>
}
export function Field({label,children}:{label:string;children:ReactNode}){const {t}=useLanguage();return <label className="grid gap-2 font-medium">{t(label)}{children}</label>}
export function Empty({text='Nothing matches these filters.'}:{text?:string}){const {t}=useLanguage();return <div className="grid min-h-32 place-content-center justify-items-center gap-2 p-4 text-center text-muted"><ClipboardList size={23}/><p>{t(text)}</p></div>}
export function Section({title,description,children}:{title:string;description:string;children?:ReactNode}) {const {t}=useLanguage();return <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-[clamp(1.75rem,3vw,2.25rem)] font-bold tracking-[-0.05em]">{t(title)}</h1><p className="mt-1.5 leading-6 text-muted">{t(description)}</p></div>{children}</div>}
