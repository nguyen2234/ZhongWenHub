import React from 'react';
import { ArrowRight, Check, Circle, Clock3, RotateCcw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { DailyPlan, DailyLearningTask } from '../services/learning-path.service';

interface TodayPlanSectionProps {
  plan: DailyPlan | null;
  onCompleteTask: (taskId: string) => Promise<void>;
  onReplanToday: () => Promise<void>;
  isCompletingTaskId?: string | null;
  isReplanning?: boolean;
  onOpenGoals?: () => void;
}

const taskTypeLabel = (type: string) => ({ vocab: 'Từ vựng', srs: 'Ôn tập', grammar: 'Ngữ pháp', reading: 'Đọc hiểu', 'ai-exercise': 'Bài tập', weakness: 'Củng cố' }[type] || 'Bài học');

export const TodayPlanSection: React.FC<TodayPlanSectionProps> = ({
  plan,
  onCompleteTask,
  onReplanToday,
  isCompletingTaskId = null,
  isReplanning = false,
  onOpenGoals,
}) => {
  const navigate = useNavigate();

  if (!plan || plan.tasks.length === 0) {
    return <section className="path-empty" aria-labelledby="today-empty-title"><div className="path-empty-icon"><Clock3 size={21} /></div><div><p className="path-eyebrow">KẾ HOẠCH HÔM NAY</p><h2 id="today-empty-title">Chưa có nhiệm vụ học tập</h2><p>Kế hoạch trong ngày sẽ xuất hiện tại đây khi hệ thống có nhiệm vụ phù hợp với mục tiêu của bạn.</p></div>{onOpenGoals && <button type="button" onClick={onOpenGoals}>Xem mục tiêu <ArrowRight size={15} /></button>}</section>;
  }

  const percent = Math.max(0, Math.min(100, Math.round(plan.dayCompletionPercent)));
  return (
    <div className="today-plan">
      <header className="today-plan-summary">
        <div className="today-plan-summary-top"><div><p className="path-eyebrow">{new Date(plan.planDate).toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'long' })}</p><h2>{plan.completedTasks >= plan.totalTasks && plan.totalTasks > 0 ? 'Kế hoạch trong ngày hoàn tất' : `Còn ${Math.max(0, plan.totalTasks - plan.completedTasks)} nhiệm vụ`}</h2></div><button type="button" disabled={isReplanning} onClick={() => void onReplanToday()}><RotateCcw size={15} />{isReplanning ? 'Đang điều chỉnh…' : 'Điều chỉnh kế hoạch'}</button></div>
        <div className="today-plan-progress-label"><span>{plan.completedTasks} / {plan.totalTasks} nhiệm vụ</span><span>{plan.totalEstimatedMinutes} phút dự kiến</span></div>
        <div className="today-plan-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Tiến độ kế hoạch hôm nay"><span style={{ width: `${percent}%` }} /></div>
      </header>

      {plan.suggestedNextTask && <button type="button" className="today-suggestion" onClick={() => navigate(plan.suggestedNextTask!.destinationRoute)}><span><small>GỢI Ý TIẾP THEO</small><strong>{plan.suggestedNextTask.title}</strong>{plan.suggestedNextTask.description && <span>{plan.suggestedNextTask.description}</span>}</span><span className="today-suggestion-action">Bắt đầu <ArrowRight size={15} /></span></button>}

      <div className="today-task-list" aria-label="Nhiệm vụ học tập">
        {plan.tasks.map((task: DailyLearningTask) => {
          const completed = task.completionStatus === 'COMPLETED';
          const busy = isCompletingTaskId === task.taskId;
          return <article className={`today-task ${completed ? 'is-complete' : ''}`} key={task.taskId}>
            <button type="button" className="today-task-check" aria-label={completed ? `Đã hoàn thành: ${task.title}` : `Đánh dấu hoàn thành: ${task.title}`} aria-pressed={completed} disabled={completed || busy} onClick={() => void onCompleteTask(task.taskId)}>{completed ? <Check size={15} /> : <Circle size={16} />}</button>
            <div className="today-task-copy"><div className="today-task-meta"><span>{taskTypeLabel(task.taskType)}</span><span>HSK {task.targetHskLevel}</span></div><h3>{task.title}</h3>{task.description && <p>{task.description}</p>}<small><Clock3 size={13} />{task.estimatedMinutes} phút · {task.targetSkill}</small></div>
            {task.destinationRoute && !completed && <button type="button" className="today-task-open" onClick={() => navigate(task.destinationRoute)} aria-label={`Mở nhiệm vụ: ${task.title}`}><ArrowRight size={17} /></button>}
          </article>;
        })}
      </div>
    </div>
  );
};
