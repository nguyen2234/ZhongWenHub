import React, { useState, useEffect, useCallback } from 'react';
import { AlertCircle, CalendarDays, Compass, LoaderCircle, RefreshCw, Settings2 } from 'lucide-react';
import { learningPathService } from '../services/learning-path.service';
import type { LearningGoal, PersonalizedLearningPath, DailyPlan, PersonalizedLearningProgress, UpdateLearningGoalRequest } from '../services/learning-path.service';
import { TodayPlanSection } from './TodayPlanSection';
import { MyPathSection } from './MyPathSection';
import { GoalSetupCard } from './GoalSetupCard';
import { CompetencyOverviewCard } from '../../ai/components/CompetencyOverviewCard';
import './learning-path-studio.css';

export const PersonalizedLearningDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'today' | 'path' | 'goal'>('today');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [goal, setGoal] = useState<LearningGoal | null>(null);
  const [path, setPath] = useState<PersonalizedLearningPath | null>(null);
  const [plan, setPlan] = useState<DailyPlan | null>(null);
  const [progress, setProgress] = useState<PersonalizedLearningProgress | null>(null);
  const [completingTaskId, setCompletingTaskId] = useState<string | null>(null);
  const [isReplanning, setIsReplanning] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSavingGoal, setIsSavingGoal] = useState(false);
  const [loadCount, setLoadCount] = useState(0);

  const loadData = useCallback(() => Promise.all([
    learningPathService.getGoals(),
    learningPathService.getCurrentPath(),
    learningPathService.getTodayPlan(),
    learningPathService.getProgress(),
  ]), []);

  useEffect(() => {
    let active = true;
    void loadData()
      .then(([goalResult, pathResult, planResult, progressResult]) => {
        if (!active) return;
        setGoal(goalResult);
        setPath(pathResult);
        setPlan(planResult);
        setProgress(progressResult);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Không tải được dữ liệu lộ trình.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [loadData, loadCount]);

  const retryLoad = () => {
    setLoading(true);
    setError(null);
    setLoadCount((count) => count + 1);
  };

  const handleCompleteTask = async (taskId: string) => {
    setActionError(null);
    setCompletingTaskId(taskId);
    try {
      const result = await learningPathService.completeTask(taskId);
      if (!result) throw new Error('Không thể cập nhật nhiệm vụ. Vui lòng thử lại.');
      setPlan((previous) => previous ? {
        ...previous,
        tasks: previous.tasks.map((task) => task.taskId === taskId ? { ...task, completionStatus: 'COMPLETED' } : task),
        completedTasks: previous.tasks.filter((task) => task.completionStatus === 'COMPLETED' || task.taskId === taskId).length,
        dayCompletionPercent: result.dayCompletionPercent,
        suggestedNextTask: result.suggestedNextTask,
      } : previous);
      setPath((previous) => previous ? { ...previous, overallProgressPercent: result.updatedOverallProgressPercent } : previous);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Không thể hoàn thành nhiệm vụ.');
    } finally {
      setCompletingTaskId(null);
    }
  };

  const handleReplanToday = async () => {
    setActionError(null);
    setIsReplanning(true);
    try {
      setPlan(await learningPathService.replanToday({ reason: 'Manual rebalance' }));
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Không thể điều chỉnh kế hoạch hôm nay.');
    } finally {
      setIsReplanning(false);
    }
  };

  const handleGeneratePath = async () => {
    setActionError(null);
    setIsGenerating(true);
    try {
      const result = await learningPathService.generatePath({ includeAiExplanation: true });
      setPath(result);
      const refreshedPlan = await learningPathService.getTodayPlan();
      setPlan(refreshedPlan);
      setActiveTab('today');
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Không thể tạo lộ trình.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveGoal = async (request: UpdateLearningGoalRequest) => {
    setIsSavingGoal(true);
    setActionError(null);
    try {
      setGoal(await learningPathService.updateGoals(request));
      const generatedPath = await learningPathService.generatePath({ targetHskLevel: request.targetHskLevel, includeAiExplanation: true });
      setPath(generatedPath);
      setPlan(await learningPathService.getTodayPlan());
      setActiveTab('today');
    } finally {
      setIsSavingGoal(false);
    }
  };

  if (loading) {
    return <div className="path-loading" role="status"><LoaderCircle size={19} className="path-spinner" /> Đang tải lộ trình và kế hoạch học…</div>;
  }

  if (error) {
    return <section className="path-state path-state-error" role="alert"><AlertCircle size={22} /><div><strong>Không thể tải lộ trình học</strong><p>{error}</p></div><button type="button" onClick={retryLoad}><RefreshCw size={15} /> Thử tải lại</button></section>;
  }

  return (
    <section className="personalized-path" aria-label="Lộ trình học cá nhân">
      <nav className="path-tabs" role="tablist" aria-label="Nội dung lộ trình">
        <button type="button" role="tab" aria-selected={activeTab === 'today'} onClick={() => setActiveTab('today')}><CalendarDays size={16} />Hôm nay{plan && <span>{plan.completedTasks}/{plan.totalTasks}</span>}</button>
        <button type="button" role="tab" aria-selected={activeTab === 'path'} onClick={() => setActiveTab('path')}><Compass size={16} />Các chặng{path && <span>{Math.round(path.overallProgressPercent)}%</span>}</button>
        <button type="button" role="tab" aria-selected={activeTab === 'goal'} onClick={() => setActiveTab('goal')}><Settings2 size={16} />Mục tiêu</button>
      </nav>
      {actionError && <div className="path-action-error" role="alert"><AlertCircle size={16} /><span>{actionError}</span><button type="button" onClick={() => setActionError(null)} aria-label="Đóng thông báo">Đóng</button></div>}
      <div role="tabpanel" className="path-tab-panel">
        {activeTab === 'today' && <TodayPlanSection plan={plan} onCompleteTask={handleCompleteTask} onReplanToday={handleReplanToday} isCompletingTaskId={completingTaskId} isReplanning={isReplanning} onOpenGoals={() => setActiveTab('goal')} />}
        {activeTab === 'path' && <MyPathSection path={path} selectedHskLevel={progress?.selectedHskLevel || goal?.targetHskLevel || 1} onGeneratePath={handleGeneratePath} isGenerating={isGenerating} />}
        {activeTab === 'goal' && <GoalSetupCard initialGoal={goal} selectedHskLevel={progress?.selectedHskLevel || 1} onSaveGoal={handleSaveGoal} isLoading={isSavingGoal} />}
      </div>
      <CompetencyOverviewCard variant="path" targetHskLevel={goal?.targetHskLevel ?? path?.targetHskLevel} />
    </section>
  );
};
