import React from 'react';
import { ArrowRight, BrainCircuit, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStudentCompetency } from '../context/StudentCompetencyContext';
import { CompetencyRadarChart } from './CompetencyRadarChart';
import { safeRecommendationDestination, weakestAssessedSkill } from './competency-utils';
import './competency-views.css';

interface CompetencyOverviewCardProps {
  variant: 'dashboard' | 'path';
  targetHskLevel?: number;
}

export const CompetencyOverviewCard: React.FC<CompetencyOverviewCardProps> = ({ variant, targetHskLevel }) => {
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
  } = useStudentCompetency(variant === 'path');

  if (profileLoading && !profile) {
    return <section className={`competency-overview-card is-${variant}`} aria-labelledby={`competency-${variant}-title`} aria-busy="true">
      <div className="competency-overview-heading"><span className="competency-overview-icon"><BrainCircuit size={18} /></span><div><p>NĂNG LỰC TIẾNG TRUNG</p><h2 id={`competency-${variant}-title`}>Đang tải hồ sơ năng lực…</h2></div></div>
      <div className="competency-overview-loading" role="status"><span className="competency-spinner" />Đang đồng bộ kết quả BKT</div>
    </section>;
  }

  if (profileError && !profile) {
    return <section className={`competency-overview-card is-${variant}`} aria-labelledby={`competency-${variant}-title`}>
      <div className="competency-overview-heading"><span className="competency-overview-icon"><BrainCircuit size={18} /></span><div><p>NĂNG LỰC TIẾNG TRUNG</p><h2 id={`competency-${variant}-title`}>Chưa tải được hồ sơ</h2></div></div>
      <div className="competency-inline-error" role="alert"><span>{profileError}</span><button type="button" onClick={() => void loadProfile(true)}><RefreshCw size={14} />Thử lại</button></div>
    </section>;
  }

  if (!profile) return null;

  const weakest = weakestAssessedSkill(profile);
  const assessed = weakest !== null;
  const average = assessed && Number.isFinite(profile.overallMasteryPercent)
    ? `${Math.round(profile.overallMasteryPercent)}%`
    : '—';
  const hskTarget = targetHskLevel ?? profile.selectedHskLevel;
  const profileHasNoAssessment = profile.assessmentStatus === 'NOT_ASSESSED' && !assessed;
  const nextRecommendation = recommendations?.recommendations.find((item) => safeRecommendationDestination(item.destinationRoute));
  const recommendationPath = nextRecommendation ? safeRecommendationDestination(nextRecommendation.destinationRoute) : null;

  return (
    <section className={`competency-overview-card is-${variant}`} aria-labelledby={`competency-${variant}-title`}>
      <div className="competency-overview-heading">
        <span className="competency-overview-icon"><BrainCircuit size={18} /></span>
        <div><p>NĂNG LỰC TIẾNG TRUNG</p><h2 id={`competency-${variant}-title`}>Hồ sơ theo kỹ năng</h2></div>
        <span className="competency-data-badge">{profileHasNoAssessment ? 'Đang tích lũy dữ liệu' : `${profile.totalEvaluations} lượt đánh giá`}</span>
      </div>

      {profileError && <div className="competency-inline-error" role="alert"><span>Hồ sơ chưa được cập nhật: {profileError}</span><button type="button" onClick={() => void loadProfile(true)}><RefreshCw size={14} />Thử lại</button></div>}
      <div className="competency-overview-content">
        <div className="competency-overview-chart"><CompetencyRadarChart skills={profile.macroSkills} mode="compact" /></div>
        <div className="competency-overview-details">
          <dl className="competency-summary-metrics">
            <div><dt>Mục tiêu HSK</dt><dd>{hskTarget >= 1 && hskTarget <= 6 ? `HSK ${hskTarget}` : 'Chưa thiết lập'}</dd></div>
            <div><dt>Thành thạo trung bình</dt><dd>{average}</dd></div>
            <div><dt>Cần cải thiện</dt><dd>{weakest?.labelVi ?? 'Chưa đủ dữ liệu'}</dd></div>
          </dl>

          {variant === 'path' && (
            <div className="competency-next-step">
              <p className="competency-next-step-label">ĐỀ XUẤT TIẾP THEO</p>
              {recommendationsLoading ? <span role="status">Đang tải đề xuất…</span> : recommendationsError ? (
                <div className="competency-recommendation-error" role="alert"><span>{recommendationsError}</span><button type="button" onClick={() => void loadRecommendations(true)}>Thử lại</button></div>
              ) : nextRecommendation && recommendationPath ? (
                <button type="button" className="competency-recommendation-link" onClick={() => navigate(recommendationPath)}>
                  <span><strong>{nextRecommendation.title}</strong><small>{nextRecommendation.reason}</small></span><ArrowRight size={15} />
                </button>
              ) : <span>Chưa có đề xuất mới từ dữ liệu học tập hiện tại.</span>}
            </div>
          )}

          <button type="button" className="competency-view-details" onClick={() => navigate('/learning-results?tab=competency')}>
            Xem chi tiết đánh giá <ArrowRight size={15} />
          </button>
        </div>
      </div>
    </section>
  );
};
