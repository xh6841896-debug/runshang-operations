package com.runshang.ops.race;

import java.util.ArrayList;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/** 一份服务端比赛快照同时供两块侧屏消费；两轮成绩分开保存，刷新和转场不会丢失上一轮数据。 */
public class RaceState {
    // 缺少版本的历史快照保持旧规则，新建 2026 场次显式选择版本 2，不重算旧成绩。
    public int rulesVersion=1;
    public String phase="ROUND2";
    public List<Team> teams=new ArrayList<>();
    public List<Integer> finalists=new ArrayList<>();
    public List<Integer> finishers=new ArrayList<>();
    public UUID leftBackground;
    public UUID rightBackground;
    public boolean reducedMotion;
    public String finalSection="REQUIRED";
    public int finalQuestions;
    public List<Integer> requiredAnswered=new ArrayList<>();
    public List<Integer> tiebreakTeams=new ArrayList<>();
    public Map<Integer,Integer> tiebreakScores=new LinkedHashMap<>();
    // 未配置题单的历史场次沿用原控制方式；新题单不保存题目或答案。
    public List<String> scenarioQuestionTypes;
    public int round2Questions;
    public int tiebreakQuestions;
    public JudgmentCheckpoint lastJudgment;
    public AwardResult awards;
    // 独立输出只改变画布映射，共用上方比赛状态；旧快照缺少此配置时沿用原生尺寸。
    public ScreenLayout leftLayout=ScreenLayout.defaults();
    public ScreenLayout rightLayout=ScreenLayout.defaults();
    // 投屏演示两屏联动。旧场次没有该字段时继续播放正式成绩。
    public String screenPresentation="LIVE";
    // 公开演示素材的操作数据与正式比赛字段独立，旧快照进入彩排时按需初始化。
    public RaceScreenDemo screenDemo;
    public record ScreenLayout(
            @jakarta.validation.constraints.Min(320) @jakarta.validation.constraints.Max(16384) int width,
            @jakarta.validation.constraints.Min(240) @jakarta.validation.constraints.Max(16384) int height,
            @jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Pattern(regexp="CONTAIN|COVER|STRETCH") String fit,
            @jakarta.validation.constraints.Min(50) @jakarta.validation.constraints.Max(200) int zoom,
            @jakarta.validation.constraints.Min(-50) @jakarta.validation.constraints.Max(50) int offsetX,
            @jakarta.validation.constraints.Min(-50) @jakarta.validation.constraints.Max(50) int offsetY,
            @jakarta.validation.constraints.Size(max=42)
            Map<@jakarta.validation.constraints.Pattern(regexp="stage-(title|subtitle)|round2-row-([1-9]|1[0-9]|20)|final-(name|progress)-[1-5]") String,
                @jakarta.validation.constraints.NotNull @jakarta.validation.Valid ElementPosition> elements) {
        // 元素只保存相对坐标，不接收 HTML、CSS 或脚本；旧布局没有 elements 时按默认位置显示。
        public ScreenLayout { elements=elements==null?Map.of():Map.copyOf(elements); }
        public static ScreenLayout defaults() { return new ScreenLayout(1280,1152,"CONTAIN",100,0,0,Map.of()); }
    }
    public record ElementPosition(
            @jakarta.validation.constraints.DecimalMin("0") @jakarta.validation.constraints.DecimalMax("100") double x,
            @jakarta.validation.constraints.DecimalMin("0") @jakarta.validation.constraints.DecimalMax("100") double y) {}
    public record Team(int no,String name,int round2Score,int round3Score) {}

    /** 一笔判分前的状态。撤销可回到原题，包括撤销导致登顶或进入加赛的判分。 */
    public record JudgmentCheckpoint(String phase,Team team,int round2Questions,int finalQuestions,int tiebreakQuestions,
            List<Integer> requiredAnswered,List<Integer> finishers,List<Integer> tiebreakTeams,
            Map<Integer,Integer> tiebreakScores) {}

    /** 后台确认后保存队号；播放端只呈现已裁定的奖项。 */
    public record AwardResult(List<Integer> firstPrize,List<Integer> secondPrize,List<Integer> thirdPrize) {}
}
