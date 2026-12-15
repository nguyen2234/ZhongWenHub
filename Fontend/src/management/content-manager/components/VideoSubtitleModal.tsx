import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { LearningVideoItem } from '../types/video.types';
import { InteractiveSubtitleEditor } from './InteractiveSubtitleEditor';

export const VideoSubtitleModal: React.FC<{ video: LearningVideoItem; onClose: () => void }> = ({ video, onClose }) => {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { if (element?.open) element.close(); };
  }, []);

  return <dialog ref={dialog} aria-labelledby="video-subtitle-title" onCancel={(event) => { event.preventDefault(); onClose(); }}
    style={{ width: 'min(720px, calc(100% - 32px))', maxHeight: '90vh', overflowY: 'auto', padding: 0, border: '1px solid #e8e2e4', borderRadius: 16, color: '#251d20', background: '#fff', boxShadow: '0 20px 55px #251d2033' }}>
    <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 16, padding: 20 }}>
      <div><p style={{ margin: '0 0 5px', color: '#641c2b', fontSize: 11, fontWeight: 700 }}>THƯ VIỆN VIDEO</p>
        <h2 id="video-subtitle-title" style={{ margin: 0, fontSize: 20 }}>Quản lý phụ đề</h2>
        <p style={{ margin: '5px 0 0', color: '#71666a', fontSize: 13 }}>{video.title}</p></div>
      <button type="button" aria-label="Đóng quản lý phụ đề" onClick={onClose} style={{ border: '1px solid #e8e2e4', borderRadius: 8, background: '#fff', padding: 6, cursor: 'pointer' }}><X size={19} /></button>
    </header>
    <InteractiveSubtitleEditor key={video.id} videoId={video.id} sourceType={video.sourceType} durationSeconds={video.durationSeconds} />
    <footer style={{ padding: '12px 20px', textAlign: 'right' }}><button type="button" onClick={onClose} style={{ border: '1px solid #e8e2e4', borderRadius: 8, background: '#fff', padding: '8px 14px', cursor: 'pointer' }}>Đóng</button></footer>
  </dialog>;
};
