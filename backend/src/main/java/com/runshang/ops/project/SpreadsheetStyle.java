package com.runshang.ops.project;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.FillPatternType;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.IndexedColors;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.VerticalAlignment;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.util.CellRangeAddress;

/** 表格样式白名单，限制尺寸、颜色和格式，不执行工作簿公式。 */
final class SpreadsheetStyle {
    private final CellStyle header;
    private final CellStyle odd;
    private final CellStyle even;
    private final int height;

    SpreadsheetStyle(Workbook workbook, int height) {
        this.height = height;
        Font normal = workbook.createFont();
        normal.setFontName("微软雅黑");
        normal.setFontHeightInPoints((short)11);
        Font bold = workbook.createFont();
        bold.setFontName("微软雅黑");
        bold.setFontHeightInPoints((short)11);
        bold.setBold(true);
        bold.setColor(IndexedColors.WHITE.getIndex());
        this.header = workbook.createCellStyle();
        this.header.setFont(bold);
        this.header.setFillForegroundColor(IndexedColors.DARK_TEAL.getIndex());
        this.header.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        this.header.setVerticalAlignment(VerticalAlignment.CENTER);
        this.header.setWrapText(true);
        this.odd = workbook.createCellStyle();
        this.odd.setFont(normal);
        this.odd.setVerticalAlignment(VerticalAlignment.CENTER);
        this.odd.setWrapText(true);
        this.even = workbook.createCellStyle();
        this.even.cloneStyleFrom(this.odd);
        this.even.setFillForegroundColor(IndexedColors.GREY_25_PERCENT.getIndex());
        this.even.setFillPattern(FillPatternType.SOLID_FOREGROUND);
    }

    void header(Sheet sheet, List<SpreadsheetLayoutService.Column> columns, int headerHeight) {
        sheet.setDefaultRowHeightInPoints(this.height);
        Row row = sheet.createRow(0);
        row.setHeightInPoints(headerHeight);

        for (int i = 0; i < columns.size(); i++) {
            Cell cell = row.createCell(i);
            cell.setCellValue(columns.get(i).label());
            cell.setCellStyle(this.header);
            sheet.setColumnWidth(i, columns.get(i).width() * 256);
        }

        sheet.createFreezePane(0, 1);
        sheet.setAutoFilter(new CellRangeAddress(0, 0, 0, columns.size() - 1));
        sheet.setFitToPage(true);
        sheet.getPrintSetup().setLandscape(true);
        sheet.getPrintSetup().setFitWidth((short)1);
        sheet.getPrintSetup().setFitHeight((short)0);
        sheet.setRepeatingRows(new CellRangeAddress(0, 0, -1, -1));
    }

    void row(Sheet sheet, int index, List<SpreadsheetLayoutService.Column> columns, Map<String, Object> values) {
        Row row = sheet.createRow(index);
        int lines = 1;

        for (int i = 0; i < columns.size(); i++) {
            SpreadsheetLayoutService.Column col = columns.get(i);
            String text = Objects.toString(values.get(col.key()), "");
            Cell cell = row.createCell(i);
            cell.setCellValue(text);
            cell.setCellStyle(index % 2 == 0 ? this.even : this.odd);
            int measured = Arrays.stream(text.split("\\R", -1))
                .mapToInt(v -> v.codePoints().map(c -> c > 255 ? 2 : 1).sum())
                .map(n -> Math.max(1, (int)Math.ceil((double)n / Math.max(6, col.width() - 2))))
                .sum();
            lines = Math.max(lines, measured);
        }

        row.setHeightInPoints(Math.min(180, Math.max(this.height, lines * 16 + 10)));
    }

    void finish(Sheet sheet, List<SpreadsheetLayoutService.Column> columns) {
        sheet.setAutoFilter(new CellRangeAddress(0, sheet.getLastRowNum(), 0, columns.size() - 1));
    }

    static List<SpreadsheetLayoutService.Column> columns(String... headers) {
        return Arrays.stream(headers).map(key -> new SpreadsheetLayoutService.Column(key, key, SpreadsheetLayoutService.width(key), true)).toList();
    }
}
