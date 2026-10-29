package com.runshang.ops.project;

import java.util.*;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellRangeAddress;

/** 全部生成的工作簿共享阅读排版；长文本换行，身份证明/手机号仍以文本单元格写入，避免公式执行和前导零丢失。 */
final class SpreadsheetStyle {
    private final CellStyle header,odd,even; private final int height;
    SpreadsheetStyle(Workbook workbook,int height) {
        this.height=height;var normal=workbook.createFont();normal.setFontName("微软雅黑");normal.setFontHeightInPoints((short)11);
        var bold=workbook.createFont();bold.setFontName("微软雅黑");bold.setFontHeightInPoints((short)11);bold.setBold(true);bold.setColor(IndexedColors.WHITE.getIndex());
        header=workbook.createCellStyle();header.setFont(bold);header.setFillForegroundColor(IndexedColors.DARK_TEAL.getIndex());header.setFillPattern(FillPatternType.SOLID_FOREGROUND);header.setVerticalAlignment(VerticalAlignment.CENTER);header.setWrapText(true);
        odd=workbook.createCellStyle();odd.setFont(normal);odd.setVerticalAlignment(VerticalAlignment.CENTER);odd.setWrapText(true);
        even=workbook.createCellStyle();even.cloneStyleFrom(odd);even.setFillForegroundColor(IndexedColors.GREY_25_PERCENT.getIndex());even.setFillPattern(FillPatternType.SOLID_FOREGROUND);
    }
    void header(Sheet sheet,List<SpreadsheetLayoutService.Column> columns,int headerHeight) {
        sheet.setDefaultRowHeightInPoints(height);var row=sheet.createRow(0);row.setHeightInPoints(headerHeight);
        for(int i=0;i<columns.size();i++){var cell=row.createCell(i);cell.setCellValue(columns.get(i).label());cell.setCellStyle(header);sheet.setColumnWidth(i,columns.get(i).width()*256);}
        sheet.createFreezePane(0,1);sheet.setAutoFilter(new CellRangeAddress(0,0,0,columns.size()-1));sheet.setFitToPage(true);sheet.getPrintSetup().setLandscape(true);sheet.getPrintSetup().setFitWidth((short)1);sheet.getPrintSetup().setFitHeight((short)0);sheet.setRepeatingRows(new CellRangeAddress(0,0,-1,-1));
    }
    void row(Sheet sheet,int index,List<SpreadsheetLayoutService.Column> columns,Map<String,Object> values) {
        var row=sheet.createRow(index);int lines=1;
        for(int i=0;i<columns.size();i++){var col=columns.get(i);String text=Objects.toString(values.get(col.key()),"");var cell=row.createCell(i);cell.setCellValue(text);cell.setCellStyle(index%2==0?even:odd);int measured=Arrays.stream(text.split("\\R",-1)).mapToInt(v->v.codePoints().map(c->c>255?2:1).sum()).map(n->Math.max(1,(int)Math.ceil(n/(double)Math.max(6,col.width()-2)))).sum();lines=Math.max(lines,measured);}
        row.setHeightInPoints(Math.min(180,Math.max(height,lines*16+10)));
    }
    // 数据写完再设置筛选范围，流式导出也需包含已刷到临时文件的所有数据行。
    void finish(Sheet sheet,List<SpreadsheetLayoutService.Column> columns) {sheet.setAutoFilter(new CellRangeAddress(0,sheet.getLastRowNum(),0,columns.size()-1));}
    static List<SpreadsheetLayoutService.Column> columns(String... headers){return Arrays.stream(headers).map(key->new SpreadsheetLayoutService.Column(key,key,SpreadsheetLayoutService.width(key),true)).toList();}
}
