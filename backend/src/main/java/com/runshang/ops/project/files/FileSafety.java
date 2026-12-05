package com.runshang.ops.project.files;

import com.runshang.ops.common.exception.ApiException;
import java.awt.AlphaComposite;
import java.awt.image.BufferedImage;
import java.io.*;
import java.math.BigDecimal;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.*;
import java.util.zip.ZipInputStream;
import javax.imageio.ImageIO;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/** 文件边界集中校验；ZIP受限展开并检查，RAR/7Z仅保存扫描原包，扫描失败禁止降级为可用文件。 */
@Component
@EnableConfigurationProperties(FileProperties.class)
public class FileSafety {
    public record CleanFile(String name,String type,byte[] bytes) {}
    private final FileProperties config;
    // 限制的是解码工作副本，普通静态 JPEG/PNG 和场地主视觉可在解码时生成受控副本。
    private static final long MAX_IMAGE_PIXELS=20_000_000;
    private static final long ATTACHMENT_SOURCE_PIXELS=100_000_000;
    private static final int ATTACHMENT_SOURCE_EDGE=16_384;
    private static final long VENUE_SOURCE_PIXELS=256_000_000;
    // PPTX 课件单独允许 200 MiB，普通文件仍由已审批的部署上限约束。
    public static final long PPTX_MAX_BYTES=200L*1024*1024;
    public static long readLimit(String filename){return filename.toLowerCase(Locale.ROOT).endsWith(".pptx")?PPTX_MAX_BYTES:50L*1024*1024;}
    private static final Map<String,String> MIME=FileContentChecks.MIME;
    public FileSafety(FileProperties config) { this.config=config; }
    public boolean available() {
        return config.enabled() && config.storageApproved() && config.maxBytes()>0 && config.maxBytes()<=50*1024*1024
            && !config.allowedExtensions().isEmpty() && MIME.keySet().containsAll(config.allowedExtensions())
            && secureEndpoint(config.endpoint()) && !config.region().isBlank() && !config.bucket().isBlank()
            && !config.accessKey().isBlank() && !config.secretKey().isBlank() && !config.scanHost().isBlank()
            && config.scanPort()>0 && config.scanPort()<=65535 && config.scanTimeoutMillis()>0 && config.scanTimeoutMillis()<=60000
            && config.downloadSeconds()>0 && config.downloadSeconds()<=300;
    }
    /** 只向界面公开可用性与上传限制，不返回存储地址、扫描地址或凭据。 */
    public Map<String,Object> publicPolicy() {
        return Map.of("available",available(),"maxBytes",config.maxBytes(),"extensionMaxBytes",Map.of("pptx",PPTX_MAX_BYTES),
                "maxImagePixels",MAX_IMAGE_PIXELS,"imageResize",Map.of("maxSourcePixels",ATTACHMENT_SOURCE_PIXELS,
                        "maxSourceEdge",ATTACHMENT_SOURCE_EDGE,"extensions",List.of("png","jpg","jpeg")),
                "extensions",config.allowedExtensions(),"supportedExtensions",MIME.keySet(),"previewExtensions",List.of("png","jpg","jpeg"));
    }
    /** 对象存储地址只接受 HTTPS 服务根地址，拒绝内嵌凭据、查询串和片段。 */
    private boolean secureEndpoint(String endpoint) {
        try {
            var uri=URI.create(endpoint);
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost()!=null && uri.getUserInfo()==null
                    && uri.getQuery()==null && uri.getFragment()==null && (uri.getPath().isEmpty() || uri.getPath().equals("/"))
                    && (uri.getPort()==-1 || uri.getPort()>0 && uri.getPort()<=65535);
        } catch (IllegalArgumentException e) { return false; }
    }
    public void requireAvailable() { if (!available()) throw new ApiException("FILES_UNAVAILABLE","文件服务尚未完成正式安全配置，暂不可上传或下载",HttpStatus.SERVICE_UNAVAILABLE); }
    // 场地主视觉有独立原图限制，普通附件继续使用部署配置的文件体积上限。
    public static final int VENUE_VISUAL_MAX_BYTES=30*1024*1024;
    public CleanFile prepare(MultipartFile file) { return prepare(file,config.maxBytes(),false,false); }
    /** 大尺寸主视觉生成受控副本，仍执行类型校验、原始扫描及EXIF清理，不完整分配超大位图。 */
    public CleanFile prepareVenueVisual(MultipartFile file) {
        if(!Set.of("image/png","image/jpeg").contains(Objects.toString(file.getContentType(),"")))reject("场地主视觉只支持PNG或JPG图片");
        return prepare(file,VENUE_VISUAL_MAX_BYTES,true,false);
    }
    public static final int AI_IMAGE_MAX_BYTES=50*1024*1024;

