import React from 'react';
import type { SkillCompetency } from '../services/ai-learning-engine.service';

export type CompetencyRadarMode = 'compact' | 'full';

const SKILL_AXES = [
  { id: 'vocabulary', label: 'Từ vựng', compactLabel: 'Từ vựng' },
  { id: 'grammar', label: 'Ngữ pháp', compactLabel: 'Ngữ pháp' },
  { id: 'reading', label: 'Đọc hiểu', compactLabel: 'Đọc' },
  { id: 'listening', label: 'Nghe hiểu', compactLabel: 'Nghe' },
  { id: 'hanzi', label: 'Chữ Hán', compactLabel: 'Hán tự' },
  { id: 'pinyin', label: 'Pinyin', compactLabel: 'Pinyin' },
  { id: 'speaking', label: 'Nói', compactLabel: 'Nói' },
] as const;

export function isCompetencyAssessed(skill: SkillCompetency): boolean {
  return skill.isMeasuredRealData && skill.masteryTier !== 'NOT_ASSESSED' && skill.totalAttempts > 0;
}

export function getCompetencyAxes(skills: SkillCompetency[]) {
  const byId = new Map(skills.map((skill) => [skill.skillCategory.trim().toLowerCase(), skill]));
  return SKILL_AXES.map((axis) => {
    const skill = byId.get(axis.id);
    const assessed = skill ? isCompetencyAssessed(skill) : false;
    const raw = skill?.masteryPercent;
    const value = assessed && Number.isFinite(raw) ? Math.min(100, Math.max(0, raw as number)) : null;
    return { ...axis, skill, assessed, value };
  });
}

interface CompetencyRadarChartProps {
  skills: SkillCompetency[];
  mode?: CompetencyRadarMode;
}

export const CompetencyRadarChart: React.FC<CompetencyRadarChartProps> = ({ skills, mode = 'full' }) => {
  const axes = getCompetencyAxes(skills);
  const compact = mode === 'compact';
  const width = compact ? 280 : 360;
  const height = compact ? 250 : 300;
  const centerX = width / 2;
  const centerY = compact ? 119 : 145;
  const radius = compact ? 76 : 98;
  const labelRadius = radius + (compact ? 18 : 22);
  const point = (index: number, value: number) => {
    const angle = (Math.PI * 2 * index) / axes.length - Math.PI / 2;
    const distance = (radius * value) / 100;
    return { x: centerX + Math.cos(angle) * distance, y: centerY + Math.sin(angle) * distance };
  };
  const outline = (scale: number) => axes.map((_, index) => {
    const position = point(index, scale);
    return `${position.x},${position.y}`;
  }).join(' ');
  const measuredPoints = axes.map((axis, index) => axis.value === null ? null : point(index, axis.value));
  const complete = measuredPoints.every(Boolean);
  const points = measuredPoints.filter((value): value is { x: number; y: number } => value !== null);

  return (
    <figure className={`competency-radar competency-radar-${mode}`}>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Biểu đồ radar độ thành thạo theo bảy kỹ năng tiếng Trung">
        {[20, 40, 60, 80, 100].map((level) => (
          <polygon key={level} points={outline(level)} className="competency-radar-grid" />
        ))}
        {axes.map((axis, index) => {
          const outer = point(index, 100);
          const angle = (Math.PI * 2 * index) / axes.length - Math.PI / 2;
          const tx = centerX + Math.cos(angle) * labelRadius;
          const ty = centerY + Math.sin(angle) * labelRadius;
          const anchor = Math.cos(angle) > 0.34 ? 'start' : Math.cos(angle) < -0.34 ? 'end' : 'middle';
          return (
            <g key={axis.id}>
              <line x1={centerX} y1={centerY} x2={outer.x} y2={outer.y} className="competency-radar-axis" />
              <text x={tx} y={ty} textAnchor={anchor} dominantBaseline="middle" className="competency-radar-label">
                {compact ? axis.compactLabel : axis.label}
              </text>
            </g>
          );
        })}
        {complete && <polygon points={points.map((p) => `${p.x},${p.y}`).join(' ')} className="competency-radar-area" />}
        {measuredPoints.map((position, index) => {
          const nextIndex = (index + 1) % measuredPoints.length;
          const next = measuredPoints[nextIndex];
          return position && next ? <line key={`segment-${axes[index].id}`} x1={position.x} y1={position.y} x2={next.x} y2={next.y} className="competency-radar-series" /> : null;
        })}
        {measuredPoints.map((position, index) => position && (
          <circle key={axes[index].id} cx={position.x} cy={position.y} r={compact ? 3.3 : 4} className="competency-radar-point">
            <title>{axes[index].label}: {axes[index].value}%</title>
          </circle>
        ))}
      </svg>
      <figcaption>{points.length ? 'Điểm chỉ xuất hiện khi kỹ năng đã có đánh giá.' : 'Chưa có kỹ năng được đánh giá để vẽ điểm.'}</figcaption>
    </figure>
  );
};
