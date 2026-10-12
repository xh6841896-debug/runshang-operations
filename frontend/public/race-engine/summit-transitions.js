const clamp=x=>Math.max(0,Math.min(1,x))
const ease=x=>{x=clamp(x);return x*x*x*(x*(x*6-15)+10)}

export function captureFinalists(wall){
  if(document.documentElement.dataset.result!=='done'||document.documentElement.dataset.round==='3')return []
  const bounds=wall.getBoundingClientRect(),scale=bounds.width/4608
  return [...wall.querySelectorAll('.side .runner.qualified')].map(card=>{
    const r=card.getBoundingClientRect()
    const no=Number(card.dataset.team),score=Number(card.dataset.score)
    const fields=['.team-id','.team-name','.odometer'].map(selector=>{
      const el=card.querySelector(selector),b=el.getBoundingClientRect()
      return {x:(b.left-r.left)/scale+12,y:(b.top-r.top)/scale+22,w:b.width/scale,h:b.height/scale,font:parseFloat(getComputedStyle(el).fontSize)}
    })
    return {no,name:card.querySelector('.team-name').textContent,fields,side:card.closest('.left')?'left':'right',x:(r.left-bounds.left)/scale-12,y:(r.top-bounds.top)/scale-22,w:r.width/scale+12,h:r.height/scale+44,score}
  })
}

export function flyFinalists(wall,sources,onComplete){
  const root=document.documentElement,layers=new Map()
  for(const side of wall.querySelectorAll(':scope>.side')){
    const layer=document.createElement('div');layer.className='summit-handoff';layer.setAttribute('aria-hidden','true');side.append(layer)
    layers.set(side.classList.contains('left')?'left':'right',{layer,offset:side.offsetLeft})
  }
  root.dataset.summitEntering='true'
  root.style.setProperty('--handoff-reveal','0')
  root.style.setProperty('--stage-reveal','0')
  const bounds=wall.getBoundingClientRect(),scale=bounds.width/4608,flights=[]
  for(const source of sources){const side=source.side,{layer,offset}=layers.get(side)
    const target=wall.querySelector(`.${side} .summit-runner[data-team="${source.no}"]`),r=target.getBoundingClientRect(),targetStyle=getComputedStyle(target)
    const ghost=document.createElement('article');ghost.className='summit-transfer-card summit-flight';ghost.dataset.team=source.no;ghost.dataset.destination=side
    const number=document.createElement('span');number.className='summit-transfer-number';number.textContent=String(source.no).padStart(2,'0')
    const name=document.createElement('strong');name.textContent=source.name
    const score=document.createElement('b');score.className='summit-transfer-score';score.textContent=source.score
    const targetUnit=target.querySelector('.summit-unit'),unit=targetUnit.cloneNode(true);unit.style.opacity='0';unit.style.color=getComputedStyle(targetUnit).color
    ghost.append(number,name,score,unit)
    ghost.style.color=targetStyle.color
    layer.append(ghost)
    const fields=['.summit-number','strong','.summit-score'].map((selector,index)=>{
      const el=target.querySelector(selector),b=el.getBoundingClientRect(),style=getComputedStyle(el)
      const padding=selector==='strong'?12:0
      const copy=ghost.children[index]
      for(const property of ['fontFamily','fontWeight','lineHeight','letterSpacing','color','textShadow'])copy.style[property]=style[property]
      if(selector==='.summit-number')for(const property of ['border','borderRadius','background','boxShadow'])copy.style[property]=style[property]
      return {x:(b.left-r.left)/scale-parseFloat(targetStyle.borderLeftWidth)+padding,y:(b.top-r.top)/scale-parseFloat(targetStyle.borderTopWidth),w:b.width/scale-padding*2,h:b.height/scale,font:parseFloat(style.fontSize)}
    })
    const u=targetUnit.getBoundingClientRect()
    unit.style.left=`${(u.left-r.left)/scale-parseFloat(targetStyle.borderLeftWidth)}px`;unit.style.top=`${(u.top-r.top)/scale-parseFloat(targetStyle.borderTopWidth)}px`;unit.style.margin='0';unit.style.width=`${u.width/scale}px`;unit.style.height=`${u.height/scale}px`
    flights.push({...source,x:source.x-offset,ghost,unit,elements:[number,name,score],targetFields:fields,tx:(r.left-bounds.left)/scale-offset,ty:(r.top-bounds.top)/scale,tw:r.width/scale,th:r.height/scale})
  }
  let raf=0,elapsed=0,last=performance.now(),stopped=false
  const clean=()=>{cancelAnimationFrame(raf);layers.forEach(({layer})=>layer.remove());delete root.dataset.summitEntering}
  function frame(now){
    if(stopped)return
    if(!document.hidden)elapsed+=Math.min(60,now-last);last=now
    const p=clamp(elapsed/1300),shrink=ease(p/.18),travel=ease((p-.18)/.61),expand=ease((p-.79)/.17)
    root.style.setProperty('--stage-reveal',ease((p-.18)/.42))
    for(const f of flights){
      const w=f.w+(128-f.w)*shrink+(f.tw-128)*expand,h=f.h+(64-f.h)*shrink+(f.th-64)*expand
      const sx=f.x+(f.w-128)*shrink/2,tx=f.tx+(f.tw-128)*(1-expand)/2
      const x=sx+(tx-sx)*travel,y=f.y+(f.ty-f.y)*travel
      f.ghost.style.width=`${w}px`;f.ghost.style.height=`${h}px`
      f.ghost.style.transform=`translate3d(${x}px,${y}px,0)`;f.unit.style.opacity=String(ease((expand-.75)/.25))
      const compact=[{x:7,y:6,w:22,h:20,font:12},{x:31,y:6,w:90,h:24,font:18},{x:7,y:31,w:114,h:28,font:24}]
      f.elements.forEach((el,i)=>{
        const a=f.fields[i],b=compact[i],c=f.targetFields[i],mix=key=>a[key]+(b[key]-a[key])*shrink+(c[key]-b[key])*expand
        el.style.left=`${mix('x')}px`;el.style.top=`${mix('y')}px`;el.style.width=`${mix('w')}px`;el.style.height=`${mix('h')}px`;el.style.fontSize=`${mix('font')}px`
        el.style.justifyContent=i===0||expand>.5?'center':'flex-start'
      })
      f.elements[2].textContent=String(Math.round(f.score*(1-ease((p-.18)/.5))))
    }
    if(p<1)raf=requestAnimationFrame(frame);else{clean();onComplete()}
  }
  frame(last)
  return ()=>{stopped=true;clean()}
}