    /** AI 输入及输出使用普通图片解码上限，扫描并重新编码 JPEG 和 PNG。 */
    public CleanFile prepareAiImage(MultipartFile file) {
        if (!Set.of("image/png","image/jpeg").contains(Objects.toString(file.getContentType(),"")))
            reject("AI 图片只支持 PNG 或 JPEG");
        return prepare(file,AI_IMAGE_MAX_BYTES,false,true);
    }

    /** PSD 仅由认证工作机生成；受控 RGB/8 位文件经过边界校验和扫描后只能下载。 */
    public byte[] prepareGeneratedPsd(MultipartFile file) {
        requireAvailable();
        if (file.isEmpty() || file.getSize()>AI_IMAGE_MAX_BYTES) reject("PSD 超过允许大小或为空");
        try (InputStream input=file.getInputStream()) {
            byte[] bytes=input.readNBytes(AI_IMAGE_MAX_BYTES+1);
            if (bytes.length<40 || bytes.length>AI_IMAGE_MAX_BYTES) reject("PSD 文件大小不符合限制");
            var header=java.nio.ByteBuffer.wrap(bytes);
            if (header.getInt()!=0x38425053 || header.getShort()!=1 || header.getInt()!=0 || header.getShort()!=0)
                reject("工作机未返回标准 PSD 格式");
            int channels=header.getShort(), height=header.getInt(), width=header.getInt();
            if (channels<3 || channels>4 || width<1 || height<1 || (long)width*height>MAX_IMAGE_PIXELS
                    || header.getShort()!=8 || header.getShort()!=3) reject("PSD 不符合 8 位 RGB 画布限制");
            // 标准 PSD 的色彩、资源及图层段都有长度字段，拒绝截断或越界段。
            for (int section=0; section<3; section++) {
                if (header.remaining()<4) reject("PSD 文件不完整");
                long length=Integer.toUnsignedLong(header.getInt());
                if (length>header.remaining()-2L || section==2 && length==0) reject("PSD 图层文件不完整");
                header.position(header.position()+(int)length);
            }
            if (header.remaining()<3 || (header.getShort()&0xffff)>3) reject("PSD 合成预览不完整");
            scan(bytes);
            return bytes;
        } catch (IOException e) {
            throw new ApiException("FILE_PROCESSING_FAILED","无法安全读取 PSD",HttpStatus.BAD_REQUEST);
        }
    }

