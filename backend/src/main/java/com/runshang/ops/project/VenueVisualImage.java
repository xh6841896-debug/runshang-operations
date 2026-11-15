package com.runshang.ops.project;

import com.runshang.ops.common.exception.ApiException;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import javax.imageio.ImageIO;
import org.springframework.http.HttpStatus;

/** 安全清理后的素材保存在私有存储；网页和云端按传输预算生成副本，不要求员工手工压缩设计稿。 */
final class VenueVisualImage {
    static final int MAX_UPLOAD_BYTES=com.runshang.ops.project.files.FileSafety.VENUE_VISUAL_MAX_BYTES;
    static final int PREVIEW_BYTES=4_000_000;
    static final int RENDER_BYTES=1_000_000;
    record Image(byte[] bytes,String mime) {}
    private VenueVisualImage() {}

    /** 安全清理后的PNG容器可能带全不透明alpha通道；只有真实透明像素才必须保留PNG副本。 */
    private static boolean transparent(BufferedImage image){
        if(!image.getColorModel().hasAlpha())return false;
        for(int y=0;y<image.getHeight();y++)for(int x=0;x<image.getWidth();x++)if((image.getRGB(x,y)>>>24)!=255)return true;
        return false;
    }
    static Image fit(byte[] original,String mime,int budget) {
        if(original.length<=budget)return new Image(original,mime);
        try {
            var source=ImageIO.read(new ByteArrayInputStream(original));
            if(source==null)throw new IOException("Decoded image missing");
            boolean alpha=transparent(source);String format=alpha?"png":"jpeg";
            double scale=Math.min(1,4096d/Math.max(source.getWidth(),source.getHeight()));
            while(true){
                int width=Math.max(1,(int)Math.round(source.getWidth()*scale)),height=Math.max(1,(int)Math.round(source.getHeight()*scale));
                var image=new BufferedImage(width,height,alpha?BufferedImage.TYPE_INT_ARGB:BufferedImage.TYPE_INT_RGB);
                var graphics=image.createGraphics();
                try{graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION,RenderingHints.VALUE_INTERPOLATION_BICUBIC);graphics.drawImage(source,0,0,width,height,null);}finally{graphics.dispose();}
                var output=new ByteArrayOutputStream();ImageIO.write(image,format,output);image.flush();
                byte[] bytes=output.toByteArray();
                if(bytes.length<=budget){source.flush();return new Image(bytes,alpha?"image/png":"image/jpeg");}
                // 缩小的是传输副本，透明底与宽高比保留；私有素材及已保存方案不受影响。
                scale*=.75;
            }
        }catch(IOException failure){throw new ApiException("VENUE_VISUAL_INVALID","无法生成主视觉预览，请重新导出PNG或JPG图片后上传",HttpStatus.BAD_REQUEST);}
    }
}
