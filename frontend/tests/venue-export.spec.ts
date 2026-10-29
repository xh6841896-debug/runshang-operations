import { describe, expect, it, vi } from 'vitest';
import { canvasPng, venueExportSize } from '../src/venue/export';
import { layoutSvg, newDocument } from '../src/venue/layout';

/** 像素尺寸按几何比例计算，覆盖小场地、横向和方形画面；下载文件由真实浏览器另行验证。 */
describe('场地超高清导出',()=>{
  it.each([
    [14,20,2688,3840],
    [16,9,3840,2160],
    [1,1,3840,3840],
    [400,200,3840,1920],
  ])('画面 %s × %s 保持比例并使用 4K 长边',(width,height,pixelWidth,pixelHeight)=>{
    expect(venueExportSize(width,height)).toEqual({width:pixelWidth,height:pixelHeight});
  });
  it('按目标尺寸直接生成 SVG 光栅源，矢量下载的默认比例和文本转义保持一致',()=>{
    const document=newDocument();document.name='场地 <script>';
    expect(layoutSvg(document)).toContain('width="1120" height="1600"');
    const source=layoutSvg(document,venueExportSize(14,20));expect(source).toContain('width="2688" height="3840"');expect(source).toContain('viewBox="-1 -1 14 20"');expect(source).toContain('&lt;script&gt;');
  });
  it('画布编码失败应明确报错，不能生成空文件并假报导出成功',async()=>{
    const canvas=document.createElement('canvas');vi.spyOn(canvas,'toBlob').mockImplementation(callback=>callback(null));
    await expect(canvasPng(canvas)).rejects.toThrow('超高清图片生成失败');
  });
});
