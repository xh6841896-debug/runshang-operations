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
    public record Team(int no,String name,int round2Score,int round3Score) {}
}
