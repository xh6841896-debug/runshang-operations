import { DRACOLoader } from "./draco-loader-local.js";
import { createRouteBand, createRouteSpine, mascotFoot, createTerrainMinimap, stageGroundSampler, drawSummitHundred, SUMMIT_RETURN_END, summitPhase, actionFrame, makeSummitFlag, drawSummitBeam, drawPlantImpact, drawReturnedMascot } from "./summit-visuals-local.js";
// 山体和预览入口共用同一份赛道基类，避免导入旧入口后重复挂载页面。
import{e as _,c as K,T as q,a as Ze,S as $e,p as Re,P as et}from"./index-animation-local.js";import{T as tt,a as le,b as Ge,L as nt,c as Y,F as ve,M as P,V as Ue,C,d as H,S as F,e as st,P as it,D as ue,I as rt,f as N,Q as Be,g as te,h as Me,B as Ke,O as je,i as ot,j as at,k as Z,l as ct,m as Ve,N as lt,n as ut,o as ht,p as he,q as ze,R as fe,r as ft,s as dt,t as pt,u as se,v as mt,w as Xe,x as gt,y as v,z as Tt,A as xt,E as $,G as wt,H as Rt,J as Mt,K as At,U as ee,W as We,X as Et,Y as yt,Z as St,_ as bt,$ as _t,a0 as Lt,a1 as Ye,a2 as It,a3 as Ae,a4 as Ee,a5 as ye,a6 as Se,a7 as be,a8 as Nt,a9 as Ot,aa as Ct,ab as kt,ac as Pt,ad as Ft,ae as Ht,af as Dt,ag as Gt,ai as Q,aj as z,ak as X,al as Ut,am as Bt}from"./three.module-BlCLdoYv.js";import"./preload-helper-CFmbVrGY.js";function _e(l,e){if(e===tt)return console.warn("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Geometry already defined as triangles."),l;if(e===le||e===Ge){let t=l.getIndex();if(t===null){const i=[],r=l.getAttribute("position");if(r!==void 0){for(let a=0;a<r.count;a++)i.push(a);l.setIndex(i),t=l.getIndex()}else return console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Undefined position attribute. Processing not possible."),l}const s=t.count-2,n=[];if(e===le)for(let i=1;i<=s;i++)n.push(t.getX(0)),n.push(t.getX(i)),n.push(t.getX(i+1));else for(let i=0;i<s;i++)i%2===0?(n.push(t.getX(i)),n.push(t.getX(i+1)),n.push(t.getX(i+2))):(n.push(t.getX(i+2)),n.push(t.getX(i+1)),n.push(t.getX(i)));return n.length/3!==s&&console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unable to generate correct amount of triangles."),l.setIndex(n),l.clearGroups(),l}else return console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unknown draw mode:",e),l}function jt(l){const e=new Map,t=new Map,s=l.clone();return qe(l,s,function(n,i){e.set(i,n),t.set(n,i)}),s.traverse(function(n){if(!n.isSkinnedMesh)return;const i=n,r=e.get(n),a=r.skeleton.bones;i.skeleton=r.skeleton.clone(),i.bindMatrix.copy(r.bindMatrix),i.skeleton.bones=a.map(function(o){return t.get(o)}),i.bind(i.skeleton,i.bindMatrix)}),s}function qe(l,e,t){t(l,e);for(let s=0;s<l.children.length;s++)qe(l.children[s],e.children[s],t)}class Vt extends nt{constructor(e){super(e),this.dracoLoader=null,this.ktx2Loader=null,this.meshoptDecoder=null,this.pluginCallbacks=[],this.register(function(t){return new qt(t)}),this.register(function(t){return new Qt(t)}),this.register(function(t){return new on(t)}),this.register(function(t){return new an(t)}),this.register(function(t){return new cn(t)}),this.register(function(t){return new Zt(t)}),this.register(function(t){return new $t(t)}),this.register(function(t){return new en(t)}),this.register(function(t){return new tn(t)}),this.register(function(t){return new Yt(t)}),this.register(function(t){return new nn(t)}),this.register(function(t){return new Jt(t)}),this.register(function(t){return new rn(t)}),this.register(function(t){return new sn(t)}),this.register(function(t){return new Xt(t)}),this.register(function(t){return new Le(t,R.EXT_MESHOPT_COMPRESSION)}),this.register(function(t){return new Le(t,R.KHR_MESHOPT_COMPRESSION)}),this.register(function(t){return new ln(t)})}load(e,t,s,n){const i=this;let r;if(this.resourcePath!=="")r=this.resourcePath;else if(this.path!==""){const c=Y.extractUrlBase(e);r=Y.resolveURL(c,this.path)}else r=Y.extractUrlBase(e);this.manager.itemStart(e);const a=function(c){n?n(c):console.error(c),i.manager.itemError(e),i.manager.itemEnd(e)},o=new ve(this.manager);o.setPath(this.path),o.setResponseType("arraybuffer"),o.setRequestHeader(this.requestHeader),o.setWithCredentials(this.withCredentials),o.load(e,function(c){try{i.parse(c,r,function(h){t(h),i.manager.itemEnd(e)},a)}catch(h){a(h)}},s,a)}setDRACOLoader(e){return this.dracoLoader=e,this}setKTX2Loader(e){return this.ktx2Loader=e,this}setMeshoptDecoder(e){return this.meshoptDecoder=e,this}register(e){return this.pluginCallbacks.indexOf(e)===-1&&this.pluginCallbacks.push(e),this}unregister(e){return this.pluginCallbacks.indexOf(e)!==-1&&this.pluginCallbacks.splice(this.pluginCallbacks.indexOf(e),1),this}parse(e,t,s,n){let i;const r={},a={},o=new TextDecoder;if(typeof e=="string")i=JSON.parse(e);else if(e instanceof ArrayBuffer)if(o.decode(new Uint8Array(e,0,4))===Qe){try{r[R.KHR_BINARY_GLTF]=new un(e)}catch(u){n&&n(u);return}i=JSON.parse(r[R.KHR_BINARY_GLTF].content)}else i=JSON.parse(o.decode(e));else i=e;if(i.asset===void 0||i.asset.version[0]<2){n&&n(new Error("THREE.GLTFLoader: Unsupported asset. glTF versions >=2.0 are supported."));return}const c=new En(i,{path:t||this.resourcePath||"",crossOrigin:this.crossOrigin,requestHeader:this.requestHeader,manager:this.manager,ktx2Loader:this.ktx2Loader,meshoptDecoder:this.meshoptDecoder});c.fileLoader.setRequestHeader(this.requestHeader);for(let h=0;h<this.pluginCallbacks.length;h++){const u=this.pluginCallbacks[h](c);u.name||console.error("THREE.GLTFLoader: Invalid plugin found: missing name"),a[u.name]=u,r[u.name]=!0}if(i.extensionsUsed)for(let h=0;h<i.extensionsUsed.length;++h){const u=i.extensionsUsed[h],f=i.extensionsRequired||[];switch(u){case R.KHR_MATERIALS_UNLIT:r[u]=new Wt;break;case R.KHR_DRACO_MESH_COMPRESSION:r[u]=new hn(i,this.dracoLoader);break;case R.KHR_TEXTURE_TRANSFORM:r[u]=new fn;break;case R.KHR_MESH_QUANTIZATION:r[u]=new dn;break;default:f.indexOf(u)>=0&&a[u]===void 0&&console.warn('THREE.GLTFLoader: Unknown extension "'+u+'".')}}c.setExtensions(r),c.setPlugins(a),c.parse(s,n)}parseAsync(e,t){const s=this;return new Promise(function(n,i){s.parse(e,t,n,i)})}}function zt(){let l={};return{get:function(e){return l[e]},add:function(e,t){l[e]=t},remove:function(e){delete l[e]},removeAll:function(){l={}}}}function y(l,e,t){const s=l.json.materials[e];return s.extensions&&s.extensions[t]?s.extensions[t]:null}const R={KHR_BINARY_GLTF:"KHR_binary_glTF",KHR_DRACO_MESH_COMPRESSION:"KHR_draco_mesh_compression",KHR_LIGHTS_PUNCTUAL:"KHR_lights_punctual",KHR_MATERIALS_CLEARCOAT:"KHR_materials_clearcoat",KHR_MATERIALS_DISPERSION:"KHR_materials_dispersion",KHR_MATERIALS_IOR:"KHR_materials_ior",KHR_MATERIALS_SHEEN:"KHR_materials_sheen",KHR_MATERIALS_SPECULAR:"KHR_materials_specular",KHR_MATERIALS_TRANSMISSION:"KHR_materials_transmission",KHR_MATERIALS_IRIDESCENCE:"KHR_materials_iridescence",KHR_MATERIALS_ANISOTROPY:"KHR_materials_anisotropy",KHR_MATERIALS_UNLIT:"KHR_materials_unlit",KHR_MATERIALS_VOLUME:"KHR_materials_volume",KHR_TEXTURE_BASISU:"KHR_texture_basisu",KHR_TEXTURE_TRANSFORM:"KHR_texture_transform",KHR_MESH_QUANTIZATION:"KHR_mesh_quantization",KHR_MATERIALS_EMISSIVE_STRENGTH:"KHR_materials_emissive_strength",EXT_MATERIALS_BUMP:"EXT_materials_bump",EXT_TEXTURE_WEBP:"EXT_texture_webp",EXT_TEXTURE_AVIF:"EXT_texture_avif",EXT_MESHOPT_COMPRESSION:"EXT_meshopt_compression",KHR_MESHOPT_COMPRESSION:"KHR_meshopt_compression",EXT_MESH_GPU_INSTANCING:"EXT_mesh_gpu_instancing"};class Xt{constructor(e){this.parser=e,this.name=R.KHR_LIGHTS_PUNCTUAL,this.cache={refs:{},uses:{}}}_markDefs(){const e=this.parser,t=this.parser.json.nodes||[];for(let s=0,n=t.length;s<n;s++){const i=t[s];i.extensions&&i.extensions[this.name]&&i.extensions[this.name].light!==void 0&&e._addNodeRef(this.cache,i.extensions[this.name].light)}}_loadLight(e){const t=this.parser,s="light:"+e;let n=t.cache.get(s);if(n)return n;const i=t.json,o=((i.extensions&&i.extensions[this.name]||{}).lights||[])[e];let c;const h=new C(16777215);o.color!==void 0&&h.setRGB(o.color[0],o.color[1],o.color[2],H);const u=o.range!==void 0?o.range:0;switch(o.type){case"directional":c=new ue(h),c.target.position.set(0,0,-1),c.add(c.target);break;case"point":c=new it(h),c.distance=u;break;case"spot":c=new st(h),c.distance=u,o.spot=o.spot||{},o.spot.innerConeAngle=o.spot.innerConeAngle!==void 0?o.spot.innerConeAngle:0,o.spot.outerConeAngle=o.spot.outerConeAngle!==void 0?o.spot.outerConeAngle:Math.PI/4,c.angle=o.spot.outerConeAngle,c.penumbra=1-o.spot.innerConeAngle/o.spot.outerConeAngle,c.target.position.set(0,0,-1),c.add(c.target);break;default:throw new Error("THREE.GLTFLoader: Unexpected light type: "+o.type)}return c.position.set(0,0,0),k(c,o),o.intensity!==void 0&&(c.intensity=o.intensity),c.name=t.createUniqueName(o.name||"light_"+e),n=Promise.resolve(c),t.cache.add(s,n),n}getDependency(e,t){if(e==="light")return this._loadLight(t)}createNodeAttachment(e){const t=this,s=this.parser,i=s.json.nodes[e],a=(i.extensions&&i.extensions[this.name]||{}).light;return a===void 0?null:this._loadLight(a).then(function(o){return s._getNodeRef(t.cache,a,o)})}}class Wt{constructor(){this.name=R.KHR_MATERIALS_UNLIT}getMaterialType(){return v}extendParams(e,t,s){const n=[];e.color=new C(1,1,1),e.opacity=1;const i=t.pbrMetallicRoughness;if(i){if(Array.isArray(i.baseColorFactor)){const r=i.baseColorFactor;e.color.setRGB(r[0],r[1],r[2],H),e.opacity=r[3]}i.baseColorTexture!==void 0&&n.push(s.assignTexture(e,"map",i.baseColorTexture,F))}return Promise.all(n)}}class Yt{constructor(e){this.parser=e,this.name=R.KHR_MATERIALS_EMISSIVE_STRENGTH}extendMaterialParams(e,t){const s=y(this.parser,e,this.name);return s===null||s.emissiveStrength!==void 0&&(t.emissiveIntensity=s.emissiveStrength),Promise.resolve()}}class qt{constructor(e){this.parser=e,this.name=R.KHR_MATERIALS_CLEARCOAT}getMaterialType(e){return y(this.parser,e,this.name)!==null?P:null}extendMaterialParams(e,t){const s=y(this.parser,e,this.name);if(s===null)return Promise.resolve();const n=[];if(s.clearcoatFactor!==void 0&&(t.clearcoat=s.clearcoatFactor),s.clearcoatTexture!==void 0&&n.push(this.parser.assignTexture(t,"clearcoatMap",s.clearcoatTexture)),s.clearcoatRoughnessFactor!==void 0&&(t.clearcoatRoughness=s.clearcoatRoughnessFactor),s.clearcoatRoughnessTexture!==void 0&&n.push(this.parser.assignTexture(t,"clearcoatRoughnessMap",s.clearcoatRoughnessTexture)),s.clearcoatNormalTexture!==void 0&&(n.push(this.parser.assignTexture(t,"clearcoatNormalMap",s.clearcoatNormalTexture)),s.clearcoatNormalTexture.scale!==void 0)){const i=s.clearcoatNormalTexture.scale;t.clearcoatNormalScale=new Ue(i,i)}return Promise.all(n)}}class Qt{constructor(e){this.parser=e,this.name=R.KHR_MATERIALS_DISPERSION}getMaterialType(e){return y(this.parser,e,this.name)!==null?P:null}extendMaterialParams(e,t){const s=y(this.parser,e,this.name);return s===null||(t.dispersion=s.dispersion!==void 0?s.dispersion:0),Promise.resolve()}}class Jt{constructor(e){this.parser=e,this.name=R.KHR_MATERIALS_IRIDESCENCE}getMaterialType(e){return y(this.parser,e,this.name)!==null?P:null}extendMaterialParams(e,t){const s=y(this.parser,e,this.name);if(s===null)return Promise.resolve();const n=[];return s.iridescenceFactor!==void 0&&(t.iridescence=s.iridescenceFactor),s.iridescenceTexture!==void 0&&n.push(this.parser.assignTexture(t,"iridescenceMap",s.iridescenceTexture)),s.iridescenceIor!==void 0&&(t.iridescenceIOR=s.iridescenceIor),t.iridescenceThicknessRange===void 0&&(t.iridescenceThicknessRange=[100,400]),s.iridescenceThicknessMinimum!==void 0&&(t.iridescenceThicknessRange[0]=s.iridescenceThicknessMinimum),s.iridescenceThicknessMaximum!==void 0&&(t.iridescenceThicknessRange[1]=s.iridescenceThicknessMaximum),s.iridescenceThicknessTexture!==void 0&&n.push(this.parser.assignTexture(t,"iridescenceThicknessMap",s.iridescenceThicknessTexture)),Promise.all(n)}}class Zt{constructor(e){this.parser=e,this.name=R.KHR_MATERIALS_SHEEN}getMaterialType(e){return y(this.parser,e,this.name)!==null?P:null}extendMaterialParams(e,t){const s=y(this.parser,e,this.name);if(s===null)return Promise.resolve();const n=[];if(t.sheenColor=new C(0,0,0),t.sheenRoughness=0,t.sheen=1,s.sheenColorFactor!==void 0){const i=s.sheenColorFactor;t.sheenColor.setRGB(i[0],i[1],i[2],H)}return s.sheenRoughnessFactor!==void 0&&(t.sheenRoughness=s.sheenRoughnessFactor),s.sheenColorTexture!==void 0&&n.push(this.parser.assignTexture(t,"sheenColorMap",s.sheenColorTexture,F)),s.sheenRoughnessTexture!==void 0&&n.push(this.parser.assignTexture(t,"sheenRoughnessMap",s.sheenRoughnessTexture)),Promise.all(n)}}class $t{constructor(e){this.parser=e,this.name=R.KHR_MATERIALS_TRANSMISSION}getMaterialType(e){return y(this.parser,e,this.name)!==null?P:null}extendMaterialParams(e,t){const s=y(this.parser,e,this.name);if(s===null)return Promise.resolve();const n=[];return s.transmissionFactor!==void 0&&(t.transmission=s.transmissionFactor),s.transmissionTexture!==void 0&&n.push(this.parser.assignTexture(t,"transmissionMap",s.transmissionTexture)),Promise.all(n)}}class en{constructor(e){this.parser=e,this.name=R.KHR_MATERIALS_VOLUME}getMaterialType(e){return y(this.parser,e,this.name)!==null?P:null}extendMaterialParams(e,t){const s=y(this.parser,e,this.name);if(s===null)return Promise.resolve();const n=[];t.thickness=s.thicknessFactor!==void 0?s.thicknessFactor:0,s.thicknessTexture!==void 0&&n.push(this.parser.assignTexture(t,"thicknessMap",s.thicknessTexture)),t.attenuationDistance=s.attenuationDistance||1/0;const i=s.attenuationColor||[1,1,1];return t.attenuationColor=new C().setRGB(i[0],i[1],i[2],H),Promise.all(n)}}class tn{constructor(e){this.parser=e,this.name=R.KHR_MATERIALS_IOR}getMaterialType(e){return y(this.parser,e,this.name)!==null?P:null}extendMaterialParams(e,t){const s=y(this.parser,e,this.name);return s===null||(t.ior=s.ior!==void 0?s.ior:1.5,t.ior===0&&(t.ior=1e3)),Promise.resolve()}}class nn{constructor(e){this.parser=e,this.name=R.KHR_MATERIALS_SPECULAR}getMaterialType(e){return y(this.parser,e,this.name)!==null?P:null}extendMaterialParams(e,t){const s=y(this.parser,e,this.name);if(s===null)return Promise.resolve();const n=[];t.specularIntensity=s.specularFactor!==void 0?s.specularFactor:1,s.specularTexture!==void 0&&n.push(this.parser.assignTexture(t,"specularIntensityMap",s.specularTexture));const i=s.specularColorFactor||[1,1,1];return t.specularColor=new C().setRGB(i[0],i[1],i[2],H),s.specularColorTexture!==void 0&&n.push(this.parser.assignTexture(t,"specularColorMap",s.specularColorTexture,F)),Promise.all(n)}}class sn{constructor(e){this.parser=e,this.name=R.EXT_MATERIALS_BUMP}getMaterialType(e){return y(this.parser,e,this.name)!==null?P:null}extendMaterialParams(e,t){const s=y(this.parser,e,this.name);if(s===null)return Promise.resolve();const n=[];return t.bumpScale=s.bumpFactor!==void 0?s.bumpFactor:1,s.bumpTexture!==void 0&&n.push(this.parser.assignTexture(t,"bumpMap",s.bumpTexture)),Promise.all(n)}}class rn{constructor(e){this.parser=e,this.name=R.KHR_MATERIALS_ANISOTROPY}getMaterialType(e){return y(this.parser,e,this.name)!==null?P:null}extendMaterialParams(e,t){const s=y(this.parser,e,this.name);if(s===null)return Promise.resolve();const n=[];return s.anisotropyStrength!==void 0&&(t.anisotropy=s.anisotropyStrength),s.anisotropyRotation!==void 0&&(t.anisotropyRotation=s.anisotropyRotation),s.anisotropyTexture!==void 0&&n.push(this.parser.assignTexture(t,"anisotropyMap",s.anisotropyTexture)),Promise.all(n)}}class on{constructor(e){this.parser=e,this.name=R.KHR_TEXTURE_BASISU}loadTexture(e){const t=this.parser,s=t.json,n=s.textures[e];if(!n.extensions||!n.extensions[this.name])return null;const i=n.extensions[this.name],r=t.options.ktx2Loader;if(!r){if(s.extensionsRequired&&s.extensionsRequired.indexOf(this.name)>=0)throw new Error("THREE.GLTFLoader: setKTX2Loader must be called before loading KTX2 textures");return null}return t.loadTextureImage(e,i.source,r)}}class an{constructor(e){this.parser=e,this.name=R.EXT_TEXTURE_WEBP}loadTexture(e){const t=this.name,s=this.parser,n=s.json,i=n.textures[e];if(!i.extensions||!i.extensions[t])return null;const r=i.extensions[t],a=n.images[r.source];let o=s.textureLoader;if(a.uri){const c=s.options.manager.getHandler(a.uri);c!==null&&(o=c)}return s.loadTextureImage(e,r.source,o)}}class cn{constructor(e){this.parser=e,this.name=R.EXT_TEXTURE_AVIF}loadTexture(e){const t=this.name,s=this.parser,n=s.json,i=n.textures[e];if(!i.extensions||!i.extensions[t])return null;const r=i.extensions[t],a=n.images[r.source];let o=s.textureLoader;if(a.uri){const c=s.options.manager.getHandler(a.uri);c!==null&&(o=c)}return s.loadTextureImage(e,r.source,o)}}class Le{constructor(e,t){this.name=t,this.parser=e}loadBufferView(e){const t=this.parser.json,s=t.bufferViews[e];if(s.extensions&&s.extensions[this.name]){const n=s.extensions[this.name],i=this.parser.getDependency("buffer",n.buffer),r=this.parser.options.meshoptDecoder;if(!r||!r.supported){if(t.extensionsRequired&&t.extensionsRequired.indexOf(this.name)>=0)throw new Error("THREE.GLTFLoader: setMeshoptDecoder must be called before loading compressed files");return null}return i.then(function(a){const o=n.byteOffset||0,c=n.byteLength||0,h=n.count,u=n.byteStride,f=new Uint8Array(a,o,c);return r.decodeGltfBufferAsync?r.decodeGltfBufferAsync(h,u,f,n.mode,n.filter).then(function(d){return d.buffer}):r.ready.then(function(){const d=new ArrayBuffer(h*u);return r.decodeGltfBuffer(new Uint8Array(d),h,u,f,n.mode,n.filter),d})})}else return null}}class ln{constructor(e){this.name=R.EXT_MESH_GPU_INSTANCING,this.parser=e}createNodeMesh(e){const t=this.parser.json,s=t.nodes[e];if(!s.extensions||!s.extensions[this.name]||s.mesh===void 0)return null;const n=t.meshes[s.mesh];for(const c of n.primitives)if(c.mode!==O.TRIANGLES&&c.mode!==O.TRIANGLE_STRIP&&c.mode!==O.TRIANGLE_FAN&&c.mode!==void 0)return null;const r=s.extensions[this.name].attributes,a=[],o={};for(const c in r)a.push(this.parser.getDependency("accessor",r[c]).then(h=>(o[c]=h,o[c])));return a.length<1?null:(a.push(this.parser.createNodeMesh(e)),Promise.all(a).then(c=>{const h=c.pop(),u=h.isGroup?h.children:[h],f=c[0].count,d=[];for(const p of u){const g=new te,m=new N,T=new Be,M=new N(1,1,1),x=new rt(p.geometry,p.material,f);for(let E=0;E<f;E++)o.TRANSLATION&&m.fromBufferAttribute(o.TRANSLATION,E),o.ROTATION&&T.fromBufferAttribute(o.ROTATION,E),o.SCALE&&M.fromBufferAttribute(o.SCALE,E),x.setMatrixAt(E,g.compose(m,T,M));let w=null;for(const E in o)if(E==="_COLOR_0"){const b=o[E];x.instanceColor=new Me(b.array,b.itemSize,b.normalized)}else if(E!=="TRANSLATION"&&E!=="ROTATION"&&E!=="SCALE"){if(w===null){const A=x.geometry;w=new Ke,w.name=A.name;for(const S in A.attributes)w.setAttribute(S,A.attributes[S]);for(const S in A.morphAttributes)w.morphAttributes[S]=A.morphAttributes[S];A.index!==null&&w.setIndex(A.index),w.morphTargetsRelative=A.morphTargetsRelative;for(const S of A.groups)w.addGroup(S.start,S.count,S.materialIndex);A.boundingBox!==null&&(w.boundingBox=A.boundingBox.clone()),A.boundingSphere!==null&&(w.boundingSphere=A.boundingSphere.clone()),w.drawRange.start=A.drawRange.start,w.drawRange.count=A.drawRange.count,w.userData=Object.assign({},A.userData),x.geometry=w}const b=o[E];w.setAttribute(E,new Me(b.array,b.itemSize,b.normalized))}je.prototype.copy.call(x,p),this.parser.assignFinalMaterial(x),d.push(x)}return h.isGroup?(h.clear(),h.add(...d),h):d[0]}))}}const Qe="glTF",W=12,Ie={JSON:1313821514,BIN:5130562};class un{constructor(e){this.name=R.KHR_BINARY_GLTF,this.content=null,this.body=null;const t=new DataView(e,0,W),s=new TextDecoder;if(this.header={magic:s.decode(new Uint8Array(e.slice(0,4))),version:t.getUint32(4,!0),length:t.getUint32(8,!0)},this.header.magic!==Qe)throw new Error("THREE.GLTFLoader: Unsupported glTF-Binary header.");if(this.header.version<2)throw new Error("THREE.GLTFLoader: Legacy binary file detected.");const n=this.header.length-W,i=new DataView(e,W);let r=0;for(;r<n;){const a=i.getUint32(r,!0);r+=4;const o=i.getUint32(r,!0);if(r+=4,o===Ie.JSON){const c=new Uint8Array(e,W+r,a);this.content=s.decode(c)}else if(o===Ie.BIN){const c=W+r;this.body=e.slice(c,c+a)}r+=a}if(this.content===null)throw new Error("THREE.GLTFLoader: JSON content not found.")}}class hn{constructor(e,t){if(!t)throw new Error("THREE.GLTFLoader: No DRACOLoader instance provided.");this.name=R.KHR_DRACO_MESH_COMPRESSION,this.json=e,this.dracoLoader=t,this.dracoLoader.preload()}decodePrimitive(e,t){const s=this.json,n=this.dracoLoader,i=e.extensions[this.name].bufferView,r=e.extensions[this.name].attributes,a={},o={},c={};for(const h in r){const u=de[h]||h.toLowerCase();a[u]=r[h]}for(const h in e.attributes){const u=de[h]||h.toLowerCase();if(r[h]!==void 0){const f=s.accessors[e.attributes[h]],d=V[f.componentType];c[u]=d.name,o[u]=f.normalized===!0}}return t.getDependency("bufferView",i).then(function(h){return new Promise(function(u,f){n.decodeDracoFile(h,function(d){for(const p in d.attributes){const g=d.attributes[p],m=o[p];m!==void 0&&(g.normalized=m)}u(d)},a,c,H,f)})})}}class fn{constructor(){this.name=R.KHR_TEXTURE_TRANSFORM}extendTexture(e,t){if((t.texCoord===void 0||t.texCoord===e.channel)&&t.offset===void 0&&t.rotation===void 0&&t.scale===void 0)return e;if(e=e.clone(),t.texCoord!==void 0&&(e.channel=t.texCoord),t.offset!==void 0&&e.offset.fromArray(t.offset),t.rotation!==void 0&&(e.rotation=t.rotation),t.scale!==void 0&&e.repeat.fromArray(t.scale),t.rotation!==void 0){const s=Math.cos(e.rotation),n=Math.sin(e.rotation);e.matrix.set(e.repeat.x*s,e.repeat.y*n,e.offset.x,-e.repeat.x*n,e.repeat.y*s,e.offset.y,0,0,1),e.matrixAutoUpdate=!1}return e.needsUpdate=!0,e}}class dn{constructor(){this.name=R.KHR_MESH_QUANTIZATION}}class Je extends Ot{constructor(e,t,s,n){super(e,t,s,n)}copySampleValue_(e){const t=this.resultBuffer,s=this.sampleValues,n=this.valueSize,i=e*n*3+n;for(let r=0;r!==n;r++)t[r]=s[i+r];return t}interpolate_(e,t,s,n){const i=this.resultBuffer,r=this.sampleValues,a=this.valueSize,o=a*2,c=a*3,h=n-t,u=(s-t)/h,f=u*u,d=f*u,p=e*c,g=p-c,m=-2*d+3*f,T=d-f,M=1-m,x=T-f+u;for(let w=0;w!==a;w++){const E=r[g+w+a],b=r[g+w+o]*h,A=r[p+w+a],S=r[p+w]*h;i[w]=M*E+x*b+m*A+T*S}return i}}const pn=new Be;class mn extends Je{interpolate_(e,t,s,n){const i=super.interpolate_(e,t,s,n);return pn.fromArray(i).normalize().toArray(i),i}}const O={POINTS:0,LINES:1,LINE_LOOP:2,LINE_STRIP:3,TRIANGLES:4,TRIANGLE_STRIP:5,TRIANGLE_FAN:6},V={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},Ne={9728:ze,9729:he,9984:ht,9985:ut,9986:lt,9987:Ve},Oe={33071:dt,33648:ft,10497:fe},ie={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT2:4,MAT3:9,MAT4:16},de={POSITION:"position",NORMAL:"normal",TANGENT:"tangent",TEXCOORD_0:"uv",TEXCOORD_1:"uv1",TEXCOORD_2:"uv2",TEXCOORD_3:"uv3",COLOR_0:"color",WEIGHTS_0:"skinWeight",JOINTS_0:"skinIndex"},D={scale:"scale",translation:"position",rotation:"quaternion",weights:"morphTargetInfluences"},gn={CUBICSPLINE:void 0,LINEAR:Ye,STEP:Lt},re={OPAQUE:"OPAQUE",MASK:"MASK",BLEND:"BLEND"};function Tn(l){return l.DefaultMaterial===void 0&&(l.DefaultMaterial=new Xe({color:16777215,emissive:0,metalness:1,roughness:1,transparent:!1,depthTest:!0,side:Nt})),l.DefaultMaterial}function B(l,e,t){for(const s in t.extensions)l[s]===void 0&&(e.userData.gltfExtensions=e.userData.gltfExtensions||{},e.userData.gltfExtensions[s]=t.extensions[s])}function k(l,e){e.extras!==void 0&&(typeof e.extras=="object"?Object.assign(l.userData,e.extras):console.warn("THREE.GLTFLoader: Ignoring primitive type .extras, "+e.extras))}function xn(l,e,t){let s=!1,n=!1,i=!1;for(let c=0,h=e.length;c<h;c++){const u=e[c];if(u.POSITION!==void 0&&(s=!0),u.NORMAL!==void 0&&(n=!0),u.COLOR_0!==void 0&&(i=!0),s&&n&&i)break}if(!s&&!n&&!i)return Promise.resolve(l);const r=[],a=[],o=[];for(let c=0,h=e.length;c<h;c++){const u=e[c];if(s){const f=u.POSITION!==void 0?t.getDependency("accessor",u.POSITION):l.attributes.position;r.push(f)}if(n){const f=u.NORMAL!==void 0?t.getDependency("accessor",u.NORMAL):l.attributes.normal;a.push(f)}if(i){const f=u.COLOR_0!==void 0?t.getDependency("accessor",u.COLOR_0):l.attributes.color;o.push(f)}}return Promise.all([Promise.all(r),Promise.all(a),Promise.all(o)]).then(function(c){const h=c[0],u=c[1],f=c[2];return s&&(l.morphAttributes.position=h),n&&(l.morphAttributes.normal=u),i&&(l.morphAttributes.color=f),l.morphTargetsRelative=!0,l})}function wn(l,e){if(l.updateMorphTargets(),e.weights!==void 0)for(let t=0,s=e.weights.length;t<s;t++)l.morphTargetInfluences[t]=e.weights[t];if(e.extras&&Array.isArray(e.extras.targetNames)){const t=e.extras.targetNames;if(l.morphTargetInfluences.length===t.length){l.morphTargetDictionary={};for(let s=0,n=t.length;s<n;s++)l.morphTargetDictionary[t[s]]=s}else console.warn("THREE.GLTFLoader: Invalid extras.targetNames length. Ignoring names.")}}function Rn(l){let e;const t=l.extensions&&l.extensions[R.KHR_DRACO_MESH_COMPRESSION];if(t?e="draco:"+t.bufferView+":"+t.indices+":"+oe(t.attributes):e=l.indices+":"+oe(l.attributes)+":"+l.mode,l.targets!==void 0)for(let s=0,n=l.targets.length;s<n;s++)e+=":"+oe(l.targets[s]);return e}function oe(l){let e="";const t=Object.keys(l).sort();for(let s=0,n=t.length;s<n;s++)e+=t[s]+":"+l[t[s]]+";";return e}function pe(l){switch(l){case Int8Array:return 1/127;case Uint8Array:return 1/255;case Int16Array:return 1/32767;case Uint16Array:return 1/65535;default:throw new Error("THREE.GLTFLoader: Unsupported normalized accessor component type.")}}function Mn(l){return l.search(/\.jpe?g($|\?)/i)>0||l.search(/^data\:image\/jpeg/)===0?"image/jpeg":l.search(/\.webp($|\?)/i)>0||l.search(/^data\:image\/webp/)===0?"image/webp":l.search(/\.ktx2($|\?)/i)>0||l.search(/^data\:image\/ktx2/)===0?"image/ktx2":"image/png"}const An=new te;class En{constructor(e={},t={}){this.json=e,this.extensions={},this.plugins={},this.options=t,this.cache=new zt,this.associations=new Map,this.primitiveCache={},this.nodeCache={},this.meshCache={refs:{},uses:{}},this.cameraCache={refs:{},uses:{}},this.lightCache={refs:{},uses:{}},this.sourceCache={},this.textureCache={},this.nodeNamesUsed={};let s=!1,n=-1,i=!1,r=-1;if(typeof navigator<"u"&&typeof navigator.userAgent<"u"){const a=navigator.userAgent;s=/^((?!chrome|android).)*safari/i.test(a)===!0;const o=a.match(/Version\/(\d+)/);n=s&&o?parseInt(o[1],10):-1,i=a.indexOf("Firefox")>-1,r=i?a.match(/Firefox\/([0-9]+)\./)[1]:-1}typeof createImageBitmap>"u"||s&&n<17||i&&r<98?this.textureLoader=new ot(this.options.manager):this.textureLoader=new at(this.options.manager),this.textureLoader.setCrossOrigin(this.options.crossOrigin),this.textureLoader.setRequestHeader(this.options.requestHeader),this.fileLoader=new ve(this.options.manager),this.fileLoader.setResponseType("arraybuffer"),this.options.crossOrigin==="use-credentials"&&this.fileLoader.setWithCredentials(!0)}setExtensions(e){this.extensions=e}setPlugins(e){this.plugins=e}parse(e,t){const s=this,n=this.json,i=this.extensions;this.cache.removeAll(),this.nodeCache={},this._invokeAll(function(r){return r._markDefs&&r._markDefs()}),Promise.all(this._invokeAll(function(r){return r.beforeRoot&&r.beforeRoot()})).then(function(){return Promise.all([s.getDependencies("scene"),s.getDependencies("animation"),s.getDependencies("camera")])}).then(function(r){const a={scene:r[0][n.scene||0],scenes:r[0],animations:r[1],cameras:r[2],asset:n.asset,parser:s,userData:{}};return B(i,a,n),k(a,n),Promise.all(s._invokeAll(function(o){return o.afterRoot&&o.afterRoot(a)})).then(function(){for(const o of a.scenes)o.updateMatrixWorld();e(a)})}).catch(t)}_markDefs(){const e=this.json.nodes||[],t=this.json.skins||[],s=this.json.meshes||[];for(let n=0,i=t.length;n<i;n++){const r=t[n].joints;for(let a=0,o=r.length;a<o;a++)e[r[a]].isBone=!0}for(let n=0,i=e.length;n<i;n++){const r=e[n];r.mesh!==void 0&&(this._addNodeRef(this.meshCache,r.mesh),r.skin!==void 0&&(s[r.mesh].isSkinnedMesh=!0)),r.camera!==void 0&&this._addNodeRef(this.cameraCache,r.camera)}}_addNodeRef(e,t){t!==void 0&&(e.refs[t]===void 0&&(e.refs[t]=e.uses[t]=0),e.refs[t]++)}_getNodeRef(e,t,s){if(e.refs[t]<=1)return s;const n=s.clone(),i=(r,a)=>{const o=this.associations.get(r);o!=null&&this.associations.set(a,o);for(const[c,h]of r.children.entries())i(h,a.children[c])};return i(s,n),n.name+="_instance_"+e.uses[t]++,n}_invokeOne(e){const t=Object.values(this.plugins);t.push(this);for(let s=0;s<t.length;s++){const n=e(t[s]);if(n)return n}return null}_invokeAll(e){const t=Object.values(this.plugins);t.unshift(this);const s=[];for(let n=0;n<t.length;n++){const i=e(t[n]);i&&s.push(i)}return s}getDependency(e,t){const s=e+":"+t;let n=this.cache.get(s);if(!n){switch(e){case"scene":n=this.loadScene(t);break;case"node":n=this._invokeOne(function(i){return i.loadNode&&i.loadNode(t)});break;case"mesh":n=this._invokeOne(function(i){return i.loadMesh&&i.loadMesh(t)});break;case"accessor":n=this.loadAccessor(t);break;case"bufferView":n=this._invokeOne(function(i){return i.loadBufferView&&i.loadBufferView(t)});break;case"buffer":n=this.loadBuffer(t);break;case"material":n=this._invokeOne(function(i){return i.loadMaterial&&i.loadMaterial(t)});break;case"texture":n=this._invokeOne(function(i){return i.loadTexture&&i.loadTexture(t)});break;case"skin":n=this.loadSkin(t);break;case"animation":n=this._invokeOne(function(i){return i.loadAnimation&&i.loadAnimation(t)});break;case"camera":n=this.loadCamera(t);break;default:if(n=this._invokeOne(function(i){return i!=this&&i.getDependency&&i.getDependency(e,t)}),!n)throw new Error("Unknown type: "+e);break}this.cache.add(s,n)}return n}getDependencies(e){let t=this.cache.get(e);if(!t){const s=this,n=this.json[e+(e==="mesh"?"es":"s")]||[];t=Promise.all(n.map(function(i,r){return s.getDependency(e,r)})),this.cache.add(e,t)}return t}loadBuffer(e){const t=this.json.buffers[e],s=this.fileLoader;if(t.type&&t.type!=="arraybuffer")throw new Error("THREE.GLTFLoader: "+t.type+" buffer type is not supported.");if(t.uri===void 0&&e===0)return Promise.resolve(this.extensions[R.KHR_BINARY_GLTF].body);const n=this.options;return new Promise(function(i,r){s.load(Y.resolveURL(t.uri,n.path),i,void 0,function(){r(new Error('THREE.GLTFLoader: Failed to load buffer "'+t.uri+'".'))})})}loadBufferView(e){const t=this.json.bufferViews[e];return this.getDependency("buffer",t.buffer).then(function(s){const n=t.byteLength||0,i=t.byteOffset||0;return s.slice(i,i+n)})}loadAccessor(e){const t=this,s=this.json,n=this.json.accessors[e];if(n.bufferView===void 0&&n.sparse===void 0){const r=ie[n.type],a=V[n.componentType],o=n.normalized===!0,c=new a(n.count*r);return Promise.resolve(new Z(c,r,o))}const i=[];return n.bufferView!==void 0?i.push(this.getDependency("bufferView",n.bufferView)):i.push(null),n.sparse!==void 0&&(i.push(this.getDependency("bufferView",n.sparse.indices.bufferView)),i.push(this.getDependency("bufferView",n.sparse.values.bufferView))),Promise.all(i).then(function(r){const a=r[0],o=ie[n.type],c=V[n.componentType],h=c.BYTES_PER_ELEMENT,u=h*o,f=n.byteOffset||0,d=n.bufferView!==void 0?s.bufferViews[n.bufferView].byteStride:void 0,p=n.normalized===!0;let g,m;if(d&&d!==u){const T=Math.floor(f/d),M="InterleavedBuffer:"+n.bufferView+":"+n.componentType+":"+T+":"+n.count;let x=t.cache.get(M);x||(g=new c(a,T*d,n.count*d/h),x=new ct(g,d/h),t.cache.add(M,x)),m=new It(x,o,f%d/h,p)}else a===null?g=new c(n.count*o):g=new c(a,f,n.count*o),m=new Z(g,o,p);if(n.sparse!==void 0){const T=ie.SCALAR,M=V[n.sparse.indices.componentType],x=n.sparse.indices.byteOffset||0,w=n.sparse.values.byteOffset||0,E=new M(r[1],x,n.sparse.count*T),b=new c(r[2],w,n.sparse.count*o);a!==null&&(m=new Z(m.array.slice(),m.itemSize,m.normalized)),m.normalized=!1;for(let A=0,S=E.length;A<S;A++){const L=E[A];if(m.setX(L,b[A*o]),o>=2&&m.setY(L,b[A*o+1]),o>=3&&m.setZ(L,b[A*o+2]),o>=4&&m.setW(L,b[A*o+3]),o>=5)throw new Error("THREE.GLTFLoader: Unsupported itemSize in sparse BufferAttribute.")}m.normalized=p}return m})}loadTexture(e){const t=this.json,s=this.options,i=t.textures[e].source,r=t.images[i];let a=this.textureLoader;if(r.uri){const o=s.manager.getHandler(r.uri);o!==null&&(a=o)}return this.loadTextureImage(e,i,a)}loadTextureImage(e,t,s){const n=this,i=this.json,r=i.textures[e],a=i.images[t],o=(a.uri||a.bufferView)+":"+r.sampler;if(this.textureCache[o])return this.textureCache[o];const c=this.loadImageSource(t,s).then(function(h){h.flipY=!1,h.name=r.name||a.name||"",h.name===""&&typeof a.uri=="string"&&a.uri.startsWith("data:image/")===!1&&(h.name=a.uri);const f=(i.samplers||{})[r.sampler]||{};return h.magFilter=Ne[f.magFilter]||he,h.minFilter=Ne[f.minFilter]||Ve,h.wrapS=Oe[f.wrapS]||fe,h.wrapT=Oe[f.wrapT]||fe,h.generateMipmaps=!h.isCompressedTexture&&h.minFilter!==ze&&h.minFilter!==he,n.associations.set(h,{textures:e}),h}).catch(function(){return null});return this.textureCache[o]=c,c}loadImageSource(e,t){const s=this,n=this.json,i=this.options;if(this.sourceCache[e]!==void 0)return this.sourceCache[e].then(u=>u.clone());const r=n.images[e],a=self.URL||self.webkitURL;let o=r.uri||"",c=!1;if(r.bufferView!==void 0)o=s.getDependency("bufferView",r.bufferView).then(function(u){c=!0;const f=new Blob([u],{type:r.mimeType});return o=a.createObjectURL(f),o});else if(r.uri===void 0)throw new Error("THREE.GLTFLoader: Image "+e+" is missing URI and bufferView");const h=Promise.resolve(o).then(function(u){return new Promise(function(f,d){let p=f;t.isImageBitmapLoader===!0&&(p=function(g){const m=new Ae(g);m.needsUpdate=!0,f(m)}),t.load(Y.resolveURL(u,i.path),p,void 0,d)})}).then(function(u){return c===!0&&a.revokeObjectURL(o),k(u,r),u.userData.mimeType=r.mimeType||Mn(r.uri),u}).catch(function(u){throw console.error("THREE.GLTFLoader: Couldn't load texture",o),u});return this.sourceCache[e]=h,h}assignTexture(e,t,s,n){const i=this;return this.getDependency("texture",s.index).then(function(r){if(!r)return null;if(s.texCoord!==void 0&&s.texCoord>0&&(r=r.clone(),r.channel=s.texCoord),i.extensions[R.KHR_TEXTURE_TRANSFORM]){const a=s.extensions!==void 0?s.extensions[R.KHR_TEXTURE_TRANSFORM]:void 0;if(a){const o=i.associations.get(r);r=i.extensions[R.KHR_TEXTURE_TRANSFORM].extendTexture(r,a),i.associations.set(r,o)}}return n!==void 0&&(r.colorSpace=n),e[t]=r,r})}assignFinalMaterial(e){const t=e.geometry;let s=e.material;const n=t.attributes.tangent===void 0,i=t.attributes.color!==void 0,r=t.attributes.normal===void 0;if(e.isPoints){const a="PointsMaterial:"+s.uuid;let o=this.cache.get(a);o||(o=new pt,se.prototype.copy.call(o,s),o.color.copy(s.color),o.map=s.map,o.sizeAttenuation=!1,this.cache.add(a,o)),s=o}else if(e.isLine){const a="LineBasicMaterial:"+s.uuid;let o=this.cache.get(a);o||(o=new mt,se.prototype.copy.call(o,s),o.color.copy(s.color),o.map=s.map,this.cache.add(a,o)),s=o}if(n||i||r){let a="ClonedMaterial:"+s.uuid+":";n&&(a+="derivative-tangents:"),i&&(a+="vertex-colors:"),r&&(a+="flat-shading:");let o=this.cache.get(a);o||(o=s.clone(),i&&(o.vertexColors=!0),r&&(o.flatShading=!0),n&&(o.normalScale&&(o.normalScale.y*=-1),o.clearcoatNormalScale&&(o.clearcoatNormalScale.y*=-1)),this.cache.add(a,o),this.associations.set(o,this.associations.get(s))),s=o}e.material=s}getMaterialType(){return Xe}loadMaterial(e){const t=this,s=this.json,n=this.extensions,i=s.materials[e];let r;const a={},o=i.extensions||{},c=[];if(o[R.KHR_MATERIALS_UNLIT]){const u=n[R.KHR_MATERIALS_UNLIT];r=u.getMaterialType(),c.push(u.extendParams(a,i,t))}else{const u=i.pbrMetallicRoughness||{};if(a.color=new C(1,1,1),a.opacity=1,Array.isArray(u.baseColorFactor)){const f=u.baseColorFactor;a.color.setRGB(f[0],f[1],f[2],H),a.opacity=f[3]}u.baseColorTexture!==void 0&&c.push(t.assignTexture(a,"map",u.baseColorTexture,F)),a.metalness=u.metallicFactor!==void 0?u.metallicFactor:1,a.roughness=u.roughnessFactor!==void 0?u.roughnessFactor:1,u.metallicRoughnessTexture!==void 0&&(c.push(t.assignTexture(a,"metalnessMap",u.metallicRoughnessTexture)),c.push(t.assignTexture(a,"roughnessMap",u.metallicRoughnessTexture))),r=this._invokeOne(function(f){return f.getMaterialType&&f.getMaterialType(e)}),c.push(Promise.all(this._invokeAll(function(f){return f.extendMaterialParams&&f.extendMaterialParams(e,a)})))}i.doubleSided===!0&&(a.side=gt);const h=i.alphaMode||re.OPAQUE;if(h===re.BLEND?(a.transparent=!0,a.depthWrite=!1):(a.transparent=!1,h===re.MASK&&(a.alphaTest=i.alphaCutoff!==void 0?i.alphaCutoff:.5)),i.normalTexture!==void 0&&r!==v&&(c.push(t.assignTexture(a,"normalMap",i.normalTexture)),a.normalScale=new Ue(1,1),i.normalTexture.scale!==void 0)){const u=i.normalTexture.scale;a.normalScale.set(u,u)}if(i.occlusionTexture!==void 0&&r!==v&&(c.push(t.assignTexture(a,"aoMap",i.occlusionTexture)),i.occlusionTexture.strength!==void 0&&(a.aoMapIntensity=i.occlusionTexture.strength)),i.emissiveFactor!==void 0&&r!==v){const u=i.emissiveFactor;a.emissive=new C().setRGB(u[0],u[1],u[2],H)}return i.emissiveTexture!==void 0&&r!==v&&c.push(t.assignTexture(a,"emissiveMap",i.emissiveTexture,F)),Promise.all(c).then(function(){const u=new r(a);return i.name&&(u.name=i.name),k(u,i),t.associations.set(u,{materials:e}),i.extensions&&B(n,u,i),u})}createUniqueName(e){const t=Tt.sanitizeNodeName(e||"");return t in this.nodeNamesUsed?t+"_"+ ++this.nodeNamesUsed[t]:(this.nodeNamesUsed[t]=0,t)}loadGeometries(e){const t=this,s=this.extensions,n=this.primitiveCache;function i(a){return s[R.KHR_DRACO_MESH_COMPRESSION].decodePrimitive(a,t).then(function(o){return Ce(o,a,t)})}const r=[];for(let a=0,o=e.length;a<o;a++){const c=e[a],h=Rn(c),u=n[h];if(u)r.push(u.promise);else{let f;c.extensions&&c.extensions[R.KHR_DRACO_MESH_COMPRESSION]?f=i(c):f=Ce(new Ke,c,t),c.mode===O.TRIANGLE_STRIP?f=f.then(d=>_e(d,Ge)):c.mode===O.TRIANGLE_FAN&&(f=f.then(d=>_e(d,le))),n[h]={primitive:c,promise:f},r.push(f)}}return Promise.all(r)}loadMesh(e){const t=this,s=this.json,n=this.extensions,i=s.meshes[e],r=i.primitives,a=[];for(let o=0,c=r.length;o<c;o++){const h=r[o].material===void 0?Tn(this.cache):this.getDependency("material",r[o].material);a.push(h)}return a.push(t.loadGeometries(r)),Promise.all(a).then(async function(o){const c=o.slice(0,o.length-1),h=o[o.length-1],u=[];for(let d=0,p=h.length;d<p;d++){const g=h[d],m=r[d];let T;const M=c[d];if(m.mode===O.TRIANGLES||m.mode===O.TRIANGLE_STRIP||m.mode===O.TRIANGLE_FAN||m.mode===void 0){const x=i.isSkinnedMesh===!0,w=g.hasAttribute("skinIndex")&&g.hasAttribute("skinWeight");x&&w===!1&&console.warn("THREE.GLTFLoader: Missing skinIndex or skinWeight attributes. Skinning disabled."),T=x&&w?new xt(g,M):new $(g,M),T.isSkinnedMesh===!0&&T.normalizeSkinWeights()}else if(m.mode===O.LINES)T=new wt(g,M);else if(m.mode===O.LINE_STRIP)T=new Rt(g,M);else if(m.mode===O.LINE_LOOP)T=new Mt(g,M);else if(m.mode===O.POINTS)T=new At(g,M);else throw new Error("THREE.GLTFLoader: Primitive mode unsupported: "+m.mode);Object.keys(T.geometry.morphAttributes).length>0&&wn(T,i),T.name=t.createUniqueName(i.name||"mesh_"+e),k(T,i),m.extensions&&B(n,T,m),t.assignFinalMaterial(T),u.push(T)}for(let d=0,p=u.length;d<p;d++)t.associations.set(u[d],{meshes:e,primitives:d});if(u.length===1)return i.extensions&&B(n,u[0],i),u[0];const f=new ee;i.extensions&&B(n,f,i),t.associations.set(f,{meshes:e});for(let d=0,p=u.length;d<p;d++)f.add(u[d]);return f})}loadCamera(e){let t;const s=this.json.cameras[e],n=s[s.type];if(!n){console.warn("THREE.GLTFLoader: Missing camera parameters.");return}return s.type==="perspective"?t=new We(Et.radToDeg(n.yfov),n.aspectRatio||1,n.znear||1,n.zfar||2e6):s.type==="orthographic"&&(t=new yt(-n.xmag,n.xmag,n.ymag,-n.ymag,n.znear,n.zfar)),s.name&&(t.name=this.createUniqueName(s.name)),k(t,s),Promise.resolve(t)}loadSkin(e){const t=this.json.skins[e],s=[];for(let n=0,i=t.joints.length;n<i;n++)s.push(this._loadNodeShallow(t.joints[n]));return t.inverseBindMatrices!==void 0?s.push(this.getDependency("accessor",t.inverseBindMatrices)):s.push(null),Promise.all(s).then(function(n){const i=n.pop(),r=n,a=[],o=[];for(let c=0,h=r.length;c<h;c++){const u=r[c];if(u){a.push(u);const f=new te;i!==null&&f.fromArray(i.array,c*16),o.push(f)}else console.warn('THREE.GLTFLoader: Joint "%s" could not be found.',t.joints[c])}return new St(a,o)})}loadAnimation(e){const t=this.json,s=this,n=t.animations[e],i=n.name?n.name:"animation_"+e,r=[],a=[],o=[],c=[],h=[];for(let u=0,f=n.channels.length;u<f;u++){const d=n.channels[u],p=n.samplers[d.sampler],g=d.target,m=g.node,T=n.parameters!==void 0?n.parameters[p.input]:p.input,M=n.parameters!==void 0?n.parameters[p.output]:p.output;g.node!==void 0&&(r.push(this.getDependency("node",m)),a.push(this.getDependency("accessor",T)),o.push(this.getDependency("accessor",M)),c.push(p),h.push(g))}return Promise.all([Promise.all(r),Promise.all(a),Promise.all(o),Promise.all(c),Promise.all(h)]).then(function(u){const f=u[0],d=u[1],p=u[2],g=u[3],m=u[4],T=[];for(let x=0,w=f.length;x<w;x++){const E=f[x],b=d[x],A=p[x],S=g[x],L=m[x];if(E===void 0)continue;E.updateMatrix&&E.updateMatrix();const U=s._createAnimationTracks(E,b,A,S,L);if(U)for(let j=0;j<U.length;j++)T.push(U[j])}const M=new bt(i,void 0,T);return k(M,n),M})}createNodeMesh(e){const t=this.json,s=this,n=t.nodes[e];return n.mesh===void 0?null:s.getDependency("mesh",n.mesh).then(function(i){const r=s._getNodeRef(s.meshCache,n.mesh,i);return n.weights!==void 0&&r.traverse(function(a){if(a.isMesh)for(let o=0,c=n.weights.length;o<c;o++)a.morphTargetInfluences[o]=n.weights[o]}),r})}loadNode(e){const t=this.json,s=this,n=t.nodes[e],i=s._loadNodeShallow(e),r=[],a=n.children||[];for(let c=0,h=a.length;c<h;c++)r.push(s.getDependency("node",a[c]));const o=n.skin===void 0?Promise.resolve(null):s.getDependency("skin",n.skin);return Promise.all([i,Promise.all(r),o]).then(function(c){const h=c[0],u=c[1],f=c[2];f!==null&&h.traverse(function(d){d.isSkinnedMesh&&d.bind(f,An)});for(let d=0,p=u.length;d<p;d++)h.add(u[d]);if(h.userData.pivot!==void 0&&u.length>0){const d=h.userData.pivot,p=u[0];h.pivot=new N().fromArray(d),h.position.x-=d[0],h.position.y-=d[1],h.position.z-=d[2],p.position.set(0,0,0),delete h.userData.pivot}return h})}_loadNodeShallow(e){const t=this.json,s=this.extensions,n=this;if(this.nodeCache[e]!==void 0)return this.nodeCache[e];const i=t.nodes[e],r=i.name?n.createUniqueName(i.name):"",a=[],o=n._invokeOne(function(c){return c.createNodeMesh&&c.createNodeMesh(e)});return o&&a.push(o),i.camera!==void 0&&a.push(n.getDependency("camera",i.camera).then(function(c){return n._getNodeRef(n.cameraCache,i.camera,c)})),n._invokeAll(function(c){return c.createNodeAttachment&&c.createNodeAttachment(e)}).forEach(function(c){a.push(c)}),this.nodeCache[e]=Promise.all(a).then(function(c){let h;if(i.isBone===!0?h=new _t:c.length>1?h=new ee:c.length===1?h=c[0]:h=new je,h!==c[0])for(let u=0,f=c.length;u<f;u++)h.add(c[u]);if(i.name&&(h.userData.name=i.name,h.name=r),k(h,i),i.extensions&&B(s,h,i),i.matrix!==void 0){const u=new te;u.fromArray(i.matrix),h.applyMatrix4(u)}else i.translation!==void 0&&h.position.fromArray(i.translation),i.rotation!==void 0&&h.quaternion.fromArray(i.rotation),i.scale!==void 0&&h.scale.fromArray(i.scale);if(!n.associations.has(h))n.associations.set(h,{});else if(i.mesh!==void 0&&n.meshCache.refs[i.mesh]>1){const u=n.associations.get(h);n.associations.set(h,{...u})}return n.associations.get(h).nodes=e,h}),this.nodeCache[e]}loadScene(e){const t=this.extensions,s=this.json.scenes[e],n=this,i=new ee;s.name&&(i.name=n.createUniqueName(s.name)),k(i,s),s.extensions&&B(t,i,s);const r=s.nodes||[],a=[];for(let o=0,c=r.length;o<c;o++)a.push(n.getDependency("node",r[o]));return Promise.all(a).then(function(o){for(let h=0,u=o.length;h<u;h++){const f=o[h];f.parent!==null?i.add(jt(f)):i.add(f)}const c=h=>{const u=new Map;for(const[f,d]of n.associations)(f instanceof se||f instanceof Ae)&&u.set(f,d);return h.traverse(f=>{const d=n.associations.get(f);d!=null&&u.set(f,d)}),u};return n.associations=c(i),i})}_createAnimationTracks(e,t,s,n,i){const r=[],a=e.name?e.name:e.uuid,o=[];function c(d){d.morphTargetInfluences&&o.push(d.name?d.name:d.uuid)}D[i.path]===D.weights?(c(e),e.isGroup&&e.children.forEach(c)):o.push(a);let h;switch(D[i.path]){case D.weights:h=ye;break;case D.rotation:h=Se;break;case D.translation:case D.scale:h=Ee;break;default:s.itemSize===1?h=ye:h=Ee;break}const u=n.interpolation!==void 0?gn[n.interpolation]:Ye,f=this._getArrayFromAccessor(s);for(let d=0,p=o.length;d<p;d++){const g=new h(o[d]+"."+D[i.path],t.array,f,u);n.interpolation==="CUBICSPLINE"&&this._createCubicSplineTrackInterpolant(g),r.push(g)}return r}_getArrayFromAccessor(e){let t=e.array;if(e.normalized){const s=pe(t.constructor),n=new Float32Array(t.length);for(let i=0,r=t.length;i<r;i++)n[i]=t[i]*s;t=n}return t}_createCubicSplineTrackInterpolant(e){e.createInterpolant=function(s){const n=this instanceof Se?mn:Je;return new n(this.times,this.values,this.getValueSize()/3,s)},e.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline=!0}}function yn(l,e,t){const s=e.attributes,n=new Ct;if(s.POSITION!==void 0){const a=t.json.accessors[s.POSITION],o=a.min,c=a.max;if(o!==void 0&&c!==void 0){if(n.set(new N(o[0],o[1],o[2]),new N(c[0],c[1],c[2])),a.normalized){const h=pe(V[a.componentType]);n.min.multiplyScalar(h),n.max.multiplyScalar(h)}}else{console.warn("THREE.GLTFLoader: Missing min/max properties for accessor POSITION.");return}}else return;const i=e.targets;if(i!==void 0){const a=new N,o=new N;for(let c=0,h=i.length;c<h;c++){const u=i[c];if(u.POSITION!==void 0){const f=t.json.accessors[u.POSITION],d=f.min,p=f.max;if(d!==void 0&&p!==void 0){if(o.setX(Math.max(Math.abs(d[0]),Math.abs(p[0]))),o.setY(Math.max(Math.abs(d[1]),Math.abs(p[1]))),o.setZ(Math.max(Math.abs(d[2]),Math.abs(p[2]))),f.normalized){const g=pe(V[f.componentType]);o.multiplyScalar(g)}a.max(o)}else console.warn("THREE.GLTFLoader: Missing min/max properties for accessor POSITION.")}}n.expandByVector(a)}l.boundingBox=n;const r=new kt;n.getCenter(r.center),r.radius=n.min.distanceTo(n.max)/2,l.boundingSphere=r}function Ce(l,e,t){const s=e.attributes,n=[];function i(r,a){return t.getDependency("accessor",r).then(function(o){l.setAttribute(a,o)})}for(const r in s){const a=de[r]||r.toLowerCase();a in l.attributes||n.push(i(s[r],a))}if(e.indices!==void 0&&!l.index){const r=t.getDependency("accessor",e.indices).then(function(a){l.setIndex(a)});n.push(r)}return be.workingColorSpace!==H&&"COLOR_0"in s&&console.warn(`THREE.GLTFLoader: Converting vertex colors from "srgb-linear" to "${be.workingColorSpace}" not supported.`),k(l,e),yn(l,e,t),Promise.all(n).then(function(){return e.targets!==void 0?xn(l,e.targets,t):l})}const ne=101;// 起跑先到赛道入口，归零先退到入口再回底座。两个阶段共用入口坐标。
function Sn(score,event,now) {
  if (!event) return {progress:score,handoff:score>0?1:0,travel:0,age:0};
  const age=(now-event.at)/1e3;
  const travel=_(K((age-.17)/(event.duration-.27)));
  let handoff=1;
  let onRoute=travel;
  if (event.old===0) {
    handoff=_(K(travel/.38));
    onRoute=K((travel-.38)/.62);
  } else if (event.new===0) {
    handoff=1-_(K((travel-.62)/.38));
    onRoute=K(travel/.62);
  }
  return {progress:event.old+(event.new-event.old)*onRoute,handoff,travel,age};
}
function ke(l,e,t){return l*2/(t*e.projectionMatrix.elements[5])}const G=1280,I=820,Fe=171,In=(l,e,t)=>l+(e-l)*t;

// 山体横向扩展和路线共用同一变换，保持坡面、队伍和色带贴合。
const MOUNTAIN_SPREAD=1.16;


// 雾化从更靠外的低地开始，正面和侧面山脚都有连续覆盖，最外一圈仍平滑隐入背景。
function prepareSourceTerrain(mesh) {
  const material = mesh.material;
  material.transparent = true;
  material.opacity = 1;
  material.alphaTest = .025;
  material.depthWrite = true;
  mesh.renderOrder = -2;
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 stageGround;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nstageGround = position * .147;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 stageGround;")
      .replace("#include <color_fragment>", [
        "#include <color_fragment>",
        "float apron = smoothstep(11.4, 16.2, length(stageGround.xz));",
        "float foothill = 1.0 - smoothstep(.35, 1.42, stageGround.y);",
        "float perimeter = smoothstep(13.9, 15.0, max(abs(stageGround.x), abs(stageGround.z)));","diffuseColor.a *= 1.0 - max(perimeter, apron * foothill);"
      ].join("\n"));
  };
}

