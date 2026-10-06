package com.runshang.ops.identity.auth;

import java.awt.*;
import java.awt.geom.Area;
import java.awt.geom.Ellipse2D;
import java.awt.geom.RoundRectangle2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.security.SecureRandom;
import java.util.Base64;
import javax.imageio.ImageIO;

/** 每次生成独立的拼图与缺口图片；正确横坐标仅保留在服务端挑战记录中。 */
final class LoginPuzzle {
    private static final SecureRandom RANDOM = new SecureRandom();
    record Images(String background, String piece, int target, int top) {}

    static Images create() {
        int x = 100 + RANDOM.nextInt(145), y = 28 + RANDOM.nextInt(44);
        BufferedImage background = new BufferedImage(320, 140, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = background.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        g.setPaint(new GradientPaint(0, 0, new Color(210, 229, 244), 320, 140, new Color(83, 133, 132)));
        g.fillRect(0, 0, 320, 140);
        // 随机纹理让每次拼图不同，图片不包含答案文本或可读取的坐标元数据。
        for (int i = 0; i < 65; i++) {
            g.setColor(new Color(40 + RANDOM.nextInt(150), 80 + RANDOM.nextInt(140), 90 + RANDOM.nextInt(140), 130));
            int left = RANDOM.nextInt(320), top = RANDOM.nextInt(140);
            g.fillOval(left, top, 8 + RANDOM.nextInt(55), 8 + RANDOM.nextInt(35));
        }
        Area shape = new Area(new RoundRectangle2D.Double(2, 10, 34, 34, 5, 5));
        shape.add(new Area(new Ellipse2D.Double(13, 2, 12, 16)));
        shape.add(new Area(new Ellipse2D.Double(28, 21, 16, 12)));
        BufferedImage piece = new BufferedImage(46, 46, BufferedImage.TYPE_INT_ARGB);
        Graphics2D p = piece.createGraphics();
        p.setClip(shape); p.drawImage(background, -x, -y, null); p.dispose();
        g.translate(x, y); g.setColor(new Color(0, 0, 0, 115)); g.fill(shape);
        g.setColor(new Color(255, 255, 255, 220)); g.setStroke(new BasicStroke(1.5f)); g.draw(shape); g.dispose();
        return new Images(png(background), png(piece), x, y);
    }

    private static String png(BufferedImage image) {
        try {
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            ImageIO.write(image, "png", output);
            return "data:image/png;base64," + Base64.getEncoder().encodeToString(output.toByteArray());
        } catch (IOException exception) { throw new IllegalStateException("登录拼图生成失败", exception); }
    }
}
