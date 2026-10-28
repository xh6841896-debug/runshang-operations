package com.runshang.ops.project;

import static org.assertj.core.api.Assertions.*;
import java.util.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;

/** 实际工作簿校验列顺序、文本单元格和舒适排版，避免只验证生成方法被调用。 */
class SpreadsheetLayoutTest {
    // 非法配置在进入服务之前返回字段校验错误，不让空列触发服务端异常。
    @Test void nullColumnIsRejectedAtTheRequestBoundary() {
        try(var factory=jakarta.validation.Validation.buildDefaultValidatorFactory()) {
            var input=new SpreadsheetLayoutService.Input(0,new SpreadsheetLayoutService.Configuration(30,34,Arrays.asList((SpreadsheetLayoutService.Column)null)));
            assertThat(factory.getValidator().validate(input)).isNotEmpty();
        }
    }
    @Test void columnOrderAndRequiredFieldsAreEnforced() {
        assertThat(SpreadsheetLayoutService.required("ONLINE",new com.fasterxml.jackson.databind.ObjectMapper().createArrayNode())).contains("姓名");
        var config=new SpreadsheetLayoutService.Configuration(32,38,List.of(new SpreadsheetLayoutService.Column("手机号","联系电话",28,true),new SpreadsheetLayoutService.Column("姓名","参会姓名",24,true),new SpreadsheetLayoutService.Column("职务","职务",20,false)));
        assertThat(SpreadsheetLayoutService.resolve(List.of("姓名","手机号","职务"),config,List.of("姓名"))).extracting(SpreadsheetLayoutService.Column::key).containsExactly("手机号","姓名");
        var invalid=new SpreadsheetLayoutService.Configuration(30,34,List.of(new SpreadsheetLayoutService.Column("姓名","姓名",20,false)));
        assertThatThrownBy(()->SpreadsheetLayoutService.resolve(List.of("姓名"),invalid,List.of("姓名"))).hasMessageContaining("必须保留");
        var collision=new SpreadsheetLayoutService.Configuration(30,34,List.of(new SpreadsheetLayoutService.Column("姓名","score",24,true)));
        assertThatThrownBy(()->SpreadsheetLayoutService.resolve(List.of("姓名","score"),collision,List.of())).hasMessageContaining("重名");
    }
    @Test void workbookPreservesTextAndWrapsLongValues() throws Exception {
        try(var workbook=new XSSFWorkbook()) {
            var style=new SpreadsheetStyle(workbook,32);var sheet=workbook.createSheet("数据");var columns=SpreadsheetStyle.columns("姓名","手机号","执行结果");style.header(sheet,columns,38);
            style.row(sheet,1,columns,Map.of("姓名","=1+1","手机号","013800000000","执行结果","长文本".repeat(30)));
            style.finish(sheet,columns);assertThat(sheet.getCTWorksheet().getAutoFilter().getRef()).isEqualTo("A1:C2");
            assertThat(sheet.getRow(0).getHeightInPoints()).isEqualTo(38);assertThat(sheet.getColumnWidth(1)).isGreaterThanOrEqualTo(20*256);
            assertThat(sheet.getRow(1).getCell(0).getCellType()).isEqualTo(org.apache.poi.ss.usermodel.CellType.STRING);
            assertThat(sheet.getRow(1).getCell(1).getStringCellValue()).startsWith("0");assertThat(sheet.getRow(1).getCell(2).getCellStyle().getWrapText()).isTrue();assertThat(sheet.getRow(1).getHeightInPoints()).isGreaterThan(32);
        }
    }
}
