import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import {
  aiLearningEngineService,
  type CompetencyProfile,
  type PersonalizedLearningPlanV2,
} from '../services/ai-learning-engine.service';

interface StudentCompetencyContextValue {
  profile: CompetencyProfile | null;
  profileLoading: boolean;
  profileError: string | null;
  recommendations: PersonalizedLearningPlanV2 | null;
  recommendationsLoading: boolean;
  recommendationsError: string | null;
  loadProfile: (force?: boolean) => Promise<void>;
  loadRecommendations: (force?: boolean) => Promise<void>;
}

const StudentCompetencyContext = createContext<StudentCompetencyContextValue | null>(null);

export const StudentCompetencyProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [profile, setProfile] = useState<CompetencyProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [recommendations, setRecommendations] = useState<PersonalizedLearningPlanV2 | null>(null);
  const [recommendationsLoading, setRecommendationsLoading] = useState(false);
  const [recommendationsError, setRecommendationsError] = useState<string | null>(null);
  const profileRequest = useRef<Promise<void> | null>(null);
  const recommendationRequest = useRef<Promise<void> | null>(null);

  const loadProfile = useCallback((force = false) => {
    if (!force && profile) return Promise.resolve();
    if (profileRequest.current) return profileRequest.current;

    setProfileLoading(true);
    setProfileError(null);
    const request = aiLearningEngineService.getCompetencyProfile()
      .then(setProfile)
      .catch((error: unknown) => {
        setProfileError(error instanceof Error ? error.message : 'Không tải được hồ sơ năng lực.');
      })
      .finally(() => {
        setProfileLoading(false);
        profileRequest.current = null;
      });
    profileRequest.current = request;
    return request;
  }, [profile]);

  const loadRecommendations = useCallback((force = false) => {
    if (!force && recommendations) return Promise.resolve();
    if (recommendationRequest.current) return recommendationRequest.current;

    setRecommendationsLoading(true);
    setRecommendationsError(null);
    const request = aiLearningEngineService.getRecommendationsV2(25, false)
      .then(setRecommendations)
      .catch((error: unknown) => {
        setRecommendationsError(error instanceof Error ? error.message : 'Không tải được đề xuất học tập.');
      })
      .finally(() => {
        setRecommendationsLoading(false);
        recommendationRequest.current = null;
      });
    recommendationRequest.current = request;
    return request;
  }, [recommendations]);

  const value = useMemo<StudentCompetencyContextValue>(() => ({
    profile,
    profileLoading,
    profileError,
    recommendations,
    recommendationsLoading,
    recommendationsError,
    loadProfile,
    loadRecommendations,
  }), [profile, profileLoading, profileError, recommendations, recommendationsLoading, recommendationsError, loadProfile, loadRecommendations]);

  return <StudentCompetencyContext.Provider value={value}>{children}</StudentCompetencyContext.Provider>;
};

export function useStudentCompetency(includeRecommendations = false): StudentCompetencyContextValue {
  const context = useContext(StudentCompetencyContext);
  if (!context) throw new Error('useStudentCompetency must be used within StudentCompetencyProvider.');

  const { loadProfile, loadRecommendations } = context;
  const refreshedOnMount = React.useRef(false);
  React.useEffect(() => {
    // A previously visited page may have cached its profile before new practice
    // was saved. Refresh once when a profile consumer mounts again.
    const refresh = !refreshedOnMount.current;
    refreshedOnMount.current = true;
    void loadProfile(refresh);
    if (includeRecommendations) void loadRecommendations();
  }, [loadProfile, loadRecommendations, includeRecommendations]);

  return context;
}
