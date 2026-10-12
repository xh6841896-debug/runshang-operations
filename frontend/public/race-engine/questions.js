// Local sample questions for presentation only; not a competition question bank.
const questions=[
  {value:10,title:'一批货物有 12 箱，每箱 8 件，共有多少件？',options:['80 件','88 件','96 件','108 件'],answer:'C'},
  {value:10,title:'以下哪一种文件格式通常用于保存表格数据？',options:['CSV','MP3','JPG','WAV'],answer:'A'},
  {value:10,title:'某任务从 09:20 开始，持续 45 分钟，结束时间是？',options:['09:55','10:00','10:05','10:15'],answer:'C'},
  {value:30,title:'下列哪些操作有助于核对一份数据表？',options:['核对字段名称','检查重复记录','忽略缺失数据','复核合计数值'],answer:'ABD'},
  {value:30,title:'下列哪些属于常见的质量单位？',options:['千克','米','克','吨'],answer:'ACD'},
  {value:30,title:'关于团队协作，以下哪些做法有助于减少差错？',options:['明确分工','交接时核对信息','发现问题及时沟通','未经核实直接覆盖数据'],answer:'ABC'}
]
let current=-1,noticeTimer=0
export function nextQuestion(value=10){
  for(let step=1;step<=questions.length;step++){const index=(current+step)%questions.length;if(questions[index].value===value){current=index;break}}
  const q=questions[current],host=document.querySelector('.center>.question');host.replaceChildren();host.dataset.answer=''
  const tag=document.createElement('small');tag.className='question-tag';tag.textContent=`模拟题 · ${q.value===30?'多选':'单选'} · ${q.value} 分`
  const title=document.createElement('h3');title.textContent=q.title
  const options=document.createElement('div');options.className='question-options'
  q.options.forEach((text,i)=>{const item=document.createElement('div');item.dataset.option=String.fromCharCode(65+i);const letter=document.createElement('b');letter.textContent=item.dataset.option;const content=document.createElement('span');content.textContent=text;item.append(letter,content);options.append(item)})
  const result=document.createElement('div');result.className='answer-feedback';result.setAttribute('role','status')
  host.append(tag,title,options,result)
}
export function answerFeedback(name,correct,delta){
  const host=document.querySelector('.center>.question'),result=host.querySelector('.answer-feedback');if(!result)return
  clearTimeout(noticeTimer);host.dataset.feedback=correct?'correct':'wrong'
  result.textContent=`${correct?'✓ 答对':'× 答错'} · ${name} · ${delta===0?'0 分（免扣）':`${delta>0?'+':''}${delta} 分`}`
  result.getAnimations().forEach(a=>a.cancel())
  if(document.documentElement.dataset.motion!=='reduced')result.animate([{opacity:0,transform:'translateY(22px) scale(.94)'},{opacity:1,transform:'translateY(0) scale(1)'}],{duration:450,easing:'cubic-bezier(.16,1,.3,1)'})
  noticeTimer=setTimeout(()=>{delete host.dataset.feedback;result.textContent=''},2400)
}
export function installQuestionControls(){
  const controls=document.createElement('section');controls.className='question-controls'
  controls.innerHTML='<label>模拟题型 <select id="question-value"><option value="10">单选 · 10 分</option><option value="30">多选 · 30 分</option></select></label><button id="question-next" type="button">下一道模拟题</button><button id="question-answer" type="button">显示参考答案</button>'
  document.querySelector('.toolbar').after(controls)
  controls.querySelector('#question-next').addEventListener('click',()=>{const value=Number(controls.querySelector('select').value);nextQuestion(value);const scoreValue=document.querySelector('#summit-value')||document.querySelector('#score-value');if(scoreValue)scoreValue.value=String(value)})
  controls.querySelector('select').addEventListener('change',()=>controls.querySelector('#question-next').click())
  controls.querySelector('#question-answer').addEventListener('click',()=>{const q=questions[current];document.querySelectorAll('.question-options>div').forEach(item=>item.classList.toggle('answer-correct',q.answer.includes(item.dataset.option)));document.querySelector('.answer-feedback').textContent=`参考答案：${q.answer}`})
  nextQuestion()
}
