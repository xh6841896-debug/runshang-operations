package com.runshang.ops.race;

import com.runshang.ops.common.exception.ApiException;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;

/** 定向覆盖用户确认的两轮新规则；不启动无关业务模块，旧规则测试继续独立保留。 */
class Competition2026RulesTest {
    private RaceState state() { return RaceRules.create(IntStream.rangeClosed(1,10).mapToObj(n->"队伍"+n).toList(),2); }
    private void act(RaceState state,String action) { RaceRules.apply(state,action,null,null,true,false); }
    private void score(RaceState state,int no,int delta) { RaceRules.apply(state,"SCORE",no,delta,false,false); }
    private RaceState finals() {
        var s=state();
        for (int no=1;no<=5;no++) score(s,no,10);
        act(s,"QUALIFY"); act(s,"START_FINAL");
        return s;
    }
    private void required(RaceState s,int delta) { for(int no=1;no<=5;no++) score(s,no,delta); act(s,"START_BUZZER"); }

    @Test void createsOnlyTenFinalistsAndDoesNotReinterpretLegacyScenes() {
        assertThat(state().rulesVersion).isEqualTo(2);
        var names=IntStream.rangeClosed(1,6).mapToObj(n->"队"+n).toList();
        assertThat(RaceRules.create(names).rulesVersion).isEqualTo(1);
        assertThatThrownBy(()->RaceRules.create(names,2)).isInstanceOf(ApiException.class);
        assertThat(RaceRules.create(List.of(),2).teams).isEmpty();
    }
    @Test void scenarioZeroAndWrongAnswersNeverProduceNegativePoints() {
        var s=state();score(s,1,10);score(s,1,0);assertThat(s.teams.getFirst().round2Score()).isEqualTo(10);
        score(s,1,-10);score(s,1,-10);assertThat(s.teams.getFirst().round2Score()).isZero();
        assertThatThrownBy(()->score(s,1,30)).isInstanceOf(ApiException.class);
    }
    @Test void allTeamsAtQualificationBoundaryEnterSeparateTiebreak() {
        var s=state();for(int no=1;no<=4;no++)score(s,no,10);
        assertThatThrownBy(()->act(s,"QUALIFY")).isInstanceOf(ApiException.class);
        act(s,"START_TIEBREAK");assertThat(s.tiebreakTeams).containsExactly(5,6,7,8,9,10);
        assertThatThrownBy(()->score(s,1,10)).isInstanceOf(ApiException.class);
        score(s,6,10);act(s,"QUALIFY");
        assertThat(s.finalists).containsExactly(1,2,3,4,6);
        assertThat(s.teams.get(5).round2Score()).isZero();
    }
    @Test void requiredQuestionsFollowTeamNumberAndCannotBeAnsweredTwice() {
        var s=finals();assertThatThrownBy(()->act(s,"START_BUZZER")).isInstanceOf(ApiException.class);
        assertThatThrownBy(()->score(s,2,10)).isInstanceOf(ApiException.class);
        score(s,1,-30);assertThat(s.teams.getFirst().round3Score()).isZero();
        assertThatThrownBy(()->score(s,1,30)).isInstanceOf(ApiException.class);
        for(int no=2;no<=5;no++)score(s,no,10);
        act(s,"START_BUZZER");assertThat(s.finalQuestions).isZero();
        assertThatThrownBy(()->score(s,2,10)).isInstanceOf(ApiException.class);
        score(s,2,-20);assertThat(s.teams.get(1).round3Score()).isZero();
    }
    @Test void reachingOneHundredStopsRegularPlayAndUsesPrizeBoundaryTiebreak() {
        var s=finals();required(s,30);
        for(int i=0;i<4;i++){score(s,1,20);if(i<3)act(s,"NEXT_QUESTION");}
        assertThat(s.phase).isEqualTo("FINAL_REVIEW");assertThat(s.finishers).containsExactly(1);
        assertThat(s.finalQuestions).isEqualTo(4);assertThat(s.tiebreakTeams).containsExactly(2,3,4,5);
        assertThatThrownBy(()->act(s,"CONFIRM_AWARDS")).isInstanceOf(ApiException.class);
        assertThatThrownBy(()->score(s,2,10)).isInstanceOf(ApiException.class);
        act(s,"START_TIEBREAK");
        assertThatThrownBy(()->score(s,2,20)).isInstanceOf(ApiException.class);
        // 未配题单的 2026 场次也能按题记加时，无人抢答只增加题数。
        judge(s,1,null,0);judge(s,2,2,10);
        assertThat(s.tiebreakQuestions).isEqualTo(2);
        assertThat(s.phase).isEqualTo("FINAL_REVIEW");assertThat(s.awards).isNull();
        assertThatThrownBy(()->act(s,"START_TIEBREAK")).isInstanceOf(ApiException.class);
        assertThatThrownBy(()->score(s,2,10)).isInstanceOf(ApiException.class);
        act(s,"CONFIRM_AWARDS");assertThat(s.phase).isEqualTo("AWARDS");
        assertThat(s.teams.get(1).round3Score()).isEqualTo(30);
    }
    @Test void twentyFiveBuzzerQuestionsExcludeRequiredAndResolveSummitTie() {
        var s=finals();required(s,10);
        for(int i=0;i<25;i++)act(s,"NEXT_QUESTION");
        assertThat(s.finalQuestions).isEqualTo(25);assertThat(s.phase).isEqualTo("FINAL_REVIEW");
        assertThatThrownBy(()->act(s,"NEXT_QUESTION")).isInstanceOf(ApiException.class);
        act(s,"START_TIEBREAK");score(s,1,10);
        assertThatThrownBy(()->act(s,"CONFIRM_AWARDS")).isInstanceOf(ApiException.class);
        score(s,2,10);
        assertThat(s.phase).isEqualTo("ROUND3_TIEBREAK");
        score(s,1,10);act(s,"CONFIRM_AWARDS");assertThat(s.finishers).containsExactly(1);
    }
    @Test void finalResetPreservesPreviousRoundAndBothElementLayouts() {
        var s=finals();required(s,10);score(s,2,20);
        s.leftLayout=new RaceState.ScreenLayout(1280,1152,"CONTAIN",100,0,0,java.util.Map.of("final-name-1",new RaceState.ElementPosition(7,70)));
        act(s,"RESET_FINAL");assertThat(s.requiredAnswered).isEmpty();assertThat(s.finalQuestions).isZero();
        assertThat(s.teams.getFirst().round2Score()).isEqualTo(10);assertThat(s.teams).allMatch(t->t.round3Score()==0);
        assertThat(s.leftLayout.elements()).containsKey("final-name-1");
    }

