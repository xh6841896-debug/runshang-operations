import { translateUi, dateLocale } from "../locales";

// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。
import { downloadToolFile } from '../components/art/toolkit/download';

/** 只导出调用方已经授权读取的当前行及可见列。文本始终写成字符串，不执行公式、链接或宏。 */
export async function downloadTableExcel(name:string,headers:string[],rows:unknown[][],context:{filters:string;range:string}){
 const ExcelJS=await import('exceljs');
 const workbook=new ExcelJS.Workbook();workbook.creator='润商网络';workbook.created=new Date();
 const sheet=workbook.addWorksheet(translateUi('清单'),{views:[{state:'frozen',ySplit:5}],pageSetup:{orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0}});
 sheet.addRow([translateUi('生成时间'),new Date().toLocaleString(dateLocale(),{timeZone:'Asia/Shanghai',hour12:false})]);sheet.addRow([translateUi('筛选条件'),translateUi(context.filters)]);sheet.addRow([translateUi('数据口径'),translateUi(context.range)]);sheet.addRow([]);
 const heading=sheet.addRow(headers.map(header=>translateUi(header)));heading.font={bold:true,color:{argb:'FFFFFFFF'}};heading.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF5D87FF'}};heading.height=30;
 for(const row of rows)sheet.addRow(row.map(value=>value==null?'':String(value)));
 sheet.columns.forEach((column,index)=>{column.width=Math.min(48,Math.max(16,(headers[index]?.length||6)*2+8));column.numFmt='@';column.alignment={vertical:'middle',wrapText:true};});
 if(headers.length)sheet.autoFilter={from:{row:5,column:1},to:{row:5,column:headers.length}};
 sheet.eachRow((row,index)=>{if(index>5){row.height=32;row.font={size:11};if(index%2===0)row.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF9FAFB'}};}});
 const bytes=new Uint8Array(await workbook.xlsx.writeBuffer());
 downloadToolFile(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),translateUi(name)+'.xlsx');
}
