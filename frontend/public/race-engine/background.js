/** A single native-resolution blue light field. No source image, tiling, or stretched texture. */
export function drawPanorama(canvas){
  const g=canvas.getContext('2d'),W=4608,H=1152
  const base=g.createLinearGradient(0,0,0,H);base.addColorStop(0,'#08182f');base.addColorStop(.42,'#0b2c58');base.addColorStop(.78,'#124579');base.addColorStop(1,'#073359');g.fillStyle=base;g.fillRect(0,0,W,H)
  const haze=g.createRadialGradient(2430,960,30,2430,960,2300);haze.addColorStop(0,'#2869b04a');haze.addColorStop(.5,'#2653a320');haze.addColorStop(1,'#19438600');g.fillStyle=haze;g.fillRect(0,0,W,H)
  // A continuous blue harbor city, drawn once in world coordinates across all three screens.
  // Three depth planes preserve the names' contrast without flattening the skyline.
  const noise=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x)}
  for(let layer=0;layer<3;layer++){
    let x=-45,index=0;const ground=1034+layer*11
    while(x<W+80){
      const seed=index+layer*131,w=24+noise(seed+3)*(layer===0?40:73),height=65+noise(seed+9)*(layer===0?355:layer===1?265:160),y=ground-height
      const glass=g.createLinearGradient(x,y,x+w,ground)
      glass.addColorStop(0,layer===0?'#6395d51f':layer===1?'#55a9d933':'#499dd43b');glass.addColorStop(1,'#1639630d')
      g.fillStyle=glass;g.fillRect(x,y,w,height)
      g.strokeStyle=layer===0?'#95b6ed24':layer===1?'#8dcce64d':'#8de2f059';g.lineWidth=.8
      g.beginPath();g.moveTo(x,ground);g.lineTo(x,y);g.lineTo(x+w,y);g.lineTo(x+w,ground);g.stroke()
      if(index%6===0){g.beginPath();g.moveTo(x+w*.3,y);g.lineTo(x+w*.3,y-18);g.lineTo(x+w*.68,y-18);g.lineTo(x+w*.68,y);g.stroke()}
      if(layer>0)for(let wy=y+16;wy<ground-12;wy+=17)for(let wx=x+9;wx<x+w-6;wx+=13){if(noise(wx+wy)>.62){g.fillStyle=layer===1?'#a9def228':'#b6f1f437';g.fillRect(wx,wy,3,5)}}
      if(index%5===0&&layer===1){g.fillStyle='#b4eaff35';g.fillRect(x+w*.65,y+5,1,height-5)}
      x+=w+9+noise(seed+21)*24;index++
    }
  }
  // A restrained bridge and port crane silhouette near the low horizon, not over the question.
  g.strokeStyle='#91d6ef55';g.lineWidth=1.4
  g.beginPath();g.moveTo(1320,1020);g.bezierCurveTo(1660,1030,1730,974,2040,1020);g.bezierCurveTo(2290,1035,2600,994,3050,1020);g.stroke()
  for(const tower of [1610,1870,2770]){g.beginPath();g.moveTo(tower,1038);g.lineTo(tower,898);g.lineTo(tower+9,898);g.lineTo(tower+9,1038);g.moveTo(tower-120,1018);g.lineTo(tower+4,901);g.lineTo(tower+140,1018);g.stroke()}
  for(const x of [1330,3190]){g.strokeStyle='#96d9f03d';g.beginPath();g.moveTo(x,1035);g.lineTo(x,955);g.lineTo(x+140,934);g.moveTo(x,957);g.lineTo(x+68,919);g.lineTo(x+140,934);g.moveTo(x+115,939);g.lineTo(x+115,985);g.stroke()}
  const cityMist=g.createLinearGradient(0,810,0,1110);cityMist.addColorStop(0,'#2675b300');cityMist.addColorStop(.7,'#3689be0f');cityMist.addColorStop(1,'#358aaa3b');g.fillStyle=cityMist;g.fillRect(0,810,W,300)
  // Broad continuous architectural folds, kept away from the ranking's reading plane.
  for(let i=0;i<4;i++){
    const fill=g.createLinearGradient(0,850+i*40,W,1100);fill.addColorStop(0,'#2979ae00');fill.addColorStop(.33,'#378cb51b');fill.addColorStop(.72,'#42a8c123');fill.addColorStop(1,'#317fa608')
    g.beginPath();g.moveTo(-220,1125+i*60);g.bezierCurveTo(550,790+i*54,1980,1190+i*20,4820,880+i*70);g.lineTo(4820,1320);g.lineTo(-220,1320);g.closePath();g.fillStyle=fill;g.fill()
    g.beginPath();g.moveTo(-220,1125+i*60);g.bezierCurveTo(550,790+i*54,1980,1190+i*20,4820,880+i*70);g.strokeStyle=i===1?'#80c9e440':'#69b6da22';g.lineWidth=i===1?1.5:1;g.stroke()
  }
  // One long, low horizon, with no center flare and no panel seams.
  const horizon=g.createLinearGradient(0,1055,0,1152);horizon.addColorStop(0,'#57b7d700');horizon.addColorStop(.65,'#4fa7d422');horizon.addColorStop(.86,'#9bd9ed35');horizon.addColorStop(1,'#326c9933');g.fillStyle=horizon;g.fillRect(0,1055,W,97)
  for(let i=0;i<7;i++){g.beginPath();g.moveTo(0,1090+i*9);g.bezierCurveTo(1120,1068+i*11,3280,1140+i*6,W,1080+i*10);g.strokeStyle=i===3?'#a4d9ed3b':'#75b8d719';g.lineWidth=i===3?1.2:.6;g.stroke()}
  // Deterministic pin lights, sparse and dim: ornament never becomes a starfield.
  for(let i=0;i<58;i++){const x=((i*997+197)%4590)+9,y=28+(i*137%1060);const a=i%4===0?.16:.07;g.fillStyle=`rgba(174,222,247,${a})`;g.fillRect(x,y,i%4===0?2:1,1)}
  const vignette=g.createLinearGradient(0,0,W,0);vignette.addColorStop(0,'#02152e3d');vignette.addColorStop(.27,'#03172b08');vignette.addColorStop(.5,'#061e3a16');vignette.addColorStop(.73,'#03172b08');vignette.addColorStop(1,'#02152e3d');g.fillStyle=vignette;g.fillRect(0,0,W,H)
}
