// Only RGB pixels cross the network. Never use input as an image URL.
function check(value){if(!value)throw Error('Invalid practice thumbnail')}
function dimensions(bytes){
  const view=new DataView(bytes)
  if(view.getUint32(0)===0x89504e47&&view.getUint32(4)===0x0d0a1a0a&&
    view.getUint32(8)===13&&view.getUint32(12)===0x49484452)
    return [view.getUint32(16),view.getUint32(20),'image/png']
  check(view.getUint16(0)===0xffd8)
  let offset=2
  while(offset<bytes.byteLength){
    check(view.getUint8(offset++)===255)
    const marker=view.getUint8(offset++),size=view.getUint16(offset)
    check(size>=2&&offset+size<=bytes.byteLength&&marker!==0xda)
    if([0xc0,0xc1,0xc2].includes(marker)){
      check(size>=8)
      return [view.getUint16(offset+5),view.getUint16(offset+3),'image/jpeg']
    }
    offset+=size
  }
  throw Error('Missing dimensions')
}
export async function thumbnail(file){
  check(file.size>0&&file.size<=4194304)
  const bytes=await file.arrayBuffer()
  const [w,h,type]=dimensions(bytes)
  check(file.type===type&&w>0&&h>0&&w<=8192&&h<=8192&&w*h<=16000000)
  const image=await createImageBitmap(new Blob([bytes],{type}))
  try{
    check(image.width*image.height===w*h)
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=128
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#ffffff'
    ctx.fillRect(0,0,128,128)
    const scale=128/Math.max(w,h),width=image.width*scale,height=image.height*scale
    ctx.drawImage(image,(128-width)/2,(128-height)/2,width,height)
    const rgba=ctx.getImageData(0,0,128,128).data
    let rgb=''
    for(let i=0;i<rgba.length;i+=4)rgb+=String.fromCharCode(rgba[i],rgba[i+1],rgba[i+2])
    return btoa(rgb)
  }finally{image.close()}
}
export function paint(canvas,value){
  check(typeof value==='string'&&value.length===65536&&!/[^A-Za-z0-9+/]/.test(value))
  const rgb=atob(value)
  canvas.width=canvas.height=128
  const ctx=canvas.getContext('2d'),frame=ctx.createImageData(128,128)
  for(let i=0,j=0;i<frame.data.length;i+=4){
    for(let k=0;k<3;k++)frame.data[i+k]=rgb.charCodeAt(j++)
    frame.data[i+3]=255
  }
  ctx.putImageData(frame,0,0)
}
