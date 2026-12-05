package com.runshang.ops.project.files;

import com.runshang.ops.common.exception.ApiException;
import java.io.*;
import java.nio.*;
import java.nio.charset.*;
import java.util.*;
import java.util.zip.*;
import org.apache.poi.poifs.filesystem.*;
import org.springframework.http.HttpStatus;

/** 扩展名只选择验证器；真实容器标识、宏和压缩边界都在服务端检查，浏览器声明不构成信任。 */
final class FileContentChecks {
    private FileContentChecks() {}
    static final Map<String,String> MIME=Map.ofEntries(
        Map.entry("pdf","application/pdf"),Map.entry("doc","application/msword"),Map.entry("xls","application/vnd.ms-excel"),Map.entry("ppt","application/vnd.ms-powerpoint"),
        Map.entry("docx","application/vnd.openxmlformats-officedocument.wordprocessingml.document"),Map.entry("xlsx","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),Map.entry("pptx","application/vnd.openxmlformats-officedocument.presentationml.presentation"),
        Map.entry("png","image/png"),Map.entry("jpg","image/jpeg"),Map.entry("jpeg","image/jpeg"),Map.entry("webp","image/webp"),Map.entry("gif","image/gif"),Map.entry("bmp","image/bmp"),Map.entry("tif","image/tiff"),Map.entry("tiff","image/tiff"),
        Map.entry("mp3","audio/mpeg"),Map.entry("wav","audio/wav"),Map.entry("m4a","audio/mp4"),Map.entry("mp4","video/mp4"),Map.entry("mov","video/quicktime"),Map.entry("webm","video/webm"),
        Map.entry("txt","text/plain"),Map.entry("md","text/markdown"),Map.entry("csv","text/csv"),Map.entry("zip","application/zip"),Map.entry("rar","application/vnd.rar"),Map.entry("7z","application/x-7z-compressed"));
    static boolean signature(byte[] bytes,String ext) {
        return switch(ext) {
            case "pdf" -> ascii(bytes,0,"%PDF-");
            case "png" -> prefix(bytes,137,80,78,71,13,10,26,10);
            case "jpg","jpeg" -> prefix(bytes,255,216,255);
            case "gif" -> ascii(bytes,0,"GIF87a") || ascii(bytes,0,"GIF89a");
            case "bmp" -> ascii(bytes,0,"BM");
            case "tif","tiff" -> prefix(bytes,73,73,42,0) || prefix(bytes,77,77,0,42);
            case "webp" -> ascii(bytes,0,"RIFF") && ascii(bytes,8,"WEBP");
            case "doc","xls","ppt" -> prefix(bytes,208,207,17,224,161,177,26,225);
            case "docx","xlsx","pptx","zip" -> prefix(bytes,80,75,3,4);
            case "mp3" -> ascii(bytes,0,"ID3") || bytes.length>2 && (bytes[0]&255)==255 && (bytes[1]&224)==224;
            case "wav" -> ascii(bytes,0,"RIFF") && ascii(bytes,8,"WAVE");
            case "mp4","m4a" -> bytes.length>=16 && ascii(bytes,4,"ftyp");
            case "mov" -> bytes.length>=16 && (ascii(bytes,4,"ftyp") || ascii(bytes,4,"moov") || ascii(bytes,4,"mdat"));
            case "webm" -> prefix(bytes,26,69,223,163) && new String(bytes,0,Math.min(bytes.length,4096),StandardCharsets.ISO_8859_1).contains("webm");
            case "rar" -> prefix(bytes,82,97,114,33,26,7,0) || prefix(bytes,82,97,114,33,26,7,1,0);
            case "7z" -> prefix(bytes,55,122,188,175,39,28);
            case "txt","md","csv" -> text(bytes);
            default -> false;
        };
    }
    static void inspect(byte[] bytes,String ext,Set<String> allowed,long max) throws IOException {
        if(Set.of("doc","xls","ppt").contains(ext)) {
            try(var fs=new POIFSFileSystem(new ByteArrayInputStream(bytes))) {
                String stream=ext.equals("doc")?"WordDocument":ext.equals("ppt")?"PowerPoint Document":"Workbook";
                if(!fs.getRoot().hasEntry(stream) && !(ext.equals("xls") && fs.getRoot().hasEntry("Book"))) reject("Office 内容与扩展名不一致");
                legacy(fs.getRoot(),0);
                if(ext.equals("doc")) wordBinary(fs.getRoot());
                if(ext.equals("xls")) excelBinary(fs.getRoot());
                if(ext.equals("ppt")) powerpointBinary(fs.getRoot());
            }
        }
        if(ext.equals("zip")) archive(bytes,allowed,max);
    }
    /** FIB 标识和目录流验证真实 Word 97–2003 格式；加密的原文无法交给扫描器完整检查。 */
    private static void wordBinary(DirectoryNode root) throws IOException {
        if(!(root.getEntry("WordDocument") instanceof DocumentEntry word) || word.getSize()<32)
            reject("Word 文档内容不完整，请重新另存为 DOCX 或 PDF");
        try(var input=root.createDocumentInputStream("WordDocument")) {
            var header=input.readNBytes(32);
            if(header.length!=32)reject("Word 文档内容不完整，请重新另存为 DOCX 或 PDF");
            var fib=ByteBuffer.wrap(header).order(ByteOrder.LITTLE_ENDIAN);
            if(Short.toUnsignedInt(fib.getShort(0))!=0xa5ec) reject("无法识别为 Word 97–2003 文档，请重新另存为 DOCX 或 PDF");
            int flags=Short.toUnsignedInt(fib.getShort(10));
            if((flags&0x0100)!=0) reject("此 Word 文档需要密码才能打开，请解除打开密码后重新保存再上传");
            String table=(flags&0x0200)==0?"0Table":"1Table";
            if(!root.hasEntry(table) || !(root.getEntry(table) instanceof DocumentEntry))
                reject("Word 文档缺少必要内容，请重新另存为 DOCX 或 PDF");
        }
    }
    /** BIFF8 逐记录读取边界及工作表类型，旧式宏工作表与加密记录也不能进入档案。 */
    private static void excelBinary(DirectoryNode root) throws IOException {
        try(var input=root.createDocumentInputStream(root.hasEntry("Workbook")?"Workbook":"Book")) {
            boolean workbook=false,afterEnd=false;
            while(input.available()>0) {
                if(input.available()<4) {
                    if(afterEnd) { excelPadding(input); return; }
                    reject("Excel 文档记录不完整，请重新另存为 XLSX");
                }
                int type=input.readUShort(), size=input.readUShort();
                if(size>input.available())reject("Excel 文档记录不完整，请重新另存为 XLSX");
                if(afterEnd && type==0 && size==0) { excelPadding(input); return; }
                if(type==0x002f)reject("此 Excel 文档需要密码才能打开，请解除打开密码后重新保存再上传");
                if(type==0x0809) {
                    if(size<4)reject("Excel 文档内容不完整，请重新另存为 XLSX");
                    int version=input.readUShort(), kind=input.readUShort();
                    if(kind==0x0040)reject("不允许含 Excel 宏工作表，请另存为不含宏的 XLSX 或 PDF");
                    if(!workbook && (version!=0x0600 || kind!=0x0005))reject("无法识别为 Excel 97–2003 工作簿，请重新另存为 XLSX");
                    workbook=true;size-=4;
                }else if(!workbook)reject("Excel 文档缺少工作簿记录，请重新另存为 XLSX");
                if(type==0x0085) {
                    if(size<6)reject("Excel 工作表记录不完整，请重新另存为 XLSX");
                    input.skipNBytes(5);int sheetType=input.read();size-=6;
                    if(sheetType==1 || sheetType==6)reject("不允许含 Excel 宏工作表，请另存为不含宏的 XLSX 或 PDF");
                }
                input.skipNBytes(size);
                afterEnd=type==0x000a && size==0;
            }
            if(!workbook || !afterEnd)reject("Excel 文档内容不完整，请重新另存为 XLSX");
        }
    }
    // Excel 可在最后一个 EOF 后将 Workbook 流按 OLE 扇区补零，只忽略确实全为零的尾部。
    private static void excelPadding(InputStream input) throws IOException {
        for(byte[] chunk=input.readNBytes(8192);chunk.length>0;chunk=input.readNBytes(8192))
            for(byte value:chunk)if(value!=0)reject("Excel 文档结束后包含无效内容，请重新另存为 XLSX");
    }
    /** 根据旧版 PowerPoint 的用户记录和顶层记录识别加密、宏或作为数据流内嵌的 OLE 对象。 */
    private static void powerpointBinary(DirectoryNode root) throws IOException {
        if(!root.hasEntry("Current User"))reject("PowerPoint 文档缺少必要内容，请重新另存为 PPTX");
        try(var user=root.createDocumentInputStream("Current User");var slide=root.createDocumentInputStream("PowerPoint Document")) {
            if(user.available()<16)reject("PowerPoint 文档内容不完整，请重新另存为 PPTX");
            user.skipNBytes(2);
            int userRecord=user.readUShort();user.skipNBytes(8);
            int marker=user.readInt();
            if(marker==0xf3d1c4df)reject("此 PowerPoint 文档需要密码才能打开，请解除打开密码后重新保存再上传");
            if(userRecord!=0x0ff6 || marker!=0xe391c05f)reject("无法识别为 PowerPoint 97–2003 演示文稿，请重新另存为 PPTX");
            boolean document=false;
            while(slide.available()>0) {
                if(slide.available()<8)reject("PowerPoint 文档记录不完整，请重新另存为 PPTX");
                slide.skipNBytes(2);int type=slide.readUShort();long size=Integer.toUnsignedLong(slide.readInt());
                if(size>slide.available())reject("PowerPoint 文档记录不完整，请重新另存为 PPTX");
                if(type==0x1011 || type==0x2f14)reject("不允许含宏、加密或嵌入对象的 PowerPoint 文件");
                document|=type==0x03e8;
                slide.skipNBytes(size);
            }
            if(!document)reject("PowerPoint 文档缺少演示文稿记录，请重新另存为 PPTX");
        }
    }
    private static void legacy(DirectoryEntry parent,int depth) {
        if(depth>20) reject("Office 嵌套层级过深");
        for(Entry item:parent) {
            String name=item.getName().toLowerCase(Locale.ROOT);
            // Word 常规保存也会留下空 ObjectPool。只有无子项的真实目录属于兼容情况。
            if(name.equals("objectpool") && item instanceof DirectoryEntry directory && directory.getEntryCount()==0) continue;
            if(name.contains("vba") || name.contains("macro") || name.contains("objectpool") || name.contains("encrypted")
                    || name.equals("package") || name.contains("ole10native") || name.equals("ctls") || name.matches("mbd[0-9a-f]{8}"))
                reject("不允许含宏、加密或嵌入对象的 Office 文件");
            if(item.isDirectoryEntry()) legacy((DirectoryEntry)item,depth+1);
        }
    }
    /** ZIP 先限制展开大小和比例；每项仍检查真实格式，拒绝嵌套通用压缩包和脚本/宏伪装。 */
    private static void archive(byte[] bytes,Set<String> allowed,long max) throws IOException {
        long total=0;int count=0;var names=new HashSet<String>();
        try(var zip=new ZipInputStream(new ByteArrayInputStream(bytes))) {
            for(var entry=zip.getNextEntry();entry!=null;entry=zip.getNextEntry()) {
                String path=entry.getName();
                if(++count>500 || !names.add(path) || path.startsWith("/") || path.contains("\\") || path.matches(".*[\\p{Cntrl}].*") || Arrays.stream(path.split("/",-1)).anyMatch(v->v.equals("..") || v.equals("."))) reject("ZIP 路径或条目数无效");
                if(entry.isDirectory()) continue;
                String ext=path.substring(path.lastIndexOf('.')+1).toLowerCase(Locale.ROOT);
                if(!allowed.contains(ext) || Set.of("zip","rar","7z").contains(ext)) reject("ZIP 包含不允许的文件格式或嵌套压缩包");
                byte[] item=zip.readNBytes((int)max+1);total+=item.length;
                if(item.length>max || total>100*1024*1024L || total>bytes.length*100L) reject("ZIP 展开大小或比例超过限制");
                if(!signature(item,ext)) reject("ZIP 内文件内容与扩展名不一致");
                inspect(item,ext,allowed,max);
                if(Set.of("docx","xlsx","pptx").contains(ext)) FileSafety.office(item,ext);
            }
        }
        if(count==0) reject("ZIP 文件为空");
    }
    private static boolean text(byte[] bytes) {
        String value;
        try { value=StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(bytes)).toString(); }
        catch(CharacterCodingException e) { return false; }
        if(value.codePoints().anyMatch(c -> c==0 || c<32 && c!=9 && c!=10 && c!=13)) return false;
        String start=value.stripLeading().toLowerCase(Locale.ROOT);
        return !start.startsWith("#!") && !start.startsWith("<script") && !start.startsWith("<!doctype html") && !start.startsWith("<html") && !start.startsWith("<?php") && !start.startsWith("@echo") && !start.startsWith("powershell ");
    }
    static boolean ascii(byte[] bytes,int offset,String value) { byte[] token=value.getBytes(StandardCharsets.US_ASCII);return offset+token.length<=bytes.length && Arrays.equals(bytes,offset,offset+token.length,token,0,token.length); }
    private static boolean prefix(byte[] bytes,int... values) { if(bytes.length<values.length)return false;for(int i=0;i<values.length;i++)if((bytes[i]&255)!=values[i])return false;return true; }
    static void reject(String message) { throw new ApiException("FILE_REJECTED",message,HttpStatus.BAD_REQUEST); }
}