export function crownFinale(wall){
  const canvas=document.createElement('canvas');canvas.className='summit-finale-fx';canvas.width=2304;canvas.height=576;canvas.setAttribute('aria-hidden','true');wall.append(canvas)
  const g=canvas.getContext('2d');if(!g){canvas.remove();return ()=>{}}
  let raf=0,elapsed=0,last=performance.now(),stopped=false
  function frame(now){
    if(stopped)return
    if(!document.hidden)elapsed+=Math.min(60,now-last);last=now
    const t=elapsed/1000,fade=1-ease((t-6)/2.5),W=2304,H=576
    g.clearRect(0,0,W,H);g.globalCompositeOperation='source-over'
    g.fillStyle=`rgba(0,5,15,${(1-ease((t-1)/2))*.5})`;g.fillRect(0,0,W,H)
    g.globalCompositeOperation='lighter'
    const light=g.createRadialGradient(W/2,240,0,W/2,240,800)
    light.addColorStop(0,`rgba(255,209,106,${Math.sin(clamp(t/8.5)*Math.PI)*.23})`);light.addColorStop(1,'transparent');g.fillStyle=light;g.fillRect(0,0,W,H)
    for(let i=0;i<18;i++){
      const side=i%2?-1:1,p=ease(t/2.4),y=90+(i%9)*51
      const glow=g.createLinearGradient(W/2+side*1100,0,W/2,0);glow.addColorStop(0,'transparent');glow.addColorStop(1,`rgba(255,225,156,${fade*.5})`)
      g.strokeStyle=glow;g.lineWidth=1+(i%3);g.beginPath();g.moveTo(W/2+side*(1150-p*700),y);g.quadraticCurveTo(W/2+side*400,500-y*.4,W/2,210);g.stroke()
    }
    if(t>1.3){
      const p=(t-1.3)/3.8
      for(let j=0;j<4;j++){
        const r=Math.max(0,p*1300-j*80);g.strokeStyle=`rgba(255,229,169,${Math.max(0,1-p)*.6})`;g.lineWidth=2.5-j*.4;g.beginPath();g.ellipse(W/2,230,r,r*.38,0,0,Math.PI*2);g.stroke()
      }
    }
    for(let i=0;i<650;i++){
      const a=i*2.39996,r=(20+(i*43)%1050)*ease((t-1)/2.3),drift=Math.max(0,t-3)*((i%7)+8)
      const x=W/2+Math.cos(a)*r,y=230+Math.sin(a)*r*.36+drift
      g.fillStyle=`rgba(255,${185+i%60},100,${fade*(.2+(i%5)*.1)})`
      g.fillRect(x,y,1+i%3,3+i%5)
    }
    if(t<8.5)raf=requestAnimationFrame(frame);else canvas.remove()
  }
  raf=requestAnimationFrame(frame)
  return ()=>{stopped=true;cancelAnimationFrame(raf);canvas.remove()}
}
