import { abortArchive } from './archive-sources';

/** 只处理已明确属于活动纪实的图片；扫描件识别为保留项，压缩副本不覆盖用户原件。 */
export interface PhotoMetric {signature:string;quality:number;paperLike:boolean;thumbnail:string}
/** 解码前读取有界头部，防止少量压缩字节展开成超大位图；未知格式交给人工处理。 */
export async function archiveImageDimensions(file:Blob,maximum=80_000_000){
  const bytes=new Uint8Array(await file.slice(0,1024*1024).arrayBuffer()),view=new DataView(bytes.buffer);
  let width=0,height=0;
  const ascii=(start:number,length:number)=>String.fromCharCode(...bytes.slice(start,start+length));
  if(bytes.length>=24&&view.getUint32(0)===0x89504e47&&ascii(12,4)==='IHDR'){width=view.getUint32(16);height=view.getUint32(20);}
  else if(bytes.length>=26&&ascii(0,2)==='BM'){width=Math.abs(view.getInt32(18,true));height=Math.abs(view.getInt32(22,true));}
  else if(bytes.length>=30&&ascii(0,4)==='RIFF'&&ascii(8,4)==='WEBP'){
    const kind=ascii(12,4);
    if(kind==='VP8X'){width=1+(bytes[24]!|bytes[25]!<<8|bytes[26]!<<16);height=1+(bytes[27]!|bytes[28]!<<8|bytes[29]!<<16);}
    else if(kind==='VP8 '&&ascii(23,3)==='\x9d\x01\x2a'){width=view.getUint16(26,true)&0x3fff;height=view.getUint16(28,true)&0x3fff;}
    else if(kind==='VP8L'&&bytes[20]===0x2f){width=1+(bytes[21]!|((bytes[22]!&63)<<8));height=1+((bytes[22]!>>6)|(bytes[23]!<<2)|((bytes[24]!&15)<<10));}
  }else if(bytes.length>=4&&view.getUint16(0)===0xffd8){
    let offset=2;
    while(offset+4<=bytes.length){
      if(bytes[offset++]!==0xff)break;while(bytes[offset]===0xff)offset++;
      const marker=bytes[offset++]!;if(marker===0xd9||marker===0xda)break;if(marker===0x01||(marker>=0xd0&&marker<=0xd8))continue;
      if(offset+2>bytes.length)break;const length=view.getUint16(offset);if(length<2||offset+length>bytes.length)break;
      if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)&&length>=7){height=view.getUint16(offset+3);width=view.getUint16(offset+5);break;}offset+=length;
    }
  }
  if(!width||!height||width*height>maximum)throw Error('图片尺寸无法安全识别或超过处理上限，请单独处理。');
  return {width,height};
}
async function bitmap(file:Blob,signal?:AbortSignal){
  abortArchive(signal);await archiveImageDimensions(file);abortArchive(signal);
  const image=await createImageBitmap(file,{resizeWidth:256,resizeHeight:256,resizeQuality:'high'});
  if(signal?.aborted){image.close();abortArchive(signal);}return image;
}
export async function analyzeArchivePhoto(file:File,signal?:AbortSignal):Promise<PhotoMetric>{
  const image=await bitmap(file,signal),canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;
  try{
    const context=canvas.getContext('2d',{willReadFrequently:true})!;context.drawImage(image,0,0,256,256);
    const pixels=context.getImageData(0,0,256,256).data,gray=new Float32Array(256*256);let white=0,neutral=0,energy=0;
    for(let i=0;i<gray.length;i++){const r=pixels[i*4]!,g=pixels[i*4+1]!,b=pixels[i*4+2]!;gray[i]=r*.299+g*.587+b*.114;if(r>225&&g>225&&b>225)white++;if(Math.max(r,g,b)-Math.min(r,g,b)<20)neutral++;}
    for(let y=1;y<255;y++)for(let x=1;x<255;x++){const i=y*256+x,v=4*gray[i]!-gray[i-1]!-gray[i+1]!-gray[i-256]!-gray[i+256]!;energy+=v*v;}
    let signature='';for(let y=0;y<8;y++)for(let x=0;x<8;x++)signature+=(gray[(y*32+16)*256+x*28+14]!>gray[(y*32+16)*256+(x+1)*28+14]!)?'1':'0';
    return {signature,quality:energy/64516-white/gray.length*20,paperLike:white/gray.length>.62&&neutral/gray.length>.84,thumbnail:canvas.toDataURL('image/jpeg',.5)};
  }finally{image.close();canvas.width=0;canvas.height=0;}
}
export function similarArchivePhotos(a:string,b:string){let difference=0;for(let i=0;i<Math.min(a.length,b.length);i++)if(a[i]!==b[i])difference++;return a.length===b.length&&difference<=8;}
export async function compressArchivePhoto(file:File,signal?:AbortSignal):Promise<File>{
  abortArchive(signal);await archiveImageDimensions(file);abortArchive(signal);const image=await createImageBitmap(file);
  try{
    abortArchive(signal);
    if(image.width*image.height>80_000_000)throw Error('原图像素超过本机安全处理范围，请单独缩图后导入。');
    const ratio=Math.min(1,1920/Math.max(image.width,image.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.width*ratio));canvas.height=Math.max(1,Math.round(image.height*ratio));
    try{const context=canvas.getContext('2d')!;context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(Error('照片压缩失败。')),'image/jpeg',.82));abortArchive(signal);return new File([blob],file.name.replace(/\.[^.]+$/,'.jpg'),{type:'image/jpeg',lastModified:0});}finally{canvas.width=0;canvas.height=0;}
  }finally{image.close();}
}
