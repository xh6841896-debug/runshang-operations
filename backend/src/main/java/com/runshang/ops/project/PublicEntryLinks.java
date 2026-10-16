package com.runshang.ops.project;

import com.google.zxing.*;
import com.google.zxing.qrcode.QRCodeWriter;
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel;
import com.runshang.ops.common.exception.ApiException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/** 报名、个人绑定及签到共用部署者指定的入口，禁止以客户端 Host 生成凭证或授权回跳地址。 */
@Component
public class PublicEntryLinks {
    private final String configuredBase;
    private final SecureRandom random=new SecureRandom();
    public PublicEntryLinks(@Value("${app.registration.public-base-url:}") String configuredBase) { this.configuredBase=configuredBase; }
    public String token() { byte[] bytes=new byte[32]; random.nextBytes(bytes); return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes); }
    public String base() {
        try {
            URI uri=URI.create(configuredBase.trim()); String host=uri.getHost();
            boolean ipv4=host!=null && host.matches("(?:[0-9]{1,3}\\.){3}[0-9]{1,3}") && Arrays.stream(host.split("\\.")).allMatch(part -> Integer.parseInt(part)<=255);
            boolean local=host!=null && (host.equals("localhost") || ipv4 && (host.equals("127.0.0.1") || host.startsWith("192.168.") || host.startsWith("10.") || host.matches("172\\.(1[6-9]|2[0-9]|3[01])\\..*")));
            // 公网必须 HTTPS；部署者可指定 /hwpx 这类固定目录，禁止账号、查询、片段、转义和路径穿越。
            String path=uri.getRawPath();
            if (configuredBase.length()>300 || host==null || uri.getUserInfo()!=null || uri.getQuery()!=null || uri.getFragment()!=null
                || !("https".equals(uri.getScheme()) || "http".equals(uri.getScheme()) && local)
                || path==null || !path.matches("(?:/[A-Za-z0-9_-]+)*/?")) throw new IllegalArgumentException();
            return uri.toASCIIString().replaceAll("/+$","");
        } catch (IllegalArgumentException exception) { throw new ApiException("REGISTRATION_ADDRESS","请配置有效的 APP_REGISTRATION_PUBLIC_BASE_URL 报名网址",HttpStatus.CONFLICT); }
    }
    public String qr(String url) {
        try {
            var matrix=new QRCodeWriter().encode(url,BarcodeFormat.QR_CODE,0,0,Map.of(EncodeHintType.MARGIN,4,EncodeHintType.ERROR_CORRECTION,ErrorCorrectionLevel.M));
            var svg=new StringBuilder("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"320\" height=\"320\" viewBox=\"0 0 "+matrix.getWidth()+" "+matrix.getHeight()+"\" shape-rendering=\"crispEdges\"><rect width=\"100%\" height=\"100%\" fill=\"white\"/><path fill=\"black\" d=\"");
            for (int y=0;y<matrix.getHeight();y++) for (int x=0;x<matrix.getWidth();x++) if (matrix.get(x,y)) svg.append("M").append(x).append(' ').append(y).append("h1v1h-1z");
            svg.append("\"/></svg>"); return "data:image/svg+xml;base64,"+Base64.getEncoder().encodeToString(svg.toString().getBytes(StandardCharsets.UTF_8));
        } catch (WriterException exception) { throw new IllegalStateException("二维码生成失败",exception); }
    }
}