// 加载两条宽缓支脊的原山模型，五条色带沿各自的岩脊到顶。
async function Hn() {
  const decoder = new DRACOLoader().setDecoderPath(new URL("./draco/", import.meta.url).href).setWorkerLimit(1);
  const modelTask = new Vt().setDRACOLoader(decoder)
    .loadAsync("./models/purple-grade-mountain-20261110.glb").finally(() => decoder.dispose());
  const [model, routeResponse] = await Promise.all([
    modelTask,
    fetch("./models/purple-grade-mountain-20261110-routes.json"),
  ]);
  if (!routeResponse.ok) throw new Error("原山体的赛道坐标加载失败");
  model.scene.userData.raceTerrain = await routeResponse.json();
  return model.scene;
}
class On{constructor(e,t,atlas){this.renderer=new Pt({alpha:!0,antialias:!0,preserveDrawingBuffer:!0}),this.renderer.setSize(G,I,!1),this.renderer.setClearColor(0,0),this.renderer.outputColorSpace=F,this.renderer.toneMapping=Ft,this.renderer.toneMappingExposure=.88,this.scene=new Ht,this.scene.fog=new Dt("#40698c",47,65),this.root=new ee,this.scene.add(this.root),this.camera=new We(29,G/I,.1,90),this.camera.position.set(-27,13.8,-22),this.camera.lookAt(0,4.3,0),this.camera.zoom=1.17,this.camera.setViewOffset(G,I,-62,0,G,I),this.scene.add(new Gt("#e1efff","#497295",.93));const s=new ue("#ffe9cd",2.22);s.position.set(-17,19,16),this.scene.add(s);const n=new ue("#a5d5ff",.70);n.position.set(12,9,-7),this.scene.add(n),t.traverse(r=>{r.isMesh&&prepareSourceTerrain(r)}),this.root.add(t),this.composite=Object.assign(document.createElement("canvas"),{width:G,height:I}),this.glowMap=this.glowTexture(),this.paths=t.userData.raceTerrain.ribbons.map(createRouteSpine),this.routeStarts=t.userData.raceTerrain.ribbons.map((sections,index)=>t.userData.raceTerrain.scoreStarts[index]/(sections.length-1)),this.routes=t.userData.raceTerrain.ribbons.map((r,a)=>this.buildRoute(r,q[a],a,t.userData.raceTerrain.scoreStarts[a])),this.ground=stageGroundSampler(t.userData.raceTerrain.ground),this.flagSlots=t.userData.raceTerrain.flagSlots.map(point=>new N(...point)),this.actions=[0,1,2].map(index=>{const frame=actionFrame(atlas,index);const texture=new Q(frame.image);texture.colorSpace=F;texture.userData={aspect:frame.aspect,foot:frame.foot};return {...frame,texture};}),this.summitFlags=q.map((color,index)=>makeSummitFlag(color,index)),this.summitFlags.forEach(flag=>this.root.add(flag.group)),this.summit=new N(...t.userData.raceTerrain.summit),this.drawMinimap=createTerrainMinimap(this.renderer,this.ground,this.summit,this.paths,q),this.markers=q.map((_color,index)=>this.buildMascot(e,index));const i=new Q(e.trophy);i.colorSpace=F,this.cup=new z(new X({map:i,transparent:!0,depthWrite:!1,toneMapped:!1})),this.cup.center.set(.5,0),/* 保留原奖杯高度，按素材宽高比补偿山体横向缩放。 */this.cup.scale.set(1.18*e.trophy.width/e.trophy.height/MOUNTAIN_SPREAD,1.18,1),this.cup.position.copy(this.summit),this.cup.renderOrder=4,this.cupGlow=new z(new X({map:this.glowMap,color:"#ffce70",transparent:!0,blending:Ut,depthWrite:!1,toneMapped:!1})),this.cupGlow.position.copy(this.summit).add(new N(0,.52,0)),this.cupGlow.scale.set(2.7/MOUNTAIN_SPREAD,2.7,1),this.cupGlow.renderOrder=3,this.flag=new $(new Bt(.16),new v({color:"#ffde94",toneMapped:!1})),this.flag.position.copy(this.summit).add(new N(0,.26,0)),this.root.add(this.flag,this.cupGlow,this.cup),this.reset()}glowTexture(){const e=Object.assign(document.createElement("canvas"),{width:64,height:64}),t=e.getContext("2d"),s=t.createRadialGradient(32,32,0,32,32,31);return s.addColorStop(0,"#fff"),s.addColorStop(.26,"#ffffffb0"),s.addColorStop(.57,"#ffffff35"),s.addColorStop(1,"#fff0"),t.fillStyle=s,t.fillRect(0,0,64,64),new Q(e)}

// 登顶事件和计分状态分开保存。插好的旗帜会一直保留到第三关重置。
queueFinish(index,at,reduced) {
  const poseAt=at+(reduced?0:620);
  this.finishes.set(index,{at:poseAt,landingAt:at,reduced,anchor:null,order:this.finishes.size,framed:false});
  return poseAt+(reduced?0:SUMMIT_RETURN_END*1000);
}
isFinishing(now) {
  return [...this.finishes.values()].some(finish=>!finish.reduced&&now<finish.at+SUMMIT_RETURN_END*1000);
}
summitAction(index,now,clock) {
  const finish=this.finishes.get(index);
  if (!finish || now<finish.landingAt) return null;
  if (!finish.framed) {
    this.focusSummit();
    finish.framed=true;
  }
  if (now<finish.at) return null;
  const phase=summitPhase(finish.reduced?SUMMIT_RETURN_END+3:(now-finish.at)/1000);
  const end=this.paths[index].getPointAt(1);
  const flag=this.summitFlags[index];
  if (!finish.anchor) {
    // 脊肩坐标由 Blender 射线取自原峰顶。第一面旗展开向左，第二面向右。
    const right=new N(-.63167,0,.77524);
    finish.anchor=this.flagSlots[finish.order].clone();
    finish.actorSpot=finish.anchor.clone().addScaledVector(right,.62);
    finish.actorSpot.y=this.ground(finish.actorSpot.x,finish.actorSpot.z)+.10;
  }
  const anchor=finish.anchor;
  const camera=this.root.worldToLocal(this.camera.position.clone());
  flag.group.visible=true;
  flag.group.position.copy(anchor); flag.group.scale.x=finish.order===0?-1:1;
  flag.group.position.y+=(1-phase.press)*.64;
  flag.group.rotation.set(0,Math.atan2(camera.x-anchor.x,camera.z-anchor.z),.21*(1-phase.press),"YXZ");
  flag.group.updateMatrixWorld(true);
  flag.clock(phase.planted?clock:clock*.32);
  const actor=end.clone().lerp(finish.actorSpot,_(K((now-finish.at)/330)));
  actor.y=this.ground(actor.x,actor.z)+.10-.085*phase.press+.45*phase.absorb;
  return {...phase,actor,flagSpot:this.project(anchor)};
}


buildRoute(sections, color, index, startSection) {
  const {geometry, material, uniforms} = createRouteBand(sections, color, index, startSection);
  const ribbon = new $(geometry, material);
  const marker = new z(new X({color, map:this.glowMap, transparent:true, depthWrite:false, toneMapped:false}));
  marker.scale.set(.45/MOUNTAIN_SPREAD,.45,1);
  marker.renderOrder=2;
  this.root.add(ribbon,marker);
  return {uniforms,marker};
}
// 山上的公仔靠旗色对应队伍，编号统一留在底座信息区。
buildMascot(art, index) {
  const textures = Array.from({length: 3}, (_, pose) => {
    const sheet = pose === 0 ? art.flags : art.expressions;
    const frame = pose === 0 ? art.frames[index] : art.expressionFrames[(pose === 1 ? 0 : 2) * 5 + index];
    const width = frame.right - frame.left + 1;
    const height = frame.bottom - frame.top + 1;
    const canvas = Object.assign(document.createElement("canvas"), {width: Math.round(240 * width / height), height: 240});
    const ctx = canvas.getContext("2d", {willReadFrequently: true});
    ctx.drawImage(sheet, frame.left, frame.top, width, height, 0, 0, canvas.width, canvas.height);
    const texture = new Q(canvas);
    texture.colorSpace = F;
    texture.userData.aspect = width / height;
    texture.userData.foot = mascotFoot(ctx, canvas.width, canvas.height);
    return texture;
  });
  const sprite = new z(new X({
    map: textures[0], transparent: true, depthWrite: false, sizeAttenuation: false, toneMapped: false,
  }));
  sprite.center.set(.5, 0);
  sprite.renderOrder = 5;
  this.root.add(sprite);
  return {sprite, textures};
}
focus(index) {
  // 路线绕山等分。自动镜头选择最短转角，将当前队伍所在岩脊转向观众。
  const point=this.paths[index].getPointAt(In(this.routeStarts[index],1,.25)).sub(this.summit);
  const bearing=Math.atan2(point.x,point.z);
  const cameraBearing=Math.atan2(this.camera.position.x,this.camera.position.z);
  const delta=cameraBearing-bearing-this.yaw;
  this.turnTo(this.yaw+Math.atan2(Math.sin(delta),Math.cos(delta)));
}
focusSummit() {
  // 双旗插在原峰顶的左右脊肩，插旗前回到能够看见两面旗的视角。
  const home=Math.round(this.yaw/(Math.PI*2))*Math.PI*2;
  if(this.targetYaw!==home) this.turnTo(home);
}
rotate(e){this.turnTo(this.targetYaw+e*Math.PI/3)}turnTo(e){this.fromYaw=this.yaw,this.targetYaw=e,this.turnAt=performance.now()}reset(){this.yaw=0,this.fromYaw=0,this.targetYaw=0,this.turnAt=0,this.lastEvent=null,this.finishes=new Map,this.summitFlags.forEach(flag=>{flag.group.visible=false})}project(e){const t=this.root.localToWorld(e.clone()).project(this.camera);return{x:(t.x+1)*G/2,y:Fe+(1-t.y)*I/2}}
render(ctx,clock,teams,event,{arrival=1,mountainArrival=arrival,peopleAlpha=1,trophyReveal=0}={}) {
  const now=performance.now();
  if(event&&event!==this.lastEvent) this.focus(event.index,event.old/100);
  this.lastEvent=event;
  this.yaw=In(this.fromYaw,this.targetYaw,_((now-this.turnAt)/620));
  // 山体的慢起、放大和收势使用独立的时间轴，底座仍按自己的入场时间绘制。
  const reveal=Ze(mountainArrival,.32,0,.68,1);
  const progress=teams.map((team,index)=>Sn(team.score,event?.index===index?event:null,now));
  const active=event?.index??-1;
  const mountainScale=.035+.965*reveal;
  this.root.scale.set(mountainScale*MOUNTAIN_SPREAD,mountainScale,mountainScale*MOUNTAIN_SPREAD);
  this.root.rotation.y=this.yaw+(1-reveal)*Math.PI*1.2;
  this.root.position.y=-(1-reveal)*.75;
  this.flag.visible=trophyReveal<=0;
  this.cup.visible=trophyReveal>0;
  this.cup.material.opacity=_(trophyReveal/.5);
  this.cup.position.y=this.summit.y+.15*_(trophyReveal);
  this.cupGlow.visible=this.cup.visible;
  this.cupGlow.material.opacity=_(trophyReveal)*(.43+.07*Math.sin(clock*2));
  this.root.updateMatrixWorld(true);
  this.camera.updateMatrixWorld();

  const spriteHeight=ke(ne,this.camera,I);
  const result=progress.map((score,index)=>{
    const fraction=K(score.progress/100);
    const {uniforms,marker}=this.routes[index];
    // 完整色带包含山脚引道，角色与亮灯进度从底座上方的同一接入点开始。
    const courseFraction=In(this.routeStarts[index],1,fraction);
    const location=this.paths[index].getPointAt(courseFraction);
    const action=this.summitAction(index,now,clock);
    uniforms.raceClock.value=clock;
    uniforms.raceProgress.value=fraction;
    marker.position.copy(location);
    marker.visible=reveal>.5&&!action;
    marker.material.opacity=index===active?1:.72;

    const {sprite,textures}=this.markers[index];
    const current=index===active;
    const travel=current&&score.travel>0&&score.travel<1;
    const frame=action?this.actions[action.pose].texture:textures[current?(event.new>event.old?1:2):0];
    const actor=action?.actor??location;
    const transferAlpha=_(K((score.handoff-.56)/.44));
    const atSummit=action? action.summitAlpha:transferAlpha;
    sprite.material.map=frame;
    sprite.center.set(...frame.userData.foot);
    // 公仔面向镜头，抵消山脚加宽对贴图宽度的影响。
    sprite.scale.set(spriteHeight*frame.userData.aspect/MOUNTAIN_SPREAD,spriteHeight,1);
    sprite.material.rotation=action?-.12*action.press*(1-action.absorb)*(action.planted?0:1)
      :travel?Math.sin(score.travel*25)*.045:0;
    sprite.position.copy(actor);
    if(travel&&!action) sprite.position.y+=.037*Math.abs(Math.sin(score.travel*32));
    sprite.material.opacity=peopleAlpha*atSummit;
    sprite.visible=atSummit>.01&&(!!action||score.progress>.05||current);
    return {...score,...this.project(actor),action,courseFraction};
  });
  this.renderer.render(this.scene,this.camera);
  const composite=this.composite.getContext("2d");
  composite.clearRect(0,0,G,I);
  composite.drawImage(this.renderer.domElement,0,0);
  // 山脚在底座后融入舞台，遮住三维画布下缘的直线接缝。
  const floorFade=composite.createLinearGradient(0,I-64,0,I);
  floorFade.addColorStop(0,"#fff");
  floorFade.addColorStop(1,"#fff0");
  composite.save();
  composite.globalCompositeOperation="destination-in";
  composite.fillStyle=floorFade;
  composite.fillRect(0,0,G,I);
  composite.restore();
  ctx.save();
  ctx.globalAlpha=_(arrival/.14);
  ctx.save();
  ctx.translate(646,914);
  ctx.scale(1,.160);
  const ground=ctx.createRadialGradient(0,0,42,0,0,555);
  ground.addColorStop(0,"#061d4b9a");
  ground.addColorStop(.65,"#154a8364");
  ground.addColorStop(1,"#0e417300");
  ctx.fillStyle=ground;
  ctx.fillRect(-560,-560,1120,1120);
  ctx.restore();
  ctx.drawImage(this.composite,0,Fe);
  const peak=this.project(this.summit);
  drawSummitHundred(ctx,peak.x,peak.y,K((arrival-.75)/.25)*(1-K(trophyReveal)));
  ctx.restore();
  this.drawMinimap(ctx,result.map(team=>team.progress>0?team.courseFraction*100:0),active,_((arrival-.65)/.35),clock);
  return result;
}

dispose(){const e=new Set,t=new Set,s=new Set([this.glowMap]);this.scene.traverse(n=>{n.geometry&&e.add(n.geometry),n.material&&(t.add(n.material),n.material.map&&s.add(n.material.map))}),this.markers.flatMap(n=>n.textures).forEach(n=>s.add(n)),this.actions.forEach(frame=>s.add(frame.texture)),e.forEach(n=>n.dispose()),t.forEach(n=>n.dispose()),s.forEach(n=>n.dispose()),this.renderer.dispose(),this.renderer.forceContextLoss()}}class Dn extends $e {
  setExpressions(expressions,terrain,actions) {
    super.setExpressions(expressions);
    this.world=new On(this,terrain,actions);
    this.animateScore=!matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  reset(){this.world.reset();}
  queueSummit(index,at,reduced){return this.world.queueFinish(index,at,reduced);}
  isSummitBusy(now){return this.world.isFinishing(now);}

  render(ctx,clock,teams,event,options={}) {
    const {arrival=1,textAlpha=1,peopleAlpha=1,beamTime=-1}=options;
    const states=this.world.render(ctx,clock,teams,event,options);
    ctx.save();
    ctx.globalAlpha=_((arrival-.44)/.56);
    ctx.fillStyle=this.gradient(ctx,0,932,0,1152,[[0,"#051a3800"],[.42,"#0b386036"],[1,"#051e4aab"]]);
    ctx.fillRect(0,932,1280,220);
    ctx.restore();

    states.forEach((state,index)=>{
      const x=Re(index);
      const y=948+et;
      const color=q[index];
      const {handoff,action}=state;
      const moving=event?.index===index;
      // 山体版底座以固定六边形呼吸光标识队伍，出发后也保持干净。
      this.pedestal(ctx,index,clock,_(arrival/.15),K((arrival-index*.045)/(1-index*.045)),true);
      this.tractorBeam(ctx,index,beamTime);
      // 与山体版顶面光边留出间距，编号和队名排到六边形下方。
      this.teamLabel(ctx,index,teams[index],state.progress,textAlpha,true);

      if(action) {
        drawPlantImpact(ctx,action.flagSpot.x,action.flagSpot.y,color,action.impact);
        drawSummitBeam(ctx,state.x,state.y,color,action.beam,clock);
        if(action.returnAge>=0) {
          this.tractorBeam(ctx,index,action.returnAge+index*.08);
          drawReturnedMascot(ctx,x,y,this.world.actions[0],ne,action.reveal*peopleAlpha);
        }
      } else {
        const dockAlpha=peopleAlpha*(1-_(K(handoff/.42)));
        const pose=moving?(event.new>event.old?"cheer":"encourage"):"idle";
        if(dockAlpha>.01) this.mascot(ctx,index,{x,y,height:ne},clock,dockAlpha,0,pose);
        if(moving&&handoff>.34&&handoff<1) {
          const flash=Math.sin((handoff-.34)/.66*Math.PI)*.48;
          drawSummitBeam(ctx,state.x,state.y,color,flash,clock);
        }
      }
      if(moving) this.scoreDelta(ctx,event,state.age,x,textAlpha);
    });
  }

// 反馈钉在该队底座的分数左侧，加分上跳、减分下沉，始终跟着同一个分数读数。
scoreDelta(ctx, event, age, x, textAlpha) {
  const gain = event.new > event.old;
  const label = (gain ? "+" : "−") + Math.abs(event.new - event.old);
  const time = K(age / event.duration);
  const motion = this.animateScore;
  const opacity = textAlpha * (motion ? _(K(age / .105)) * (1 - _(K((time - .67) / .33))) : 1);
  if (opacity <= 0) return;

  const direction = gain ? -1 : 1;
  const hop = motion ? Math.sin(Math.PI * K(age / .42)) : 0;
  const scale = motion ? .68 + .32 * _(K(age / .22)) + .21 * hop : 1;
  const color = gain ? "#91f8c3" : "#ffb3cd";
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(x - 65, 1080 + et + direction * hop * (gain ? 17 : 12));
  ctx.scale(scale, scale);
  ctx.font = '800 25px Arial,sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const width = Math.ceil(ctx.measureText(label).width) + 19;
  const tint = ctx.createLinearGradient(0, -17, 0, 17);
  tint.addColorStop(0, gain ? "#176754" : "#703450");
  tint.addColorStop(1, "#091c3a");
  ctx.fillStyle = tint;
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 5 + 12 * hop;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(-width, -17, width, 34, 9);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = gain ? "#ecfff3" : "#fff2f7";
  ctx.fillText(label, -width / 2, 1);

  if (motion && age < .42) {
    // 小光点沿弹跳方向散开，静止后只留下清晰的加减分数字。
    const scatter = K(age / .42);
    ctx.globalAlpha *= Math.sin(Math.PI * scatter);
    ctx.fillStyle = color;
    for (let index = 0; index < 5; index++) {
      const spread = index - 2;
      const dx = -width / 2 + spread * (6 + scatter * 8);
      const dy = direction * (17 + scatter * (6 + (2 - Math.abs(spread)) * 5));
      ctx.beginPath();
      ctx.ellipse(dx, dy, index % 2 ? 1.5 : 2, 2.8, spread * .24, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
dispose(){this.world.dispose()}}export{Dn as MountainStage,Hn as loadTianduTerrain};
