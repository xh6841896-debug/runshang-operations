/** 仅通过已授权 API 创建标注为“试用”的虚构资料；保存进度，重跑不重复创建已成功的对象。 */
const { request } = require('../frontend/node_modules/@playwright/test');
const fs=require('node:fs'), path=require('node:path');
const root=path.resolve(__dirname,'../.tools/trial'), journal=path.join(root,'sample-data.json');
const state=fs.existsSync(journal)?JSON.parse(fs.readFileSync(journal,'utf8')):{};
const reason='本机试用虚构样例，不用于真实业务';
(async()=>{
  const api=await request.newContext({baseURL:'http://127.0.0.1:5173/api/v1',storageState:path.join(root,'browser-session.json')});
  try {
    const csrf=(await (await api.get('http://127.0.0.1:5173/api/v1/auth/csrf')).json()).data;
    async function call(route,data,method='POST') {
      const response=await api.fetch('http://127.0.0.1:5173/api/v1'+route,{method,headers:{[csrf.headerName]:csrf.token},...(data?{data}:{})});
      const body=await response.json(); if(!response.ok()) throw Error(`${route}: ${response.status()} ${body.message}`); return body.data;
    }
    async function once(key,route,data){ if(!state[key]) { state[key]=await call(route,data); fs.writeFileSync(journal,JSON.stringify(state,null,2)); } return state[key]; }
    const me=await call('/auth/me',null,'GET');
    const type=await once('type','/admin/project-templates/types',{code:'TRIAL_SAMPLE',name:'试用示例项目',description:reason,status:'ACTIVE',sortOrder:90,revision:0,reason});
    const template=await once('template','/admin/project-templates/templates',{typeId:type,code:'TRIAL_ACTIVITY',name:'试用：活动与企业服务',description:reason,status:'ACTIVE',revision:0,reason,definition:{modules:['activities','lecturers','roster','attendance','evaluation','enterpriseService'],stages:[{code:'PREPARE',name:'筹备与执行',description:'试用计划'}],milestones:[],tasks:[{name:'核对活动准备',stageCode:'PREPARE',description:'试用任务'}],indicators:[{name:'服务企业数',unit:'家',target:10,calculation:'按当前项目关联企业去重'}],materials:[{name:'试用活动方案',required:true,description:'试用材料清单',directoryName:'项目方案'}],executionTypes:[{name:'走访',description:'试用事项',fields:['location','result'],materials:[]}],confirmationRole:'SYSTEM_ADMIN',evaluationQuestions:[{code:'SAT',title:'整体满意度',type:'SCORE',required:true,options:[]},{code:'TOPIC',title:'关注内容',type:'SINGLE',required:false,options:['政策','实务']} ]}});
    const version=await once('version',`/admin/project-templates/templates/${template}/publish`,{revision:0,reason});
    const project=await once('project','/projects',{typeId:type,templateVersionId:version,reason,details:{name:'试用：企业能力提升项目',departmentId:me.departmentId,managerId:me.id,serviceUnit:'试用委托单位',region:'示例地区',targetAudience:'虚构企业代表',objective:'体验立项、活动、名单、签到、评价和归档',startDate:'2026-09-01',endDate:'2026-12-31'}});
    let detail=await call(`/projects/${project}`,null,'GET');
    if(detail.status==='DRAFT') { await call(`/projects/${project}/transition`,{action:'SUBMIT',revision:detail.revision,confirmerId:me.id,reason}); detail=await call(`/projects/${project}`,null,'GET'); }
    if(detail.status==='PENDING_CONFIRMATION') await call(`/projects/${project}/transition`,{action:'CONFIRM',revision:detail.revision,reason});
    const profile={contact:'试用联系人',phone:'',address:'示例地址',industry:'示例行业',businessStatus:'试用',expertise:'试用课程',organization:'试用机构',resourceType:'个人',capacity:50,facilities:'投影、座椅',logistics:'试用交通说明',notes:reason};
    const enterprise=await once('enterprise','/resources',{kind:'ENTERPRISE',name:'试用示例企业',region:'示例地区',creditCode:'',profile,status:'ACTIVE',revision:0,duplicateReviewed:true,reason});
    const lecturer=await once('lecturer','/resources',{kind:'LECTURER',name:'试用讲师',region:'示例地区',creditCode:'',profile,status:'ACTIVE',revision:0,duplicateReviewed:false,reason});
    const activity=await once('activity',`/projects/${project}/activities`,{name:'试用：专题培训',kind:'TRAINING',startsAt:'2026-10-10T09:00:00+08:00',endsAt:'2026-10-10T17:00:00+08:00',region:'示例地区',capacity:30,rosterDeadline:'2026-10-09T18:00:00+08:00',venueId:null,venueDetails:'试用会议室',logistics:'试用保障说明',meetingUrl:'',revision:0,reason});
    await once('agenda',`/projects/${project}/activities/${activity}/agenda`,{name:'试用课程',kind:'COURSE',sortOrder:1,startsAt:'2026-10-10T09:30:00+08:00',endsAt:'2026-10-10T11:30:00+08:00',lecturerId:lecturer,description:reason,revision:0,conflictAcknowledged:true,reason});
    const person=await once('person',`/projects/${project}/activities/${activity}/roster`,{name:'试用参训人',phone:'',enterpriseId:enterprise,enterpriseName:'',position:'试用职务',source:'内部邀请',revision:0,duplicateAcknowledged:false,reason});
    const roster=await call(`/projects/${project}/activities/${activity}/roster`,null,'GET');
    const current=roster.items.find(r=>r.id===person);
    if(current.status==='PENDING') await call(`/projects/${project}/activities/${activity}/roster/${person}/state`,{status:'FORMAL',revision:current.revision,result:'',reason});
    const node=await once('node',`/projects/${project}/activities/${activity}/attendance`,{name:'入场签到',occursAt:'2026-10-10T09:00:00+08:00',reason});
    if(!state.marked){await call(`/projects/${project}/activities/${activity}/attendance/${node}`,{rosterIds:[person],status:'PRESENT',confirmed:true,reason});state.marked=true;fs.writeFileSync(journal,JSON.stringify(state,null,2));}
    const survey=await once('survey',`/projects/${project}/activities/${activity}/surveys`,{name:'试用活动评价',targetKind:'ACTIVITY',agendaId:null,questions:[{code:'SAT',title:'整体满意度',type:'SCORE',required:true,options:[]},{code:'TOPIC',title:'关注内容',type:'SINGLE',required:false,options:['政策','实务']}],enabled:true,revision:0,reason});
    await once('response',`/projects/${project}/activities/${activity}/surveys/${survey}/responses`,{respondentName:'',phone:'',rosterId:null,answers:{SAT:5,TOPIC:'实务'},duplicateAcknowledged:false,reason});
    // 真实调用统计、风险、签到和评价读取接口，避免只验证能写不能读。
    for(const route of ['/projects/reports',`/projects/${project}/execution-overview`,`/projects/${project}/activities/${activity}/attendance/${node}/records`,`/projects/${project}/activities/${activity}/surveys/${survey}/responses`]) await call(route,null,'GET');
    console.log('Trial sample and core API checks succeeded. Project: '+project);
  } finally {await api.dispose();}
})().catch(error=>{console.error(error.message);process.exitCode=1;});
