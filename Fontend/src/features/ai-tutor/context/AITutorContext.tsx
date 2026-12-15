import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import type { AITutorContext } from '../types';
import { AITutorDrawer } from '../components/AITutorDrawer';
import { AITutorFloatingButton } from '../components/AITutorFloatingButton';
import { isStudentChatbotVisible } from '../services/student-chatbot-policy';
import { useAuthContext } from '../../auth/context/AuthContext';

interface AITutorContextValue {
  isDrawerOpen: boolean;
  activeContext: AITutorContext | null;
  openAITutor: (context?: AITutorContext, initialPrompt?: string) => void;
  closeAITutor: () => void;
  setContext: (context: AITutorContext | null) => void;
  clearContext: () => void;
}

const AITutorContextState = createContext<AITutorContextValue | null>(null);

export const AITutorProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeContext, setActiveContext] = useState<AITutorContext | null>(null);
  const [initialPrompt, setInitialPrompt] = useState<string | undefined>(undefined);
  const location = useLocation();
  const { user, isAuthenticated } = useAuthContext();
  const chatbotVisible = isStudentChatbotVisible(location.pathname, isAuthenticated, user?.role, user?.roles);

  // Route transitions close the overlay and discard stale page context, while
  // the mounted drawer retains its conversation history. Its request is aborted
  // by the drawer's own location listener.
  useEffect(() => {
    setIsOpen(false);
    setActiveContext(null);
    setInitialPrompt(undefined);
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }, [location.pathname]);

  const openAITutor = (context?: AITutorContext, prompt?: string) => {
    if (context) {
      setActiveContext(context);
    }
    setInitialPrompt(prompt);
    setIsOpen(true);
  };

  const closeAITutor = () => {
    setIsOpen(false);
  };

  const clearContext = useCallback(() => {
    setActiveContext(null);
  }, []);

  const consumeInitialPrompt = () => {
    setInitialPrompt(undefined);
  };

  return (
    <AITutorContextState.Provider
      value={{
        isDrawerOpen: isOpen,
        activeContext,
        openAITutor,
        closeAITutor,
        setContext: setActiveContext,
        clearContext,
      }}
    >
      {children}

      {/* Floating Action Button - Chỉ hiển thị trên cổng học viên, ẩn hoàn toàn trên /management/* */}
      {chatbotVisible && <AITutorFloatingButton
        onClick={() => openAITutor()}
        hasContext={Boolean(activeContext && activeContext.source !== 'general')}
      />}

      {/* Slide-out Drawer */}
      <AITutorDrawer
        key={user?.id || 'anonymous'}
        isOpen={isOpen && chatbotVisible}
        context={activeContext}
        onClose={closeAITutor}
        onClearContext={clearContext}
        initialQuestion={initialPrompt}
        onConsumeInitialQuestion={consumeInitialPrompt}
      />
    </AITutorContextState.Provider>
  );
};

export const useAITutor = () => {
  const ctx = useContext(AITutorContextState);
  if (!ctx) {
    throw new Error('useAITutor must be used within an AITutorProvider');
  }
  return ctx;
};
