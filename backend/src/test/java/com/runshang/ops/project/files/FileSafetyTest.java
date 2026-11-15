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
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.mock.web.MockMultipartFile;

/** 本机协议替身只验证客户端拒绝策略及图像清理，不把它当作真实病毒库或存储验收。 */
class FileSafetyTest {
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
    void venueVisualSubsamplesHighResolutionBeforeReencoding(String extension,String mime)throws Exception{
        var source=new BufferedImage(6000,4000,BufferedImage.TYPE_BYTE_GRAY);source.getRaster().setSample(3000,2000,0,255);
        var encoded=new ByteArrayOutputStream();ImageIO.write(source,extension,encoded);source.flush();
        try(var scanner=new Scanner("stream: OK\0",2)){
            var clean=new FileSafety(config(scanner.port())).prepareVenueVisual(file("artwork."+extension,mime,encoded.toByteArray()));
            var decoded=ImageIO.read(new ByteArrayInputStream(clean.bytes()));
            assertThat(decoded.getWidth()).isEqualTo(3000);assertThat(decoded.getHeight()).isEqualTo(2000);
            assertThat((long)decoded.getWidth()*decoded.getHeight()).isLessThanOrEqualTo(20_000_000);
            assertThat(scanner.completed()).isEqualTo(2);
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
            assertThatThrownBy(()->new FileSafety(config(scanner.port())).prepare(file("logo.png","image/png",bytes)))
                    .isInstanceOfSatisfying(ApiException.class,e->{assertThat(e.code()).isEqualTo("FILE_REJECTED");assertThat(e.getMessage()).contains(width+" × "+height,expectedPixels+" 万像素","2000 万像素","缩小图片尺寸");});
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
