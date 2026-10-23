package com.runshang.ops.race;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** 赛事状态模型，分别表达队伍成绩、轮次和播放参数。 */
public class RaceState {
    public String phase = "ROUND2";
    public List<RaceState.Team> teams = new ArrayList<>();
    public List<Integer> finalists = new ArrayList<>();
    public List<Integer> finishers = new ArrayList<>();
    public UUID leftBackground;
    public UUID rightBackground;
    public boolean reducedMotion;
    public RaceState.ScreenLayout leftLayout = RaceState.ScreenLayout.defaults();
    public RaceState.ScreenLayout rightLayout = RaceState.ScreenLayout.defaults();

    public record ScreenLayout(
        @Min(320L) @Max(16384L) int width,
        @Min(240L) @Max(16384L) int height,
        @NotBlank @Pattern(regexp = "CONTAIN|COVER|STRETCH") String fit,
        @Min(50L) @Max(200L) int zoom,
        @Min(-50L) @Max(50L) int offsetX,
        @Min(-50L) @Max(50L) int offsetY
    ) {
        public static RaceState.ScreenLayout defaults() {
            return new RaceState.ScreenLayout(1280, 1152, "CONTAIN", 100, 0, 0);
        }
    }

    public record Team(int no, String name, int round2Score, int round3Score) {
    }
}
