// 同页播放器复用固定的公开原影片，避免两侧及预备播放器重复下载；仅驻留内存，不持久化业务或签名数据。
const files={race:'./assets/cinematic/race.mp4','finale-loop':'./assets/cinematic/finale-loop.mp4','awards-backdrop':'./assets/cinematic/awards-backdrop.mp4'}
const pending=new Map(),urls=new Map()
export function prepareMedia(){
  return Promise.all(Object.keys(files).map(name=>{
    if(!pending.has(name)){
      const request=fetch(new URL(files[name],import.meta.url),{cache:'force-cache'}).then(async response=>{
        if(!response.ok)throw new Error('原版影片加载失败')
        urls.set(name,URL.createObjectURL(await response.blob()))
      }).catch(error=>{pending.delete(name);throw error})
      pending.set(name,request)
    }
    return pending.get(name)
  }))
}
export function mediaUrl(name){return urls.get(name)||files[name]}