    private CleanFile prepare(MultipartFile file,long ordinaryMaxBytes,boolean venueVisual,boolean preserveAlphaPixels) {
        requireAvailable(); String name=Normalizer.normalize(Objects.toString(file.getOriginalFilename(),""),Normalizer.Form.NFKC);
        if(name.isBlank() || name.startsWith(".") || name.endsWith(".") || !name.equals(name.trim()))reject("文件名为空或首尾含不支持的空格、句点，请重新命名后重试");
        if(name.length()>160)reject("文件名超过 160 个字符，请缩短名称后重试");
        if(name.contains("/") || name.contains("\\") || name.matches("(?is)^[a-z]:.*"))reject("上传名称包含目录路径，请选择文件本身或重新导入文件夹");
        if(name.codePoints().anyMatch(value->Character.isISOControl(value)||Character.getType(value)==Character.FORMAT))reject("上传名称含不可见控制字符，请重新命名后重试");
        // 中文全角冒号等兼容字符可能在 NFKC 后变成保留符号；只清理名称，不放行路径或隐藏控制字符。
        name=name.replaceAll("[:*?\"<>|]","_");
        int dot=name.lastIndexOf('.'); String ext=dot<0?"":name.substring(dot+1).toLowerCase(Locale.ROOT);
        long maxBytes=ext.equals("pptx")?PPTX_MAX_BYTES:ordinaryMaxBytes;
        if (!config.allowedExtensions().contains(ext)) reject("不支持此文件格式，请选择 "+String.join("、",new TreeSet<>(config.allowedExtensions()))+" 文件");
        // 文件夹与解包条目可能不声明 MIME；有声明时剥离 charset 等参数，真实字节校验和扫描仍必做。
        String declared=declaredType(file);
        if (!declared.isBlank() && !declared.equals("application/octet-stream") && !Objects.equals(MIME.get(ext),declared)
                && !compatibleDeclaredType(ext,declared)
                && !Set.of("application/x-zip-compressed","application/x-rar-compressed","audio/x-wav","audio/x-m4a","text/plain").contains(declared)) reject("文件声明类型与扩展名不匹配，请重新导出为正确格式后上传");
        if (file.isEmpty()) reject("文件为空，请重新选择有内容的文件");
        if (file.getSize()>maxBytes) reject("文件超过单文件 "+megabytes(maxBytes)+" MB 限制，请缩小文件后重试");
        try (InputStream input=file.getInputStream()) {
            byte[] bytes=input.readNBytes((int)maxBytes+1);
            if (bytes.length==0) reject("文件为空，请重新选择有内容的文件");
            if (bytes.length>maxBytes) reject("单文件最多 "+megabytes(maxBytes)+" MB，请缩小文件后重试");
            boolean signature=FileContentChecks.signature(bytes,ext);
            if (!signature) reject(switch(ext){
                case "txt","md","csv" -> "无法识别为 UTF-8 纯文本，请另存为 UTF-8 编码后重试";
                case "doc" -> "无法识别为 Word 97–2003 文档，请用 Word 或 WPS 打开并另存为 DOCX 或 PDF";
                case "xls" -> "无法识别为 Excel 97–2003 工作簿，请重新另存为 XLSX";
                case "ppt" -> "无法识别为 PowerPoint 97–2003 演示文稿，请重新另存为 PPTX";
                default -> "文件内容与扩展名不一致";
            });
            scan(bytes);
            FileContentChecks.inspect(bytes,ext,config.allowedExtensions(),maxBytes);
            if (Set.of("png","jpg","jpeg","gif","bmp","tif","tiff").contains(ext)) bytes=image(bytes,ext,venueVisual,preserveAlphaPixels);
            if (ext.equals("webp")) bytes=webp(bytes);
            if (Set.of("docx","xlsx","pptx").contains(ext)) office(bytes,ext);
            if (bytes.length>maxBytes) reject("处理后的文件超过单文件 "+megabytes(maxBytes)+" MB 限制，请缩小文件后重试");
            // 只有重编码图片改变了字节，需要复扫；PDF 和 Office 保留原字节，不重复扫描。
            if (MIME.get(ext).startsWith("image/")) scan(bytes);
            return new CleanFile(name,MIME.get(ext),bytes);
        } catch (IOException e) { throw new ApiException("FILE_PROCESSING_FAILED","无法安全读取或处理此文件",HttpStatus.BAD_REQUEST); }
    }
    /** 常用系统有不同的 MIME 声明，兼容别名仅对应同一扩展名，后续仍核验真实内容。 */
    private static boolean compatibleDeclaredType(String ext,String declared) {
        return switch(ext) {
            case "csv" -> Set.of("application/csv","application/vnd.ms-excel").contains(declared);
            case "md" -> declared.equals("text/x-markdown");
            case "bmp" -> Set.of("image/x-bmp","image/x-ms-bmp").contains(declared);
            case "tif","tiff" -> declared.equals("image/x-tiff");
            default -> false;
        };
    }

