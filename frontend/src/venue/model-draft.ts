import type { PlanPoint } from './blueprint';
import type { BlueprintRecognition } from './blueprint-recognition';
import type { ModelBlueprint } from './blueprint-model';

/** 未闭合轮廓与识图依据保存为员工私有草稿；图片只保存已扫描私有素材的标识，不保存临时URL。 */
export interface ModelDraft {
  image?: {id:string;name:string;width:number;length:number};
  scaled?: {width:number;length:number};
  recognition?: BlueprintRecognition;
  modelResult?: ModelBlueprint;
  draft:PlanPoint[];
  tool:'scale'|'outline'|'wall'|'opening'|'erase'|'inspect';
  actual?:number;
  thickness:number;
  step:number;
  completed:number;
  pending:boolean;
  verified:boolean;
  deepSeek:boolean;
  source?:'model'|'manual';
}
