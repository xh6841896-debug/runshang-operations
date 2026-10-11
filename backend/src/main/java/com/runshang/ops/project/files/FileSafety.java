package com.runshang.ops.project.files;

import com.runshang.ops.common.exception.ApiException;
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
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/** 文件边界集中校验；拒绝宏、加密压缩包和未知格式，扫描失败时禁止降级为可用文件。 */
@Component
@EnableConfigurationProperties(FileProperties.class)
public class FileSafety {
    public record CleanFile(String name,String type,byte[] bytes) {}
    private final FileProperties config;
    // 重绘会同时持有原图和清理图；保留像素边界以控制小内存服务器的单次解码开销。
    private static final long MAX_IMAGE_PIXELS=20_000_000;
    private static final Map<String,String> MIME=Map.of("pdf","application/pdf","png","image/png","jpg","image/jpeg","jpeg","image/jpeg",
            "docx","application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "xlsx","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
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
        return Map.of("available",available(),"maxBytes",config.maxBytes(),"maxImagePixels",MAX_IMAGE_PIXELS,"extensions",config.allowedExtensions());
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
    public CleanFile prepare(MultipartFile file) {
        requireAvailable(); String name=Normalizer.normalize(Objects.toString(file.getOriginalFilename(),""),Normalizer.Form.NFKC);
        if (name.isBlank() || name.length()>160 || name.matches(".*[\\\\/:*?\"<>|\\p{Cntrl}\\p{Cf}].*") || name.startsWith(".") || name.endsWith(".") || !name.equals(name.trim())) reject("文件名无效，请使用不含路径或控制字符的名称");
        int dot=name.lastIndexOf('.'); String ext=dot<0?"":name.substring(dot+1).toLowerCase(Locale.ROOT);
        if (!config.allowedExtensions().contains(ext)) reject("不支持此文件格式，请选择 "+String.join("、",new TreeSet<>(config.allowedExtensions()))+" 文件");
        if (!Objects.equals(MIME.get(ext),file.getContentType())) reject("文件声明类型与扩展名不匹配，请重新导出为正确格式后上传");
        if (file.isEmpty()) reject("文件为空，请重新选择有内容的文件");
        if (file.getSize()>config.maxBytes()) reject("文件超过单文件 "+megabytes(config.maxBytes())+" MB 限制，请缩小文件后重试");
        try (InputStream input=file.getInputStream()) {
            byte[] bytes=input.readNBytes((int)config.maxBytes()+1);
            if (bytes.length==0) reject("文件为空，请重新选择有内容的文件");
            if (bytes.length>config.maxBytes()) reject("单文件最多 "+megabytes(config.maxBytes())+" MB，请缩小文件后重试");
            boolean signature=switch(ext) {
                case "pdf" -> starts(bytes,new byte[]{37,80,68,70,45});
                case "png" -> starts(bytes,new byte[]{(byte)137,80,78,71,13,10,26,10});
                case "jpg","jpeg" -> starts(bytes,new byte[]{(byte)255,(byte)216,(byte)255});
                case "docx","xlsx" -> starts(bytes,new byte[]{80,75,3,4});
                default -> false;
            };
            if (!signature) reject("文件内容与扩展名不一致");
            scan(bytes);
            if (Set.of("png","jpg","jpeg").contains(ext)) bytes=image(bytes,ext);
            if (Set.of("docx","xlsx").contains(ext)) office(bytes,ext);
            if (bytes.length>config.maxBytes()) reject("图片清理后的文件超过单文件 "+megabytes(config.maxBytes())+" MB 限制，请缩小图片尺寸后重试");
            // 只有重编码图片改变了字节，需要复扫；PDF 和 Office 保留原字节，不重复扫描。
            if (Set.of("png","jpg","jpeg").contains(ext)) scan(bytes);
            return new CleanFile(name,MIME.get(ext),bytes);
        } catch (IOException e) { throw new ApiException("FILE_PROCESSING_FAILED","无法安全读取或处理此文件",HttpStatus.BAD_REQUEST); }
    }
    /** 在解码前限制像素，重新绘制到新图像并编码，避免复制 EXIF、定位信息或附加元数据。 */
    private byte[] image(byte[] bytes,String extension) throws IOException {
        try (var input=ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
            var readers=ImageIO.getImageReaders(input);
            if (!readers.hasNext()) { reject("图片无法解码"); return bytes; }
            var reader=readers.next();
            try {
                reader.setInput(input,true,true); int width=reader.getWidth(0),height=reader.getHeight(0);
                if (width<=0 || height<=0) reject("图片宽高无效，请重新导出图片后上传");
                long pixels=(long)width*height;
                if (pixels>MAX_IMAGE_PIXELS) reject("图片尺寸为 "+width+" × "+height+"（"+BigDecimal.valueOf(pixels,4).stripTrailingZeros().toPlainString()+" 万像素），超过 "+MAX_IMAGE_PIXELS/10000+" 万像素限制，请缩小图片尺寸后重试；仅压缩文件体积不会减少像素数");
                BufferedImage original=reader.read(0),clean=new BufferedImage(width,height,"png".equals(extension)?BufferedImage.TYPE_INT_ARGB:BufferedImage.TYPE_INT_RGB);
                var graphics=clean.createGraphics(); try { graphics.drawImage(original,0,0,null); } finally { graphics.dispose(); }
                var output=new ByteArrayOutputStream();
                if (!ImageIO.write(clean,"png".equals(extension)?"png":"jpeg",output)) reject("图片无法安全编码");
                return output.toByteArray();
            } finally { reader.dispose(); }
        }
    }
    /** OOXML 容器仅验证结构和解压边界；恶意内容判断仍必须由扫描引擎完成。 */
    private void office(byte[] bytes,String ext) throws IOException {
        long expanded=0; int entries=0; boolean types=false,document=false; Set<String> seen=new HashSet<>();
        try (var zip=new ZipInputStream(new ByteArrayInputStream(bytes))) {
            for (var entry=zip.getNextEntry();entry!=null;entry=zip.getNextEntry()) {
                String name=entry.getName(); String lower=name.toLowerCase(Locale.ROOT);
                if (++entries>2000 || !seen.add(name) || name.contains("..") || name.contains("\\") || name.startsWith("/") || lower.contains("vbaproject") || lower.contains("embeddings/")) reject("Office 文件含不允许的嵌入内容或目录结构");
                types|=name.equals("[Content_Types].xml"); document|=name.equals(ext.equals("docx")?"word/document.xml":"xl/workbook.xml");
                byte[] buffer=new byte[8192]; int size;
                while ((size=zip.read(buffer))!=-1) { expanded+=size; if (expanded>100*1024*1024L || expanded>bytes.length*100L) reject("Office 文件解压比例或大小超过限制"); }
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
        } catch (IOException e) { throw new ApiException("SCAN_UNAVAILABLE","扫描服务不可用，文件未入库，请联系管理员",HttpStatus.SERVICE_UNAVAILABLE); }
    }
    private boolean starts(byte[] bytes,byte[] prefix) { return bytes.length>=prefix.length && Arrays.equals(Arrays.copyOf(bytes,prefix.length),prefix); }
    private static String megabytes(long bytes) { return String.format(Locale.ROOT,"%.2f",bytes/(1024d*1024d)).replaceAll("\\.?0+$",""); }
    private static void reject(String message) { throw new ApiException("FILE_REJECTED",message,HttpStatus.BAD_REQUEST); }
}
