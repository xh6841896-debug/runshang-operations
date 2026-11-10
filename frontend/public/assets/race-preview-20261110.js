// 沿用原三个版本入口，山体版独立加载已验收的新版模块与模型。
const mountain = new URLSearchParams(location.search).get('variant') === 'tiandu';
void import(mountain ? './race-mountain-20261110/index-animation-local.js' : './index-Dl4GX-gj.js');