    private static String declaredType(MultipartFile file) {
        String value=Objects.toString(file.getContentType(),"").trim();
        if (value.isEmpty()) return "";
        try {
            var type=MediaType.parseMediaType(value);
            return (type.getType()+"/"+type.getSubtype()).toLowerCase(Locale.ROOT);
        } catch (IllegalArgumentException cause) {
            throw new ApiException("FILE_REJECTED","无法识别文件的声明类型，请重新导出后上传",HttpStatus.BAD_REQUEST);
        }
    }
    /** 在解码前限制像素，重新绘制到新图像并编码，避免复制 EXIF、定位信息或附加元数据。 */
    private byte[] image(byte[] bytes,String extension,boolean venueVisual,boolean preserveAlphaPixels) throws IOException {
        try (var input=ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
            var readers=ImageIO.getImageReaders(input);
            if (!readers.hasNext()) { reject("图片无法解码"); return bytes; }
            var reader=readers.next();
            String format=Set.of("jpg","jpeg").contains(extension)?"jpeg":Set.of("tif","tiff").contains(extension)?"tiff":extension;
            var writers=ImageIO.getImageWritersByFormatName(format);
            if(!writers.hasNext()) { reject("图片无法安全编码"); return bytes; }
            var writer=writers.next();var output=new ByteArrayOutputStream();
            try(var target=ImageIO.createImageOutputStream(output)) {
                reader.setInput(input,false,true);int frames=reader.getNumImages(true);long pixels=0;
                if(frames<1 || frames>300 || frames>1 && !writer.canWriteSequence()) reject("图片帧数超过安全处理范围");
                // 多帧格式及要求像素原样保留的 AI 局部改图继续按原工作像素上限处理。
                boolean attachment=frames==1 && !venueVisual && !preserveAlphaPixels && Set.of("png","jpeg").contains(format);
                writer.setOutput(target);if(frames>1)writer.prepareWriteSequence(null);
                for(int frame=0;frame<frames;frame++) {
                    int width=reader.getWidth(frame),height=reader.getHeight(frame);
                    if(width<=0 || height<=0)reject("图片宽高无效，请重新导出图片后上传");
                    pixels+=(long)width*height;
                    if(venueVisual&&(pixels>VENUE_SOURCE_PIXELS||width>32768||height>32768))reject("主视觉原图最多支持2.56亿像素、单边32768像素，请重新导出图片");
                    if(attachment && (pixels>ATTACHMENT_SOURCE_PIXELS || width>ATTACHMENT_SOURCE_EDGE || height>ATTACHMENT_SOURCE_EDGE))
                        reject("图片尺寸为 "+width+" × "+height+"，超过原图处理范围（1 亿像素、单边 16384 像素），请降低宽高后重试");
                    if(!venueVisual&&!attachment&&pixels>MAX_IMAGE_PIXELS)reject("图片尺寸为 "+width+" × "+height+"（"+BigDecimal.valueOf(pixels,4).stripTrailingZeros().toPlainString()+" 万像素），超过 "+MAX_IMAGE_PIXELS/10000+" 万像素限制，请缩小图片尺寸后重试；仅压缩文件体积不会减少像素数");
                    // 在 ImageReader 读取前采样，不能先完整解码再缩小，否则内存峰值仍由原图决定。
                    var param=reader.getDefaultReadParam();int sample=1;
                    while((venueVisual||attachment)&&((width+sample-1L)/sample)*((height+sample-1L)/sample)>MAX_IMAGE_PIXELS)sample++;
                    param.setSourceSubsampling(sample,sample,0,0);
                    var original=reader.read(frame,param);var clean=new BufferedImage(original.getWidth(),original.getHeight(),Set.of("png","gif","tiff").contains(format)?BufferedImage.TYPE_INT_ARGB:BufferedImage.TYPE_INT_RGB);
                    var graphics=clean.createGraphics();
                    try {
                        // 局部改图锁定选区外颜色，透明像素也采用原样复制，避免每次重编码都混合色值。
                        if (preserveAlphaPixels) graphics.setComposite(AlphaComposite.Src);
                        graphics.drawImage(original,0,0,null);
                    } finally { graphics.dispose(); }
                    // 不复制原图元数据，GIF/TIFF 保留帧图像，但不保留可包含个人信息的注释和 EXIF。
                    var image=new javax.imageio.IIOImage(clean,null,null);
                    if(frames>1)writer.writeToSequence(image,null);else writer.write(null,image,null);
                }
                if(frames>1)writer.endWriteSequence();target.flush();return output.toByteArray();
            } finally {writer.dispose();reader.dispose();}
        }
    }
    /** WebP 保留压缩图像及动画数据，移除 EXIF/XMP；RIFF 长度、帧头与像素边界都必须有效。 */
    private byte[] webp(byte[] bytes) throws IOException {
        if(bytes.length<20 || Integer.toUnsignedLong(java.nio.ByteBuffer.wrap(bytes,4,4).order(java.nio.ByteOrder.LITTLE_ENDIAN).getInt())!=bytes.length-8L)reject("WebP 容器长度无效");
        var output=new ByteArrayOutputStream();output.write(bytes,0,12);boolean image=false;long pixels=0;
        for(int offset=12;offset<bytes.length;) {
            if(offset+8>bytes.length)reject("WebP 条目头无效");
            String chunk=new String(bytes,offset,4,StandardCharsets.US_ASCII);long length=Integer.toUnsignedLong(java.nio.ByteBuffer.wrap(bytes,offset+4,4).order(java.nio.ByteOrder.LITTLE_ENDIAN).getInt());
            long next=offset+8L+length+(length&1);if(next>bytes.length)reject("WebP 条目大小无效");
            int data=offset+8;
            if(chunk.equals("VP8X")) {if(length!=10)reject("WebP 画布头无效");pixels=(long)(uint24(bytes,data+4)+1)*(uint24(bytes,data+7)+1);}
            if(chunk.equals("VP8 ")) {if(length<10 || (bytes[data+3]&255)!=157 || bytes[data+4]!=1 || bytes[data+5]!=42)reject("WebP 图像头无效");int w=((bytes[data+6]&255)|((bytes[data+7]&63)<<8)),h=((bytes[data+8]&255)|((bytes[data+9]&63)<<8));pixels=Math.max(pixels,(long)w*h);image=true;}
            if(chunk.equals("VP8L")) {if(length<5 || bytes[data]!=47)reject("WebP 无损头无效");int bits=java.nio.ByteBuffer.wrap(bytes,data+1,4).order(java.nio.ByteOrder.LITTLE_ENDIAN).getInt();pixels=Math.max(pixels,(long)((bits&16383)+1)*(((bits>>>14)&16383)+1));image=true;}
            if(chunk.equals("ANMF")) {if(length<24)reject("WebP 动画帧无效");pixels+=(long)(uint24(bytes,data+6)+1)*(uint24(bytes,data+9)+1);image=true;}
            if(pixels>MAX_IMAGE_PIXELS)reject("WebP 图片总像素超过限制，请缩小尺寸或减少帧数");
            if(!Set.of("EXIF","XMP ").contains(chunk)) {byte[] block=Arrays.copyOfRange(bytes,offset,(int)next);if(chunk.equals("VP8X"))block[8]&=~12;output.write(block);}
            offset=(int)next;
        }
        if(!image || pixels<=0)reject("WebP 缺少有效图像");byte[] clean=output.toByteArray();java.nio.ByteBuffer.wrap(clean,4,4).order(java.nio.ByteOrder.LITTLE_ENDIAN).putInt(clean.length-8);return clean;
    }
    private static int uint24(byte[] bytes,int offset) { return (bytes[offset]&255)|((bytes[offset+1]&255)<<8)|((bytes[offset+2]&255)<<16); }
    /** OOXML 容器仅验证结构和解压边界；恶意内容判断仍必须由扫描引擎完成。 */
    static void office(byte[] bytes,String ext) throws IOException {
        long expanded=0; int entries=0; boolean types=false,document=false; Set<String> seen=new HashSet<>();
        try (var zip=new ZipInputStream(new ByteArrayInputStream(bytes))) {
            for (var entry=zip.getNextEntry();entry!=null;entry=zip.getNextEntry()) {
                String name=entry.getName(); String lower=name.toLowerCase(Locale.ROOT);
                if (++entries>2000 || !seen.add(name) || name.contains("..") || name.contains("\\") || name.startsWith("/") || lower.contains("vbaproject") || lower.contains("embeddings/")) reject("Office 文件含不允许的嵌入内容或目录结构");
                types|=name.equals("[Content_Types].xml"); document|=name.equals(ext.equals("docx")?"word/document.xml":ext.equals("pptx")?"ppt/presentation.xml":"xl/workbook.xml");
                byte[] buffer=new byte[8192]; int size;
                while ((size=zip.read(buffer))!=-1) { expanded+=size; if (expanded>(ext.equals("pptx")?400:100)*1024*1024L || expanded>bytes.length*100L) reject("Office 文件解压比例或大小超过限制"); }
            }
        }
        if (!types || !document) reject("Office 文件结构与类型不一致");
    }
    /** clamd 仅部署于可信内网；只接受完整精确的 OK，超时、断连、命中和未知响应都拒绝。 */
    private void scan(byte[] bytes) {
        try (var socket=new Socket()) {
            socket.connect(new InetSocketAddress(config.scanHost(),config.scanPort()),config.scanTimeoutMillis());
            socket.setSoTimeout(config.scanTimeoutMillis());
            var output=new DataOutputStream(socket.getOutputStream()); output.write("zINSTREAM\0".getBytes(StandardCharsets.US_ASCII));
            for (int offset=0;offset<bytes.length;offset+=8192) { int size=Math.min(8192,bytes.length-offset); output.writeInt(size); output.write(bytes,offset,size); }
            output.writeInt(0); output.flush();
            var response=new ByteArrayOutputStream(); int value; boolean terminated=false;
            while ((value=socket.getInputStream().read())!=-1 && response.size()<1024) { if (value==0) { terminated=true; break; } response.write(value); }
            String verdict=response.toString(StandardCharsets.UTF_8);
            // 只把完整命中响应展示为恶意内容；截断、引擎错误及未知响应不能误报病毒或放行。
            if (terminated && verdict.startsWith("stream: ") && verdict.endsWith(" FOUND")) reject("检测到病毒或恶意内容，文件未保存，请更换文件或联系管理员核查");
            if (!terminated || !"stream: OK".equals(verdict)) throw new ApiException("SCAN_UNAVAILABLE","扫描服务未能完成检查，文件未保存，请稍后重试或联系管理员",HttpStatus.SERVICE_UNAVAILABLE);
        } catch (SocketTimeoutException e) {
            throw new ApiException("SCAN_TIMEOUT","安全扫描超时，文件未保存，请稍后重试",HttpStatus.SERVICE_UNAVAILABLE);
        } catch (IOException e) { throw new ApiException("SCAN_UNAVAILABLE","扫描服务不可用，文件未入库，请联系管理员",HttpStatus.SERVICE_UNAVAILABLE); }
    }
    private static String megabytes(long bytes) { return String.format(Locale.ROOT,"%.2f",bytes/(1024d*1024d)).replaceAll("\\.?0+$",""); }
    private static void reject(String message) { throw new ApiException("FILE_REJECTED",message,HttpStatus.BAD_REQUEST); }
}
