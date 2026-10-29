package com.runshang.ops.project.files;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.dockerjava.api.model.ExposedPort;
import com.github.dockerjava.api.model.PortBinding;
import com.github.dockerjava.api.model.Ports;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import com.runshang.ops.project.*;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.Duration;
import java.util.*;
import java.util.zip.*;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.ContainerLaunchException;
import org.testcontainers.containers.wait.strategy.AbstractWaitStrategy;
import org.testcontainers.junit.jupiter.*;
import org.testcontainers.utility.*;

/** 真实ClamAV及其病毒库验证良性文件、EICAR压缩样本与故障拒绝，不替代真实云桶及生产容量验收。 */
@Testcontainers(disabledWithoutDocker=true)
class ClamAvFileIntegrationTest {
    @Container static final GenericContainer<?> SCANNER=new GenericContainer<>(DockerImageName.parse(
            "dhi.io/clamav:1.5-debian13@sha256:1855c439eaf718147e0f464189156254c83e8768f294a8ef32e6099efbdb992c"))
            .withExposedPorts(3310)
            .withCopyToContainer(MountableFile.forHostPath(scannerConfig()),"/etc/clamav/clamd.conf")
            .withCreateContainerCmdModifier(command->command.getHostConfig().withPortBindings(
                    new PortBinding(Ports.Binding.bindIpAndPort("127.0.0.1",0),new ExposedPort(3310))))
            .waitingFor(new AbstractWaitStrategy() {
                /** Docker 转发端口可能在病毒库加载完成前接受连接；仅真实协议 PONG 才能证明引擎就绪。 */
                @Override protected void waitUntilReady() {
                    long deadline=System.nanoTime()+startupTimeout.toNanos();
                    while(System.nanoTime()<deadline) {
                        try(var socket=new Socket()) {
                            socket.connect(new InetSocketAddress(waitStrategyTarget.getHost(),waitStrategyTarget.getMappedPort(3310)),1000);
                            socket.setSoTimeout(1000);
                            socket.getOutputStream().write("zPING\0".getBytes(StandardCharsets.US_ASCII));
                            socket.getOutputStream().flush();
                            if(Arrays.equals(socket.getInputStream().readNBytes(5),"PONG\0".getBytes(StandardCharsets.US_ASCII))) return;
                        } catch(IOException notReady) {
                            // 启动期间断连、拒绝或读取超时只重试就绪探针，不重试或放行任何待检业务文件。
                        }
                        try { Thread.sleep(200); }
                        catch(InterruptedException interrupted) {
                            Thread.currentThread().interrupt();
                            throw new ContainerLaunchException("扫描器就绪检查被中断",interrupted);
                        }
                    }
                    throw new ContainerLaunchException("扫描器未在启动时限内返回完整 PONG");
                }
            }.withStartupTimeout(Duration.ofMinutes(3)));
    /** 源码副本与CI都读取同一部署配置，避免测试使用另一套较弱扫描策略。 */
    private static String scannerConfig() {
        for(Path parent=Path.of("").toAbsolutePath();parent!=null;parent=parent.getParent()) {
            Path candidate=parent.resolve("deploy/clamav/clamd.conf");
            if(Files.isRegularFile(candidate)) return candidate.toString();
        }
        throw new IllegalStateException("缺少正式扫描配置");
    }
    @Test void actualEngineAcceptsCleanRejectsEicarAndFailsClosedWhenStopped() throws Exception {
        var config=new FileProperties(true,true,1024*1024,Set.of("pdf","xlsx"),"https://storage.test","region","files",
                "synthetic-key","synthetic-secret",false,SCANNER.getHost(),SCANNER.getMappedPort(3310),5000,60);
        var safety=new FileSafety(config);
        byte[] clean="%PDF-1.4\nsynthetic-clean".getBytes(StandardCharsets.US_ASCII);
        assertThat(safety.prepare(new MockMultipartFile("file","clean.pdf","application/pdf",clean)).bytes()).isEqualTo(clean);
        // 真实业务导出必须同时兼容 JDK OOXML 结构检查和实际病毒引擎，不能只 mock prepare 掩盖格式问题。
        var jdbc=mock(JdbcTemplate.class);
        when(jdbc.queryForList(startsWith("SELECT name AS"),any(Object[].class))).thenReturn(List.of(Map.of("姓名","验收人员","手机号","","企业名称","验收企业","职务","","来源","验收","名单状态","FORMAL","名单ID",UUID.randomUUID())));
        var layouts=mock(com.runshang.ops.project.SpreadsheetLayoutService.class);
        when(layouts.get("ROSTER")).thenReturn(new com.runshang.ops.project.SpreadsheetLayoutService.View(0,new com.runshang.ops.project.SpreadsheetLayoutService.Configuration(30,34,List.of()),List.of(),List.of()));
        when(layouts.columns(eq("ROSTER"),anyList(),eq(false),any())).thenAnswer(call->((List<String>)call.getArgument(1)).stream().map(key->new com.runshang.ops.project.SpreadsheetLayoutService.Column(key,key,24,true)).toList());
        var exports=new ProjectExportService(jdbc,mock(ModuleAccess.class),mock(ProjectService.class),mock(ProjectDirectory.class),mock(ProjectAudit.class),new ObjectMapper(),layouts);
        byte[] generated=exports.export(UUID.randomUUID(),UUID.randomUUID(),"ROSTER",null,false,"","FORMAL");
        assertThat(safety.prepare(new MockMultipartFile("file","系统活动名单.xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",generated)).bytes()).isEqualTo(generated);
        var zipBytes=new ByteArrayOutputStream();
        try(var zip=new ZipOutputStream(zipBytes)) {
            // EICAR为标准无害检测样本；仅在内存中解码，不向用户工作区写入可触发终端防护的文件。
            for(String name:new String[]{"[Content_Types].xml","xl/workbook.xml","test/eicar.txt"}) {
                zip.putNextEntry(new ZipEntry(name));
                zip.write(name.endsWith(".txt")?Base64.getDecoder().decode("WDVPIVAlQEFQWzRcUFpYNTQoUF4pN0NDKTd9JEVJQ0FSLVNUQU5EQVJELUFOVElWSVJVUy1URVNULUZJTEUhJEgrSCo="):"synthetic".getBytes(StandardCharsets.US_ASCII));
                zip.closeEntry();
            }
        }
        assertThatThrownBy(()->safety.prepare(new MockMultipartFile("file","infected.xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",zipBytes.toByteArray())))
                .isInstanceOfSatisfying(ApiException.class,e->assertThat(e.code()).isEqualTo("FILE_REJECTED"));
        SCANNER.stop();
        assertThatThrownBy(()->safety.prepare(new MockMultipartFile("file","clean.pdf","application/pdf",clean)))
                .isInstanceOfSatisfying(ApiException.class,e->assertThat(e.code()).isEqualTo("SCAN_UNAVAILABLE"));
    }
}
