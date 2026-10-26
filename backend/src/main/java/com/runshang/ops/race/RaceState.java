package com.runshang.ops.race;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** 一份服务端比赛快照同时供两块侧屏消费；两轮成绩分开保存，刷新和转场不会丢失上一轮数据。 */
public class RaceState {
    public String phase="ROUND2";
    public List<Team> teams=new ArrayList<>();
    public List<Integer> finalists=new ArrayList<>();
    public List<Integer> finishers=new ArrayList<>();
    public UUID leftBackground;
    public UUID rightBackground;
    public boolean reducedMotion;
    // 独立输出只改变画布映射，共用上方比赛状态；旧快照缺少此配置时沿用原生尺寸。
    public ScreenLayout leftLayout=ScreenLayout.defaults();
    public ScreenLayout rightLayout=ScreenLayout.defaults();
    public record ScreenLayout(
            @jakarta.validation.constraints.Min(320) @jakarta.validation.constraints.Max(16384) int width,
            @jakarta.validation.constraints.Min(240) @jakarta.validation.constraints.Max(16384) int height,
            @jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Pattern(regexp="CONTAIN|COVER|STRETCH") String fit,
            @jakarta.validation.constraints.Min(50) @jakarta.validation.constraints.Max(200) int zoom,
            @jakarta.validation.constraints.Min(-50) @jakarta.validation.constraints.Max(50) int offsetX,
            @jakarta.validation.constraints.Min(-50) @jakarta.validation.constraints.Max(50) int offsetY) {
        public static ScreenLayout defaults() { return new ScreenLayout(1280,1152,"CONTAIN",100,0,0); }
    }
    public record Team(int no,String name,int round2Score,int round3Score) {}
}
