export const tableStatuses = ['Available', 'Occupied', 'Reserved', 'Disabled'] as const
export type TableStatus = typeof tableStatuses[number]
export const shapes = ['Square', 'Rectangle', 'Round', 'Oval', 'Long', 'Custom'] as const
export type Shape = typeof shapes[number]
export const furniture = ['Chair', 'Sofa', 'Bar counter', 'Kitchen', 'Entrance', 'Wall', 'Decoration', 'Service counter'] as const
export type Furniture = typeof furniture[number]
export type Box = {x:number;y:number;w:number;h:number}
export type Table = Box & {id:number;name:string;areaId:string;seats:number;status:TableStatus;shape:Shape;rotation:number;token:string;session?:{at:number;guests:number}}
export type Area = {id:string;name:string;branch:string}
export type FloorObject = Box & {id:string;name:string;kind:Furniture;areaId:string}
export type Layout = {tables:Table[];areas:Area[];objects:FloorObject[]}
export const WIDTH=760, HEIGHT=460, GRID=20
export const shapeSize:Record<Shape,[number,number]>={Square:[80,80],Rectangle:[120,80],Round:[80,80],Oval:[120,80],Long:[160,80],Custom:[100,80]}
export const tableTone:Record<TableStatus,{badge:string;surface:string;dot:string}> = {
  Available:{badge:'bg-[#ddf0e8] text-[#256452]',surface:'bg-[#e0efe9] text-[#265f52] border-[#b3d6c9]',dot:'bg-[#408471]'},
  Occupied:{badge:'bg-[#f7ead5] text-[#80511c]',surface:'bg-[#f6e9d9] text-[#784c23] border-[#e4c6a2]',dot:'bg-[#a46a34]'},
  Reserved:{badge:'bg-[#e3e8ff] text-[#3d509a]',surface:'bg-[#e2e8fb] text-[#3d509a] border-[#bbc8f2]',dot:'bg-[#5e72c4]'},
  Disabled:{badge:'bg-[#e1e6ee] text-[#4b586b]',surface:'bg-[#e1e6ee] text-[#4b586b] border-[#c2cad7]',dot:'bg-[#68758b]'},
}
export function seedLayout():Layout {
  const areas:Area[]=[{id:'indoor',name:'Indoor',branch:'District 1'},{id:'outdoor',name:'Outdoor',branch:'District 1'},{id:'vip',name:'VIP Room',branch:'District 1'},{id:'roof',name:'Rooftop',branch:'Thảo Điền'},{id:'private',name:'Private Room',branch:'Thảo Điền'}]
  const points:[string,number,number,Shape,TableStatus,number][]=[
    ['indoor',80,100,'Square','Available',2],['indoor',240,100,'Round','Reserved',4],['indoor',420,100,'Rectangle','Available',4],
    ['indoor',80,270,'Round','Occupied',2],['indoor',240,270,'Rectangle','Occupied',4],['indoor',440,270,'Oval','Occupied',4],['indoor',600,100,'Square','Disabled',2],
    ['outdoor',100,150,'Round','Available',4],['outdoor',290,150,'Rectangle','Occupied',4],['vip',260,180,'Long','Reserved',8],['roof',240,140,'Rectangle','Available',4],['private',280,200,'Oval','Occupied',6],
  ]
  const now=Date.now()
  return {areas,tables:points.map(([areaId,x,y,shape,status,seats],i)=>({id:i+1,name:`${i<7?'A':i<9?'B':i===9?'V':i===10?'R':'P'}${String(i+1).padStart(2,'0')}`,areaId,x,y,w:shapeSize[shape][0],h:shapeSize[shape][1],shape,rotation:0,seats,token:`saigon-${String(i+1).padStart(2,'0')}`,status,session:status==='Occupied'?{at:now-(12+i*4)*60000,guests:Math.min(seats,i%3+2)}:undefined})),
    objects:[{id:'welcome',kind:'Entrance',name:'Entrance',areaId:'indoor',x:40,y:400,w:130,h:42},{id:'bar',kind:'Bar counter',name:'Bar counter',areaId:'indoor',x:600,y:260,w:120,h:70},{id:'plant',kind:'Decoration',name:'Planter',areaId:'indoor',x:650,y:365,w:60,h:56},{id:'service',kind:'Service counter',name:'Service station',areaId:'indoor',x:350,y:25,w:180,h:42}]}
}
export const qrUrl=(table:Table)=>`${location.origin}/q/${table.token}`
export const mintToken=()=>`mise-${crypto.randomUUID()}`
export function inBounds(box:Box, gap=12) {
  return box.x>=gap&&box.y>=gap&&box.x+box.w<=WIDTH-gap&&box.y+box.h<=HEIGHT-gap
}
export function overlaps(a:Box,b:Box) {
  const gap=12
  return a.x<b.x+b.w+gap&&a.x+a.w+gap>b.x&&a.y<b.y+b.h+gap&&a.y+a.h+gap>b.y
}