    /** 题单判分覆盖实际按钮提交、跳题和旧题号重放。 */
    private void judge(RaceState s,int question,Integer team,int delta) {
        RaceRules.apply(s,"JUDGE_QUESTION",team,delta,false,false,question);
    }

    private RaceState plannedRound2() {
        var s=state();
        Competition2026Rules.configureQuestions(s,List.of("MULTIPLE","SINGLE"));
        for (int no=1;no<=4;no++) judge(s,no,no,10);
        for (int question=5;question<=20;question++) judge(s,question,null,0);
        return s;
    }

    @Test void scenarioUsesConfiguredTypeAndCannotScoreTheSameQuestionTwice() {
        var s=plannedRound2();
        assertThatThrownBy(()->act(s,"QUALIFY")).isInstanceOf(ApiException.class);
        assertThatThrownBy(()->score(s,1,10)).isInstanceOf(ApiException.class);
        assertThatThrownBy(()->judge(s,21,1,-10)).isInstanceOf(ApiException.class);
        judge(s,21,1,0);
        assertThatThrownBy(()->judge(s,21,1,10)).isInstanceOf(ApiException.class);
        assertThatThrownBy(()->judge(s,22,1,0)).isInstanceOf(ApiException.class);
        judge(s,22,1,-10);
        assertThat(s.teams.getFirst().round2Score()).isZero();
        assertThat(s.round2Questions).isEqualTo(22);
        assertThatThrownBy(()->judge(s,23,1,10)).isInstanceOf(ApiException.class);
        assertThatThrownBy(()->Competition2026Rules.configureQuestions(s,List.of("SINGLE"))).isInstanceOf(ApiException.class);
    }

    private RaceState plannedFinal() {
        var s=plannedRound2();
        judge(s,21,null,0); judge(s,22,null,0);
        act(s,"START_TIEBREAK"); judge(s,1,6,10); act(s,"QUALIFY");
        assertThat(s.finalists).containsExactly(1,2,3,4,6);
        act(s,"START_FINAL");
        return s;
    }

    @Test void reachingSummitCountsOnceAndUndoRestoresTheOriginalQuestion() {
        var s=plannedFinal();
        for (int i=0;i<5;i++) judge(s,i+1,s.finalists.get(i),30);
        act(s,"START_BUZZER");
        for (int question=1;question<=4;question++) judge(s,question,1,20);
        assertThat(s.phase).isEqualTo("FINAL_REVIEW");
        assertThat(s.finalQuestions).isEqualTo(4);
        act(s,"START_TIEBREAK");
        // 刚开加时但还未判题，也能纠正触发达线的最近一题。
        act(s,"UNDO_JUDGMENT");
        assertThat(s.phase).isEqualTo("ROUND3");
        assertThat(s.finalQuestions).isEqualTo(3);
        assertThat(s.finishers).isEmpty();
        assertThat(s.teams.getFirst().round3Score()).isEqualTo(90);
        judge(s,4,1,20); act(s,"START_TIEBREAK"); judge(s,1,6,10);
        assertThat(s.phase).isEqualTo("FINAL_REVIEW");
        act(s,"UNDO_JUDGMENT");
        assertThat(s.phase).isEqualTo("ROUND3_TIEBREAK");
        assertThat(s.tiebreakScores.get(6)).isZero();
        judge(s,1,6,10); act(s,"CONFIRM_AWARDS");
        assertThat(s.awards.firstPrize()).containsExactly(1,6);
        assertThat(s.awards.secondPrize()).containsExactly(2,3,4);
        assertThat(s.awards.thirdPrize()).containsExactly(5,7,8,9,10);
        assertThatThrownBy(()->act(s,"UNDO_JUDGMENT")).isInstanceOf(ApiException.class);
    }

    @Test void unansweredQuestionsFinishTheBuzzerRoundAtTwentyFive() {
        var s=plannedFinal();
        judge(s,1,1,30); judge(s,2,2,10);
        judge(s,3,3,-10); judge(s,4,4,-10); judge(s,5,6,-10);
        act(s,"START_BUZZER");
        for (int question=1;question<=25;question++) judge(s,question,null,0);
        assertThat(s.finalQuestions).isEqualTo(25);
        assertThat(s.phase).isEqualTo("FINAL_REVIEW");
        assertThatThrownBy(()->judge(s,26,1,20)).isInstanceOf(ApiException.class);
        act(s,"CONFIRM_AWARDS");
        assertThat(s.finishers).containsExactly(1);
        assertThat(s.awards.firstPrize()).containsExactly(1,2);
    }
}
