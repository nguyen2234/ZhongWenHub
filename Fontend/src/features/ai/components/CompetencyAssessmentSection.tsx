import React from 'react';
import { AlertCircle, ArrowRight, BrainCircuit, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStudentCompetency } from '../context/StudentCompetencyContext';
import { CompetencyRadarChart, getCompetencyAxes, isCompetencyAssessed } from './CompetencyRadarChart';
import { masteryTierLabel, recommendationEvidenceRows, safeRecommendationDestination } from './competency-utils';
import './competency-views.css';

export const CompetencyAssessmentSection: React.FC = () => {
  const navigate = useNavigate();
  const {
    profile,
    profileLoading,
    profileError,
    recommendations,
    recommendationsLoading,
    recommendationsError,
    loadProfile,
    loadRecommendations,
  } = useStudentCompetency(true);

  if (profileLoading && !profile) {
    return <section className="competency-assessment-state" role="status" aria-busy="true"><span className="competency-spinner" /><div><strong>Đang tải hồ sơ năng lực</strong><p>Đang tổng hợp kết quả theo kỹ năng.</p></div></section>;
  }

  if (profileError && !profile) {
    return <section className="competency-assessment-state is-error" role="alert"><AlertCircle size={20} /><div><strong>Không thể tải đánh giá năng lực</strong><p>{profileError}</p></div><button type="button" onClick={() => void loadProfile(true)}><RefreshCw size={14} />Thử lại</button></section>;
  }

  if (!profile) return null;

  const axes = getCompetencyAxes(profile.macroSkills);
  const measuredCount = axes.filter((axis) => axis.assessed).length;
  const hasAssessment = measuredCount > 0;
  const average = hasAssessment && Number.isFinite(profile.overallMasteryPercent) ? `${Math.round(profile.overallMasteryPercent)}%` : '—';
  const confidence = hasAssessment && Number.isFinite(profile.confidenceScore) ? `${Math.round(profile.confidenceScore * 100)}%` : '—';
  const tierLabel = profile.assessmentStatus === 'CALIBRATED' ? 'Đã hiệu chỉnh' : profile.assessmentStatus === 'ASSESSED' ? 'Đã đánh giá' : profile.assessmentStatus === 'IN_PROGRESS' ? 'Đang tích lũy dữ liệu' : 'Chưa đánh giá';
  const recommendationItems = recommendations?.recommendations ?? [];
  const safeRecommendations = recommendationItems.filter((item) => safeRecommendationDestination(item.destinationRoute));

  return (
    <section className="competency-assessment" aria-labelledby="competency-assessment-title">
      <header className="competency-assessment-heading">
        <div className="competency-overview-icon"><BrainCircuit size={19} /></div>
        <div><p>ĐÁNH GIÁ NĂNG LỰC</p><h2 id="competency-assessment-title">Hồ sơ năng lực tiếng Trung</h2><span>{profile.totalEvaluations} lượt đánh giá · {tierLabel}</span></div>
        <button type="button" onClick={() => void loadProfile(true)} disabled={profileLoading} aria-label="Làm mới hồ sơ năng lực"><RefreshCw size={15} className={profileLoading ? 'is-spinning' : ''} />Làm mới</button>
      </header>

      {profileError && <div className="competency-inline-error" role="alert"><span>Hồ sơ hiển thị có thể đã cũ: {profileError}</span><button type="button" onClick={() => void loadProfile(true)}><RefreshCw size={14} />Thử lại</button></div>}
      {!hasAssessment && <div className="competency-not-assessed" role="status"><strong>Chưa có đủ dữ liệu để đánh giá năng lực</strong><span>Hãy tiếp tục làm bài học và hoạt động luyện tập. Các kỹ năng chưa được đo sẽ được ghi là “Chưa đánh giá”, không hiển thị như điểm 0.</span></div>}

      <div className="competency-assessment-overview">
        <div className="competency-assessment-chart-card">
          <div className="competency-card-heading"><div><p>BIỂU ĐỒ KỸ NĂNG</p><h3>Mức thành thạo hiện tại</h3></div><span>0–100%</span></div>
          <CompetencyRadarChart skills={profile.macroSkills} mode="full" />
        </div>
        <div className="competency-assessment-summary">
          <div className="competency-stat-row"><span>HSK mục tiêu</span><strong>{profile.selectedHskLevel ? `HSK ${profile.selectedHskLevel}` : 'Chưa thiết lập'}</strong></div>
          <div className="competency-stat-row"><span>HSK ước tính</span><strong>{profile.estimatedHskLevel ? `HSK ${profile.estimatedHskLevel}` : 'Chưa đủ dữ liệu'}</strong></div>
          <div className="competency-stat-row"><span>Thành thạo trung bình</span><strong>{average}</strong></div>
          <div className="competency-stat-row"><span>Độ tin cậy tổng thể</span><strong>{confidence}</strong></div>
          <p className="competency-method-note">Điểm thành thạo và độ tin cậy được cung cấp bởi hồ sơ BKT. Độ tin cậy thấp nghĩa là hệ thống cần thêm lượt luyện tập để đánh giá chắc chắn hơn.</p>
          {!profile.hasSpeakingAudioData && profile.speakingAudioNote && <p className="competency-method-note">{profile.speakingAudioNote}</p>}
        </div>
      </div>

      <section className="competency-skill-section" aria-labelledby="competency-skills-title">
        <div className="competency-card-heading"><div><p>KẾT QUẢ THEO KỸ NĂNG</p><h3 id="competency-skills-title">Điểm thành thạo và độ tin cậy</h3></div><span>{measuredCount}/7 có dữ liệu</span></div>
        <div className="competency-skill-grid">
          {axes.map((axis) => {
            const skill = axis.skill;
            if (!skill) return null;
            const assessed = isCompetencyAssessed(skill);
            return (
              <article key={axis.id} className={`competency-skill-card ${assessed ? '' : 'is-unassessed'}`}>
                <div className="competency-skill-card-heading"><h4>{skill.labelVi || axis.label}</h4><span>{masteryTierLabel(skill.masteryTier)}</span></div>
                <div className="competency-skill-score-row"><strong>{assessed ? `${Math.round(skill.masteryPercent)}%` : '—'}</strong><span>{assessed ? `${skill.totalAttempts} lượt` : 'Chưa đánh giá'}</span></div>
                {assessed && <div className="competency-progress-track" role="img" aria-label={`${axis.label}: ${Math.round(skill.masteryPercent)} phần trăm`}><span style={{ width: `${Math.min(100, Math.max(0, skill.masteryPercent))}%` }} /></div>}
                <p>Độ tin cậy: {assessed ? `${Math.round(skill.confidenceScore * 100)}%` : '—'}</p>
                {skill.weakTopics.length > 0 && <small>Cần ôn: {skill.weakTopics.join(' · ')}</small>}
              </article>
            );
          })}
        </div>
      </section>

      {profile.lowReliabilitySessionCount > 0 && (
        <div className="competency-inline-state" role="status" data-testid="competency-session-quality-note">
          {profile.sessionQualityNoteVi}
        </div>
      )}

      <div className="competency-strength-weak-grid">
        <section className="competency-insight-panel" aria-labelledby="competency-strengths-title">
          <div className="competency-card-heading"><div><p>ĐIỂM MẠNH</p><h3 id="competency-strengths-title">Bạn đang làm tốt</h3></div></div>
          {profile.topStrengths.length ? <ul>{profile.topStrengths.map((strength) => <li key={strength}>{strength}</li>)}</ul> : <p className="competency-empty-copy">Chưa có điểm mạnh được xác nhận. Tiếp tục luyện tập để hệ thống ghi nhận.</p>}
        </section>
        <section className="competency-insight-panel" aria-labelledby="competency-weaknesses-title">
          <div className="competency-card-heading"><div><p>ƯU TIÊN CỦNG CỐ</p><h3 id="competency-weaknesses-title">Kỹ năng và kiến thức cần ôn</h3></div></div>
          {profile.topWeakConcepts.length ? <ul className="competency-weak-list">{profile.topWeakConcepts.map((item) => {
            const destination = safeRecommendationDestination(item.recommendedActionRoute);
            return <li key={item.conceptCode}><div><strong>{item.titleVi}</strong><span>{item.evidenceVi}</span><small>{item.evidenceStatus === 'CONFIRMED' ? 'Điểm yếu đã được xác nhận' : 'Tín hiệu ban đầu, cần thêm dữ liệu'} · HSK {item.hskLevel} · {item.totalAttempts} lượt làm · {item.incorrectAttempts} lượt sai · độ tin cậy {Math.round(item.confidenceScore * 100)}%</small></div>{destination && <button type="button" aria-label={`Luyện tập: ${item.titleVi}`} onClick={() => navigate(destination)}><ArrowRight size={15} /></button>}</li>;
          })}</ul> : <p className="competency-empty-copy">Chưa ghi nhận điểm yếu cần ưu tiên từ dữ liệu hiện có.</p>}
        </section>
      </div>

      <section className="competency-recommendation-section" aria-labelledby="competency-recommendations-title">
        <div className="competency-card-heading"><div><p>LỘ TRÌNH GỢI Ý</p><h3 id="competency-recommendations-title">Đề xuất cá nhân hóa</h3></div></div>
        {recommendationsLoading ? <div className="competency-inline-state" role="status"><span className="competency-spinner" />Đang tải đề xuất…</div> : recommendationsError ? (
          <div className="competency-inline-error" role="alert"><span>{recommendationsError}</span><button type="button" onClick={() => void loadRecommendations(true)}>Thử lại</button></div>
        ) : safeRecommendations.length ? (
          <ul className="competency-recommendation-list">{safeRecommendations.map((item) => {
            const destination = safeRecommendationDestination(item.destinationRoute);
            if (!destination) return null;
            const evidenceRows = recommendationEvidenceRows(item.evidenceData);
            return <li key={item.id}><div><span>{item.badge || item.category}</span><strong>{item.title}</strong><p>{item.reason}</p><small>{item.pedagogicalGoalVi || `${item.estimatedMinutes} phút`}</small>
              {item.category === 'weak-skill' && <details className="competency-recommendation-evidence">
                <summary>Vì sao nhận gợi ý này?</summary>
                <ul>
                  {evidenceRows.length ? evidenceRows.map((row) => <li key={row}>{row}</li>) : <li>Hồ sơ chưa cung cấp đủ số liệu chi tiết cho đề xuất này.</li>}
                  <li>Bài luyện được giới hạn theo kiến thức này; kết quả mới sẽ được tính vào lần đánh giá tiếp theo.</li>
                </ul>
              </details>}
            </div><button type="button" onClick={() => navigate(destination)}>{item.actionLabel || 'Bắt đầu'}<ArrowRight size={15} /></button></li>;
          })}</ul>
        ) : <p className="competency-empty-copy">Chưa có đề xuất mới phù hợp với dữ liệu hiện tại.</p>}
      </section>
    </section>
  );
};
