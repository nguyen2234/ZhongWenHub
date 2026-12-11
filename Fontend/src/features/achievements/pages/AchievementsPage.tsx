import React, { useEffect, useMemo, useState } from 'react';
import { Award, CheckCircle2 } from 'lucide-react';
import { useLearningState } from '../../learning/context/LearningStateContext';
import { mockExamReadService } from '../../mock-exams/services/mock-exam.service';
import '../../results/student-results-page.css';

interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  rarity: 'Đồng' | 'Bạc' | 'Vàng' | 'Kim cương';
  isUnlocked: boolean;
  progressText: string;
  progressPercent: number;
  xpReward: number;
}

export const AchievementsPage: React.FC = () => {
  const { completedLessonIds, xpTotal, streakDays, learnedVocabCount, syncWithServer } = useLearningState();
  const [examAttemptsCount, setExamAttemptsCount] = useState(0);

  useEffect(() => {
    let active = true;
    void syncWithServer?.();
    void mockExamReadService.getMyAttempts(1, 50).then((res) => {
      if (!active) return;
      const submitted = (res.items || []).filter((item) => item.status === 'SUBMITTED' || item.status === 'GRADED' || item.submittedAt);
      setExamAttemptsCount(submitted.length);
    }).catch(() => {
      if (active) setExamAttemptsCount(0);
    });
    return () => { active = false; };
  }, [syncWithServer]);

  const achievements = useMemo<Achievement[]>(() => {
    const completedLessons = completedLessonIds.length;
    return [
      {
        id: 'ach-01',
        title: 'Khởi đầu Vững chắc',
        description: 'Hoàn thành bài học tiếng Trung đầu tiên trên hệ thống.',
        icon: '🌱',
        rarity: 'Đồng',
        isUnlocked: completedLessons >= 1,
        progressText: `${Math.min(completedLessons, 1)} / 1 bài học`,
        progressPercent: Math.min(100, completedLessons >= 1 ? 100 : 0),
        xpReward: 50,
      },
      {
        id: 'ach-02',
        title: 'Chiến Thần Chuỗi Ngày',
        description: 'Duy trì chuỗi học tập liên tục trong 7 ngày.',
        icon: '🔥',
        rarity: 'Bạc',
        isUnlocked: streakDays >= 7,
        progressText: `${Math.min(streakDays, 7)} / 7 ngày`,
        progressPercent: Math.min(100, Math.round((streakDays / 7) * 100)),
        xpReward: 100,
      },
      {
        id: 'ach-03',
        title: 'Chinh Phục Từ Vựng',
        description: 'Học và ôn tập 20 từ vựng với hệ thống lặp lại ngắt quãng SRS.',
        icon: '🧠',
        rarity: 'Bạc',
        isUnlocked: learnedVocabCount >= 20,
        progressText: `${Math.min(learnedVocabCount, 20)} / 20 từ`,
        progressPercent: Math.min(100, Math.round((learnedVocabCount / 20) * 100)),
        xpReward: 150,
      },
      {
        id: 'ach-04',
        title: 'Thực Chiến Đề Thi',
        description: 'Hoàn thành và nộp tối thiểu 1 bài thi thử HSK.',
        icon: '🎯',
        rarity: 'Vàng',
        isUnlocked: examAttemptsCount >= 1,
        progressText: `${Math.min(examAttemptsCount, 1)} / 1 bài thi`,
        progressPercent: Math.min(100, examAttemptsCount >= 1 ? 100 : 0),
        xpReward: 250,
      },
      {
        id: 'ach-05',
        title: 'Tích Lũy 500 XP',
        description: 'Đạt tổng cộng 500 điểm kinh nghiệm XP qua các hoạt động học tập.',
        icon: '⚡',
        rarity: 'Vàng',
        isUnlocked: xpTotal >= 500,
        progressText: `${Math.min(xpTotal, 500)} / 500 XP`,
        progressPercent: Math.min(100, Math.round((xpTotal / 500) * 100)),
        xpReward: 300,
      },
      {
        id: 'ach-06',
        title: 'Học Giả Bất Bại',
        description: 'Đạt chuỗi 30 ngày học liên tiếp không bỏ lỡ một buổi nào.',
        icon: '👑',
        rarity: 'Kim cương',
        isUnlocked: streakDays >= 30,
        progressText: `${Math.min(streakDays, 30)} / 30 ngày`,
        progressPercent: Math.min(100, Math.round((streakDays / 30) * 100)),
        xpReward: 1000,
      },
    ];
  }, [completedLessonIds.length, examAttemptsCount, learnedVocabCount, streakDays, xpTotal]);

  const unlockedCount = achievements.filter((a) => a.isUnlocked).length;

  return (
    <div style={{ maxWidth: '1280px', margin: '0 auto', padding: '24px 24px 48px 24px' }}>
      <div
        className="student-results-page"
        style={{
          background: 'linear-gradient(135deg, #641C2B 0%, #48121E 100%)',
          borderRadius: '20px',
          padding: '28px 32px',
          color: '#ffffff',
          marginBottom: '28px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '20px',
        }}
      >
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', backgroundColor: 'rgba(255,255,255,0.15)', padding: '4px 12px', borderRadius: '9999px', fontSize: '11px', fontWeight: 700, marginBottom: '8px' }}>
            <Award size={14} />
            <span>KHO HUY HIỆU & DANH HIỆU THÀNH TÍCH</span>
          </div>
          <h1 style={{ margin: '0 0 8px 0', fontSize: '26px', fontWeight: 800 }}>
            Thành Tựu & Bộ Sưu Tập Huy Hiệu
          </h1>
          <p style={{ margin: 0, fontSize: '13px', opacity: 0.9, maxWidth: '640px', lineHeight: 1.5 }}>
            Đồng bộ trực tiếp từ tiến độ học tập thực tế: {xpTotal} XP · {completedLessonIds.length} bài học · {streakDays} ngày liên tiếp.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '12px' }}>
          <div style={{ backgroundColor: 'rgba(255,255,255,0.12)', backdropFilter: 'blur(8px)', padding: '12px 20px', borderRadius: '14px', textAlign: 'center' }}>
            <div style={{ fontSize: '22px', fontWeight: 800 }}>{unlockedCount} / {achievements.length}</div>
            <div style={{ fontSize: '11px', opacity: 0.8 }}>Đã mở khóa</div>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
        {achievements.map((ach) => (
          <div
            key={ach.id}
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '20px',
              border: ach.isUnlocked ? '1.5px solid #e2e8f0' : '1.5px dashed #cbd5e1',
              padding: '24px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '16px',
              opacity: ach.isUnlocked ? 1 : 0.8,
              boxShadow: ach.isUnlocked ? '0 4px 6px -1px rgba(0,0,0,0.02)' : 'none',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                <span
                  style={{
                    fontSize: '32px',
                    width: '52px',
                    height: '52px',
                    borderRadius: '14px',
                    backgroundColor: ach.isUnlocked ? '#F7EDF0' : '#f1f5f9',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {ach.icon}
                </span>

                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    padding: '3px 8px',
                    borderRadius: '6px',
                    backgroundColor:
                      ach.rarity === 'Kim cương'
                        ? '#e0e7ff'
                        : ach.rarity === 'Vàng'
                        ? '#fef3c7'
                        : ach.rarity === 'Bạc'
                        ? '#f1f5f9'
                        : '#ffedd5',
                    color:
                      ach.rarity === 'Kim cương'
                        ? '#4338ca'
                        : ach.rarity === 'Vàng'
                        ? '#b45309'
                        : ach.rarity === 'Bạc'
                        ? '#475569'
                        : '#c2410c',
                  }}
                >
                  {ach.rarity} • +{ach.xpReward} XP
                </span>
              </div>

              <h3 style={{ margin: '0 0 6px 0', fontSize: '16px', fontWeight: 800, color: '#0f172a' }}>
                {ach.title}
              </h3>
              <p style={{ margin: 0, fontSize: '13px', color: '#64748b', lineHeight: 1.45 }}>
                {ach.description}
              </p>
            </div>

            <div>
              {ach.isUnlocked ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#16a34a' }}>
                  <CheckCircle2 size={15} />
                  <span>Đã đạt mốc ({ach.progressText})</span>
                </div>
              ) : (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 700, color: '#64748b', marginBottom: '4px' }}>
                    <span>Tiến độ thực tế: {ach.progressText}</span>
                    <span>{ach.progressPercent}%</span>
                  </div>
                  <div style={{ height: '6px', borderRadius: '9999px', backgroundColor: '#e2e8f0', overflow: 'hidden' }}>
                    <div style={{ width: `${ach.progressPercent}%`, height: '100%', borderRadius: '9999px', backgroundColor: '#641C2B' }} />
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default AchievementsPage;
