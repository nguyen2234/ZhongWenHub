import { httpClient } from '../../../core/api/client/http-client';
import type { StudentLearningState } from '../../learning/types/learning-state.types';

export interface StudentLearningPreferences {
  selectedHskLevel: number;
  targetDailyMinutes: number;
}

export const studentLearningPreferencesService = {
  get(): Promise<StudentLearningState> {
    return httpClient.get<StudentLearningState>('/learning/me');
  },

  update(preferences: StudentLearningPreferences): Promise<StudentLearningState> {
    return httpClient.put<StudentLearningState>('/learning/me/preferences', preferences);
  },
};
