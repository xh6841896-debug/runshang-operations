package com.runshang.ops.project;

import static org.assertj.core.api.Assertions.*;
import java.awt.image.BufferedImage;
import java.io.*;
import java.util.Random;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;

/** 用真实图片编码验证大图副本，不把上传上限放宽误当成云端协议同步放宽。 */
class VenueVisualImageTest {
    @Test void largeTransparentImageGetsBoundedPreviewAndCloudCopies()throws Exception{
        var source=new BufferedImage(1800,1400,BufferedImage.TYPE_INT_ARGB);var random=new Random(15);
        for(int y=0;y<source.getHeight();y++)for(int x=0;x<source.getWidth();x++)source.setRGB(x,y,random.nextInt());
        var output=new ByteArrayOutputStream();ImageIO.write(source,"png",output);byte[] original=output.toByteArray();
        assertThat(original.length).isGreaterThan(5_000_000);
        var preview=VenueVisualImage.fit(original,"image/png",VenueVisualImage.PREVIEW_BYTES);
        var render=VenueVisualImage.fit(original,"image/png",VenueVisualImage.RENDER_BYTES);
        assertThat(preview.bytes().length).isLessThanOrEqualTo(VenueVisualImage.PREVIEW_BYTES);
        assertThat(render.bytes().length).isLessThanOrEqualTo(VenueVisualImage.RENDER_BYTES);
        var decoded=ImageIO.read(new ByteArrayInputStream(render.bytes()));
        assertThat(decoded.getColorModel().hasAlpha()).isTrue();assertThat((double)decoded.getWidth()/decoded.getHeight()).isCloseTo(1800d/1400,within(.003));
        assertThat(output.toByteArray()).isEqualTo(original);
    }
    @Test void opaquePngUsesPhotographicCopyWithoutReducingReadableDimensions()throws Exception{
        var source=new BufferedImage(800,800,BufferedImage.TYPE_INT_ARGB);var random=new Random(20);
        for(int y=0;y<800;y++)for(int x=0;x<800;x++)source.setRGB(x,y,random.nextInt()|0xff000000);
        var output=new ByteArrayOutputStream();ImageIO.write(source,"png",output);
        var result=VenueVisualImage.fit(output.toByteArray(),"image/png",VenueVisualImage.RENDER_BYTES);
        assertThat(result.mime()).isEqualTo("image/jpeg");assertThat(ImageIO.read(new ByteArrayInputStream(result.bytes())).getWidth()).isEqualTo(800);
    }

}
