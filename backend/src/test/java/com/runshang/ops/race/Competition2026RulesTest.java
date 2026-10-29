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
        assertThat(s.phase).isEqualTo("ROUND3_TIEBREAK");assertThat(s.finishers).containsExactly(1);
        assertThat(s.finalQuestions).isEqualTo(4);assertThat(s.tiebreakTeams).containsExactly(2,3,4,5);
        assertThatThrownBy(()->score(s,2,20)).isInstanceOf(ApiException.class);
        score(s,2,10);act(s,"CONFIRM_AWARDS");assertThat(s.phase).isEqualTo("AWARDS");
        assertThat(s.teams.get(1).round3Score()).isEqualTo(30);
    }
    @Test void twentyFiveBuzzerQuestionsExcludeRequiredAndResolveSummitTie() {
        var s=finals();required(s,10);
        for(int i=0;i<25;i++)act(s,"NEXT_QUESTION");
        assertThat(s.finalQuestions).isEqualTo(25);assertThat(s.phase).isEqualTo("ROUND3_TIEBREAK");
        assertThatThrownBy(()->act(s,"NEXT_QUESTION")).isInstanceOf(ApiException.class);
        score(s,1,10);score(s,2,10);
        assertThatThrownBy(()->act(s,"CONFIRM_AWARDS")).isInstanceOf(ApiException.class);
        score(s,1,10);act(s,"CONFIRM_AWARDS");assertThat(s.finishers).containsExactly(1);
    }
    @Test void finalResetPreservesPreviousRoundAndBothElementLayouts() {
        var s=finals();required(s,10);score(s,2,20);
        s.leftLayout=new RaceState.ScreenLayout(1280,1152,"CONTAIN",100,0,0,java.util.Map.of("final-name-1",new RaceState.ElementPosition(7,70)));
        act(s,"RESET_FINAL");assertThat(s.requiredAnswered).isEmpty();assertThat(s.finalQuestions).isZero();
        assertThat(s.teams.getFirst().round2Score()).isEqualTo(10);assertThat(s.teams).allMatch(t->t.round3Score()==0);
        assertThat(s.leftLayout.elements()).containsKey("final-name-1");
    }
}
