package com.runshang.ops.project.files;

import static org.assertj.core.api.Assertions.*;
import com.runshang.ops.common.exception.ApiException;
import java.awt.image.BufferedImage;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.concurrent.*;
import java.util.zip.*;
import javax.imageio.ImageIO;
import org.apache.poi.hssf.usermodel.HSSFWorkbook;
import org.apache.poi.poifs.filesystem.POIFSFileSystem;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.mock.web.MockMultipartFile;

/** 本机协议替身只验证客户端拒绝策略及图像清理，不把它当作真实病毒库或存储验收。 */
class FileSafetyTest {
    /** 带编码参数的合法文本仍必须扫描，旧编码文本在送检前提供可执行的转换提示。 */
    @Test void textMimeParametersDoNotPreventScanningAndLegacyEncodingHasRemedy() throws Exception {
        try(var scanner=new Scanner("stream: OK\0",1)) {
            var c=config(scanner.port());
            var safety=new FileSafety(new FileProperties(true,true,c.maxBytes(),Set.of("txt"),c.endpoint(),c.region(),c.bucket(),
                    c.accessKey(),c.secretKey(),false,c.scanHost(),c.scanPort(),c.scanTimeoutMillis(),c.downloadSeconds()));
            var legacy="中文会议纪要".getBytes(java.nio.charset.Charset.forName("GBK"));
            assertThatThrownBy(()->safety.prepare(file("纪要.txt","text/plain",legacy))).hasMessageContaining("另存为 UTF-8");
            var utf8="中文会议纪要".getBytes(StandardCharsets.UTF_8);
            assertThat(safety.prepare(file("纪要.txt","Text/Plain; charset=UTF-8",utf8)).bytes()).isEqualTo(utf8);
            assertThat(scanner.completed()).isEqualTo(1);
        }
    }
    /** 旧 Word 归档保留原件字节，格式、加密和含宏目录分别验证。 */
    @Test void genuineWordBinaryWithoutActiveContentMayBeStored() throws Exception {
        try(var scanner=new Scanner("stream: OK\0",5)) {
            var c=config(scanner.port());
            var safety=new FileSafety(new FileProperties(true,true,c.maxBytes(),Set.of("doc"),c.endpoint(),c.region(),c.bucket(),
                    c.accessKey(),c.secretKey(),false,c.scanHost(),c.scanPort(),c.scanTimeoutMillis(),c.downloadSeconds()));
            var clean=legacyWord(0x0200,true,false,false);
            assertThat(safety.prepare(file("历史方案.doc","application/msword",clean)).bytes()).isEqualTo(clean);
            assertThatThrownBy(()->safety.prepare(file("需密码.doc","application/msword",legacyWord(0x0300,true,false,false)))).hasMessageContaining("解除打开密码");
            assertThatThrownBy(()->safety.prepare(file("含宏.doc","application/msword",legacyWord(0x0200,true,true,false)))).hasMessageContaining("不允许含宏");
            assertThatThrownBy(()->safety.prepare(file("嵌入对象.doc","application/msword",legacyWord(0x0200,true,false,true)))).hasMessageContaining("嵌入对象");
            assertThatThrownBy(()->safety.prepare(file("截断.doc","application/msword",legacyWord(0x0200,false,false,false)))).hasMessageContaining("缺少必要内容");
            assertThatThrownBy(()->safety.prepare(file("错误.doc","application/msword",PDF))).hasMessageContaining("Word 97–2003");
            assertThat(scanner.completed()).isEqualTo(5);
        }
    }
    private static byte[] legacyWord(int flags,boolean table,boolean macros,boolean embedded) throws IOException {
        var header=java.nio.ByteBuffer.allocate(32).order(java.nio.ByteOrder.LITTLE_ENDIAN);
        header.putShort(0,(short)0xa5ec).putShort(10,(short)flags);
        try(var fs=new POIFSFileSystem();var output=new ByteArrayOutputStream()) {
            fs.createDocument(new ByteArrayInputStream(header.array()),"WordDocument");
            if(table)fs.createDocument(new ByteArrayInputStream(new byte[]{0}),"1Table");
            if(macros)fs.createDirectory("Macros");
            // 一般保存可能产生空的对象目录，用有无内容验证放行边界。
            var objects=fs.createDirectory("ObjectPool");
            if(embedded)objects.createDocument("SyntheticObject",new ByteArrayInputStream(new byte[]{1}));
            fs.writeFilesystem(output);
            return output.toByteArray();
        }
    }
    /** 常见旧 Excel、PowerPoint、CSV 和 Markdown 走真实格式入口，不接受仅改扩展名的原件。 */
    @Test void commonOfficeAndTextFormatsAreScannedAndKeptAsOriginalBytes() throws Exception {
        try(var scanner=new Scanner("stream: OK\0",4);var book=new HSSFWorkbook();var encoded=new ByteArrayOutputStream()) {
            var c=config(scanner.port());
            var safety=new FileSafety(new FileProperties(true,true,c.maxBytes(),Set.of("xls","ppt","csv","md"),c.endpoint(),c.region(),c.bucket(),
                    c.accessKey(),c.secretKey(),false,c.scanHost(),c.scanPort(),c.scanTimeoutMillis(),c.downloadSeconds()));
            book.createSheet("报名").createRow(0).createCell(0).setCellValue("姓名");
            book.write(encoded);
            // 旧版 Excel 会在有效工作簿末尾按扇区补零，保留这种常见原件。
            byte[] xls;
            try(var fs=new POIFSFileSystem(new ByteArrayInputStream(encoded.toByteArray()));var stream=fs.getRoot().createDocumentInputStream("Workbook");var padded=new ByteArrayOutputStream()){
                byte[] raw=stream.readAllBytes();
                fs.getRoot().createOrUpdateDocument("Workbook",new ByteArrayInputStream(java.util.Arrays.copyOf(raw,raw.length+7)));
                fs.writeFilesystem(padded);xls=padded.toByteArray();
            }
            var ppt=binaryPresentation(0xe391c05f,0x03e8);
            var csv="姓名,单位\n测试,合成样本".getBytes(StandardCharsets.UTF_8);var md="# 项目笔记".getBytes(StandardCharsets.UTF_8);
            assertThat(safety.prepare(file("报名.xls","application/vnd.ms-excel",xls)).bytes()).isEqualTo(xls);
            assertThat(safety.prepare(file("方案.ppt","application/vnd.ms-powerpoint",ppt)).bytes()).isEqualTo(ppt);
            assertThat(safety.prepare(file("报名.csv","application/vnd.ms-excel; charset=UTF-8",csv)).bytes()).isEqualTo(csv);
            assertThat(safety.prepare(file("项目笔记.md","text/x-markdown",md)).bytes()).isEqualTo(md);
            assertThat(scanner.completed()).isEqualTo(4);
        }
    }
    /** 不执行旧文档内容，独立识别加密、宏工作表和 PowerPoint 内嵌对象。 */
    @Test void legacySpreadsheetAndSlideRecordsRejectActiveOrEncryptedContent() throws Exception {
        byte[] workbook={9,8,4,0,0,6,5,0};
        for(byte[] record:new byte[][]{{47,0,0,0},{(byte)0x85,0,6,0,0,0,0,0,0,1}}) {
            try(var fs=new POIFSFileSystem();var stream=new ByteArrayOutputStream();var output=new ByteArrayOutputStream()) {
                stream.write(workbook);stream.write(record);
                fs.createDocument(new ByteArrayInputStream(stream.toByteArray()),"Workbook");fs.writeFilesystem(output);
                assertThatThrownBy(()->FileContentChecks.inspect(output.toByteArray(),"xls",Set.of("xls"),1024*1024))
                        .hasMessageContaining(record[0]==47?"解除打开密码":"宏工作表");
            }
        }
        assertThatThrownBy(()->FileContentChecks.inspect(binaryPresentation(0xf3d1c4df,0x03e8),"ppt",Set.of("ppt"),1024*1024)).hasMessageContaining("解除打开密码");
        assertThatThrownBy(()->FileContentChecks.inspect(binaryPresentation(0xe391c05f,0x1011),"ppt",Set.of("ppt"),1024*1024)).hasMessageContaining("嵌入对象");
    }
    private static byte[] binaryPresentation(int marker,int type) throws IOException {
        var user=java.nio.ByteBuffer.allocate(16).order(java.nio.ByteOrder.LITTLE_ENDIAN);
        user.putShort(2,(short)0x0ff6).putInt(12,marker);
        var slides=java.nio.ByteBuffer.allocate(8).order(java.nio.ByteOrder.LITTLE_ENDIAN);
        slides.putShort(2,(short)type);
        try(var fs=new POIFSFileSystem();var output=new ByteArrayOutputStream()) {
            fs.createDocument(new ByteArrayInputStream(user.array()),"Current User");
            fs.createDocument(new ByteArrayInputStream(slides.array()),"PowerPoint Document");
            fs.writeFilesystem(output);return output.toByteArray();
        }
    }
    /** 使用真实名称规范化和扫描协议替身；中文引号无需改名，兼容冒号不会再触发笼统路径错误。 */
    @Test void chineseNamesAndCompatibilityPunctuationRemainUploadable() throws Exception {
        for(String name:new String[]{"【会议议程】“离境即退税”政策解读与实操辅导会(1).pdf","活动方案：政策解读.pdf"})
            try(var scanner=new Scanner("stream: OK\0",1)){
                var clean=new FileSafety(config(scanner.port())).prepare(file(name,"application/pdf",PDF));
                assertThat(clean.name()).isEqualTo(name.replace('：','_'));assertThat(clean.bytes()).isEqualTo(PDF);assertThat(scanner.completed()).isEqualTo(1);
            }
    }
    /** 超限在读取和扫描前拒绝，使用声明尺寸避免在测试中分配超大数组；真实 200 MiB 扫描另行联调。 */
    @Test void pptxPolicyIs200MiBAndOversizeDoesNotReadStream(){
        var c=config(3310);var pptx=new FileProperties(c.enabled(),c.storageApproved(),c.maxBytes(),Set.of("pptx","pdf"),c.endpoint(),c.region(),c.bucket(),c.accessKey(),c.secretKey(),c.pathStyleAccess(),c.scanHost(),c.scanPort(),c.scanTimeoutMillis(),c.downloadSeconds());
        var safety=new FileSafety(pptx);
        assertThat(safety.publicPolicy().get("extensionMaxBytes")).isEqualTo(java.util.Map.of("pptx",200L*1024*1024));
        var oversized=new MockMultipartFile("file","课件.pptx","application/vnd.openxmlformats-officedocument.presentationml.presentation",new byte[]{1}){
            @Override public long getSize(){return 200L*1024*1024+1;}
            @Override public InputStream getInputStream(){throw new AssertionError("超限文件不得读取");}
        };
        assertThatThrownBy(()->safety.prepare(oversized)).isInstanceOfSatisfying(ApiException.class,e->assertThat(e.getMessage()).contains("200 MB"));
    }
    /** 声明尺寸验证专用30MiB门限；真实图片仍经过清理及两次扫描，普通附件上限不变。 */
    @Test void venueVisualHasDedicatedLimitAndRetainsSafetyPipeline()throws Exception{
        var encoded=new ByteArrayOutputStream();ImageIO.write(new BufferedImage(8,8,BufferedImage.TYPE_INT_ARGB),"png",encoded);
        var image=new MockMultipartFile("file","visual.png","image/png",encoded.toByteArray()){@Override public long getSize(){return VENUE_LIMIT;}};
        try(var scanner=new Scanner("stream: OK\0",2)){
            var safety=new FileSafety(config(scanner.port()));
            assertThatThrownBy(()->safety.prepare(image)).hasMessageContaining("1 MB");
            assertThat(ImageIO.read(new ByteArrayInputStream(safety.prepareVenueVisual(image).bytes())).getWidth()).isEqualTo(8);
            assertThat(scanner.completed()).isEqualTo(2);
        }
        var tooLarge=new MockMultipartFile("file","visual.png","image/png",new byte[]{1}){
            @Override public long getSize(){return VENUE_LIMIT+1L;}
            @Override public InputStream getInputStream(){throw new AssertionError("超限不得读取");}
        };
        assertThatThrownBy(()->new FileSafety(config(3310)).prepareVenueVisual(tooLarge)).hasMessageContaining("30 MB");
    }
    private static final long VENUE_LIMIT=30L*1024*1024;
    /** PNG/JPEG 的高像素原图均自动生成受控副本，并继续完成原包和清理后两次扫描。 */
    @ParameterizedTest
    @CsvSource({"png,image/png", "jpg,image/jpeg"})
    void staticImagesSubsampleHighResolutionBeforeReencoding(String extension,String mime)throws Exception{
        var source=new BufferedImage(6000,4000,BufferedImage.TYPE_BYTE_GRAY);source.getRaster().setSample(3000,2000,0,255);
        var encoded=new ByteArrayOutputStream();ImageIO.write(source,extension,encoded);source.flush();
        try(var scanner=new Scanner("stream: OK\0",4)){
            var safety=new FileSafety(config(scanner.port()));
            var input=file("artwork."+extension,mime,encoded.toByteArray());
            for(var clean:java.util.List.of(safety.prepareVenueVisual(input),safety.prepare(input))) {
                var decoded=ImageIO.read(new ByteArrayInputStream(clean.bytes()));
                assertThat(decoded.getWidth()).isEqualTo(3000);assertThat(decoded.getHeight()).isEqualTo(2000);
                assertThat((long)decoded.getWidth()*decoded.getHeight()).isLessThanOrEqualTo(20_000_000);
            }
            assertThat(scanner.completed()).isEqualTo(4);
        }
    }
    private static final byte[] PDF="%PDF-1.4\nsynthetic".getBytes(StandardCharsets.US_ASCII);
    FileProperties config(int port) { return new FileProperties(true,true,1024*1024,Set.of("pdf","png","jpg","xlsx"),"https://storage.example.com","test","test","synthetic-key","synthetic-secret",false,"127.0.0.1",port,1000,60); }
    MockMultipartFile file(String name,String type,byte[] bytes) { return new MockMultipartFile("file",name,type,bytes); }
    void rejected(Runnable run,String code) { assertThatThrownBy(run::run).isInstanceOfSatisfying(ApiException.class,e->assertThat(e.code()).isEqualTo(code)); }
    @Test void incompleteConfigurationCannotBypassUploadGate() {
        var disabled=new FileProperties(false,false,0,Set.of(),"","","","","",false,"",3310,1000,60);
        rejected(()->new FileSafety(disabled).prepare(file("sample.pdf","application/pdf",PDF)),"FILES_UNAVAILABLE");
        var c=config(3310);
        var http=new FileProperties(true,true,c.maxBytes(),c.allowedExtensions(),"http://storage.example.com",c.region(),c.bucket(),c.accessKey(),c.secretKey(),false,c.scanHost(),c.scanPort(),c.scanTimeoutMillis(),c.downloadSeconds());
        assertThat(new FileSafety(http).available()).isFalse();
    }
    @Test void unsafeNamesTypesHeadersAndSizesFailBeforeScanning() {
        var safety=new FileSafety(config(3310));
        for(String name:new String[]{"../file.pdf","bad\\file.pdf",".hidden.pdf"," space.pdf","control\u0001.pdf"}) rejected(()->safety.prepare(file(name,"application/pdf",PDF)),"FILE_REJECTED");
        rejected(()->safety.prepare(file("sample.pdf","image/png",PDF)),"FILE_REJECTED");
        rejected(()->safety.prepare(file("sample.pdf","application/pdf",new byte[]{1,2,3})),"FILE_REJECTED");
        rejected(()->safety.prepare(file("sample.pdf","application/pdf",new byte[0])),"FILE_REJECTED");
        rejected(()->safety.prepare(file("sample.pdf","application/pdf",new byte[1024*1024+1])),"FILE_REJECTED");
    }
    @Test void unchangedPdfIsScannedOnce() throws Exception {
        try(var scanner=new Scanner("stream: OK\0",1)) { var clean=new FileSafety(config(scanner.port())).prepare(file("sample.pdf","application/pdf",PDF));assertThat(clean.bytes()).isEqualTo(PDF);assertThat(scanner.completed()).isEqualTo(1); }
    }
    @Test void malwareResponseIsRejectedWithoutSecondScan() throws Exception {
        try(var scanner=new Scanner("stream: synthetic-malware FOUND\0",1)) { rejected(()->new FileSafety(config(scanner.port())).prepare(file("sample.pdf","application/pdf",PDF)),"FILE_REJECTED");assertThat(scanner.completed()).isEqualTo(1); }
    }
    @Test void truncatedScanResponseCannotCountAsClean() throws Exception {
        try(var scanner=new Scanner("stream: OK",1)) { rejected(()->new FileSafety(config(scanner.port())).prepare(file("sample.pdf","application/pdf",PDF)),"SCAN_UNAVAILABLE"); }
    }
    @Test void unavailableScannerFailsClosed() throws Exception {
        int port;try(var socket=new ServerSocket(0,1,InetAddress.getLoopbackAddress())){port=socket.getLocalPort();}
        rejected(()->new FileSafety(config(port)).prepare(file("sample.pdf","application/pdf",PDF)),"SCAN_UNAVAILABLE");
    }
    /** 端口接受连接但一直未给判定时，独立报告超时，并且扫描门禁仍拒绝文件。 */
    @Test void silentScannerReturnsTimeoutWithoutAcceptingFile() throws Exception {
        try(var socket=new ServerSocket(0,1,InetAddress.getLoopbackAddress())) {
            rejected(()->new FileSafety(config(socket.getLocalPort())).prepare(file("sample.pdf","application/pdf",PDF)),"SCAN_TIMEOUT");
        }
    }
    @Test void jpegMetadataIsRemovedByReencoding() throws Exception {
        var encoded=new ByteArrayOutputStream();ImageIO.write(new BufferedImage(8,8,BufferedImage.TYPE_INT_RGB),"jpeg",encoded);
        byte[] original=encoded.toByteArray(),metadata="Exif\0\0SYNTHETIC-GPS".getBytes(StandardCharsets.ISO_8859_1);
        var marked=new ByteArrayOutputStream();marked.write(original,0,2);marked.write(new byte[]{(byte)255,(byte)225,0,(byte)(metadata.length+2)});marked.write(metadata);marked.write(original,2,original.length-2);
        try(var scanner=new Scanner("stream: OK\0",2)) { var clean=new FileSafety(config(scanner.port())).prepare(file("photo.jpg","image/jpeg",marked.toByteArray()));assertThat(new String(clean.bytes(),StandardCharsets.ISO_8859_1)).doesNotContain("Exif","SYNTHETIC-GPS");assertThat(ImageIO.read(new ByteArrayInputStream(clean.bytes())).getWidth()).isEqualTo(8); }
    }
    /** 超限图片只提供有效尺寸头，验证解码前拒绝并给出可操作原因，避免测试分配超大位图。 */
    @ParameterizedTest
    @CsvSource({"10000,3000,3000", "1,20000001,2000.0001"})
    void oversizedImageReportsDimensionsPixelsAndResizeAdviceBeforeDecoding(int width,int height,String expectedPixels) throws Exception {
        var encoded=new ByteArrayOutputStream();ImageIO.write(new BufferedImage(1,1,BufferedImage.TYPE_INT_ARGB),"png",encoded);
        byte[] bytes=encoded.toByteArray();var dimensions=java.nio.ByteBuffer.wrap(bytes);dimensions.putInt(16,width);dimensions.putInt(20,height);
        var crc=new CRC32();crc.update(bytes,12,17);dimensions.putInt(29,(int)crc.getValue());
        try(var scanner=new Scanner("stream: OK\0",1)) {
            assertThatThrownBy(()->new FileSafety(config(scanner.port())).prepareAiImage(file("logo.png","image/png",bytes)))
                    .isInstanceOfSatisfying(ApiException.class,e->{assertThat(e.code()).isEqualTo("FILE_REJECTED");assertThat(e.getMessage()).contains(width+" × "+height,expectedPixels+" 万像素","2000 万像素","缩小图片尺寸");});
            assertThat(scanner.completed()).isEqualTo(1);
        }
    }
    /** 普通附件自动处理仍受原图像素和单边上限约束，拒绝发生在解码分配之前。 */
    @ParameterizedTest
    @CsvSource({"12000,10000","20000,1000"})
    void ordinaryImageOutsideSourceLimitsIsRejectedBeforeDecoding(int width,int height) throws Exception {
        var encoded=new ByteArrayOutputStream();ImageIO.write(new BufferedImage(1,1,BufferedImage.TYPE_INT_ARGB),"png",encoded);
        byte[] bytes=encoded.toByteArray();var dimensions=java.nio.ByteBuffer.wrap(bytes);dimensions.putInt(16,width).putInt(20,height);
        var crc=new CRC32();crc.update(bytes,12,17);dimensions.putInt(29,(int)crc.getValue());
        try(var scanner=new Scanner("stream: OK\0",1)) {
            assertThatThrownBy(()->new FileSafety(config(scanner.port())).prepare(file("扫描件.png","image/png",bytes)))
                    .hasMessageContaining(width+" × "+height,"超过原图处理范围","降低宽高");
            assertThat(scanner.completed()).isEqualTo(1);
        }
    }
    /** 使用可压缩的真实图片验证恰好 2000 万像素仍能清理并完成复扫，边界不是一律拒绝。 */
    @Test void imageAtPixelLimitRemainsAllowedAndIsRescanned() throws Exception {
        var encoded=new ByteArrayOutputStream();ImageIO.write(new BufferedImage(5000,4000,BufferedImage.TYPE_BYTE_GRAY),"jpeg",encoded);
        try(var scanner=new Scanner("stream: OK\0",2)) {
            var clean=new FileSafety(config(scanner.port())).prepare(file("photo.jpg","image/jpeg",encoded.toByteArray()));
            var decoded=ImageIO.read(new ByteArrayInputStream(clean.bytes()));assertThat(decoded.getWidth()).isEqualTo(5000);assertThat(decoded.getHeight()).isEqualTo(4000);
            assertThat(scanner.completed()).isEqualTo(2);
        }
    }
    @Test void fileSizeAndMalwareRejectionsGiveSpecificRemedies() throws Exception {
        assertThatThrownBy(()->new FileSafety(config(3310)).prepare(file("sample.pdf","application/pdf",new byte[1024*1024+1])))
                .isInstanceOfSatisfying(ApiException.class,e->assertThat(e.getMessage()).contains("1 MB","缩小文件"));
        try(var scanner=new Scanner("stream: synthetic-malware FOUND\0",1)) {
            assertThatThrownBy(()->new FileSafety(config(scanner.port())).prepare(file("sample.pdf","application/pdf",PDF)))
                    .isInstanceOfSatisfying(ApiException.class,e->assertThat(e.getMessage()).contains("病毒或恶意内容","文件未保存"));
        }
    }
    @Test void embeddedMacroAndTraversalInOfficeContainerAreRejected() throws Exception {
        for(String unsafe:new String[]{"../escape.xml","xl/vbaProject.bin","xl/embeddings/payload.bin"})try(var scanner=new Scanner("stream: OK\0",1)) {
            byte[] bytes=office(unsafe);rejected(()->new FileSafety(config(scanner.port())).prepare(file("book.xlsx","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",bytes)),"FILE_REJECTED");
        }
    }
    byte[] office(String extra) throws IOException {
        var out=new ByteArrayOutputStream();try(var zip=new ZipOutputStream(out)){for(String name:new String[]{"[Content_Types].xml","xl/workbook.xml",extra}){zip.putNextEntry(new ZipEntry(name));zip.write("synthetic".getBytes(StandardCharsets.US_ASCII));zip.closeEntry();}}return out.toByteArray();
    }
    /** 常用新格式仍由实际容器决定类型；压缩包不能藏入脚本、宏或超大条目。 */
    @Test void expandedFormatsRejectScriptsMacrosAndArchiveTraversal() throws Exception {
        assertThat(FileContentChecks.signature("纯文本材料".getBytes(StandardCharsets.UTF_8),"txt")).isTrue();
        assertThat(FileContentChecks.signature("#!/bin/sh\necho bad".getBytes(StandardCharsets.UTF_8),"txt")).isFalse();
        assertThat(FileContentChecks.signature("MZfake".getBytes(StandardCharsets.US_ASCII),"mp4")).isFalse();
        var out=new ByteArrayOutputStream();try(var zip=new ZipOutputStream(out)){zip.putNextEntry(new ZipEntry("../bad.pdf"));zip.write(PDF);zip.closeEntry();}
        assertThatThrownBy(()->FileContentChecks.inspect(out.toByteArray(),"zip",Set.of("pdf","zip"),1024*1024)).hasMessageContaining("路径");
        var script=new ByteArrayOutputStream();try(var zip=new ZipOutputStream(script)){zip.putNextEntry(new ZipEntry("bad.exe"));zip.write(new byte[]{77,90});zip.closeEntry();}
        assertThatThrownBy(()->FileContentChecks.inspect(script.toByteArray(),"zip",Set.of("pdf","zip"),1024*1024)).hasMessageContaining("不允许");
        var office=new ByteArrayOutputStream();try(var zip=new ZipOutputStream(office)){for(String entry:new String[]{"[Content_Types].xml","ppt/presentation.xml","ppt/vbaProject.bin"}){zip.putNextEntry(new ZipEntry(entry));zip.write(new byte[]{1});zip.closeEntry();}}
        assertThatThrownBy(()->FileSafety.office(office.toByteArray(),"pptx")).hasMessageContaining("嵌入");
    }
    @Test void cleanedBmpKeepsItsRealContentTypeAndGifCanBeReencoded() throws Exception {
        for(String extension:new String[]{"bmp","gif","tiff"}) {
            var encoded=new ByteArrayOutputStream();ImageIO.write(new BufferedImage(8,8,BufferedImage.TYPE_INT_RGB),extension,encoded);
            try(var scanner=new Scanner("stream: OK\0",2)) {
                var c=config(scanner.port());var expanded=new FileProperties(true,true,c.maxBytes(),Set.of(extension),c.endpoint(),c.region(),c.bucket(),c.accessKey(),c.secretKey(),false,c.scanHost(),c.scanPort(),c.scanTimeoutMillis(),c.downloadSeconds());
                var clean=new FileSafety(expanded).prepare(file("image."+extension,FileContentChecks.MIME.get(extension),encoded.toByteArray()));assertThat(FileContentChecks.signature(clean.bytes(),extension)).isTrue();assertThat(scanner.completed()).isEqualTo(2);
            }
        }
    }
    /** 替身完整读取 INSTREAM 分块，只监听回环地址，测试结束必定关闭 Socket 和线程。 */
    static final class Scanner implements AutoCloseable {
        private final ServerSocket server;private final ExecutorService executor=Executors.newSingleThreadExecutor();private final Future<Integer> done;
        Scanner(String response,int calls) throws IOException {
            server=new ServerSocket(0,5,InetAddress.getLoopbackAddress());server.setSoTimeout(3000);
            done=executor.submit(()->{for(int i=0;i<calls;i++)try(var socket=server.accept()){socket.setSoTimeout(2000);var in=new DataInputStream(socket.getInputStream());assertThat(new String(in.readNBytes(10),StandardCharsets.US_ASCII)).isEqualTo("zINSTREAM\0");for(int size=in.readInt();size!=0;size=in.readInt()){assertThat(size).isBetween(1,8192);assertThat(in.readNBytes(size)).hasSize(size);}socket.getOutputStream().write(response.getBytes(StandardCharsets.US_ASCII));}return calls;});
        }
        int port(){return server.getLocalPort();}
        int completed() throws Exception{return done.get(5,TimeUnit.SECONDS);}
        public void close() throws IOException {server.close();executor.shutdownNow();}
    }
}
