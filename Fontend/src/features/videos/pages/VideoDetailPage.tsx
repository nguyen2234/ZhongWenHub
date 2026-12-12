import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, BookOpen, Download, Film, RefreshCw } from 'lucide-react';
import { HSKLevel } from '../../../design-system';
import { videoLearningService } from '../services/video-learning.service';
import { releaseVideoElement, resolveSafeMediaUrl, resolveYouTubeEmbedUrl } from '../services/video-media';
import { isSubtitleActive, subtitleSeekSeconds } from '../services/subtitle-time';
import type { LearningVideo } from '../types/video-learning.types';
import '../student-videos-page.css';

const UploadedVideoPlayer: React.FC<{ src: string; poster?: string; title: string; onError: () => void; onReady: (element: HTMLVideoElement | null) => void }> = ({ src, poster, title, onError, onReady }) => {
  const playerRef = useRef<HTMLVideoElement>(null);
  const [playbackRate, setPlaybackRate] = useState(1);

  useEffect(() => {
    const player = playerRef.current;
    // Strict Mode replays effects in development. Cleanup releases the media
    // source, so the replayed setup must restore it before playback can start.
    if (player && !player.hasAttribute('src')) player.src = src;
    return () => releaseVideoElement(player);
  }, [src]);

  return <>
    <div className="student-video-player" aria-label="Trình phát video">
      <video ref={(element) => { playerRef.current = element; onReady(element); }} src={src} controls playsInline preload="metadata" poster={poster} onError={onError} aria-label={title} />
    </div>
    <div className="student-video-player-tools"><label>Tốc độ phát <select aria-label="Tốc độ phát" value={playbackRate} onChange={(event) => { const rate = Number(event.target.value); setPlaybackRate(rate); if (playerRef.current) playerRef.current.playbackRate = rate; }}><option value={0.75}>0,75x</option><option value={1}>1x</option><option value={1.25}>1,25x</option><option value={1.5}>1,5x</option><option value={2}>2x</option></select></label></div>
  </>;
};

export const VideoDetailPage: React.FC = () => {
  const { videoId } = useParams<{ videoId: string }>();
  const [video, setVideo] = useState<LearningVideo | null>(null);
  const [related, setRelated] = useState<LearningVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState(false);
  const [frameError, setFrameError] = useState(false);
  const [subtitles, setSubtitles] = useState<Array<{ id: string; order: number; startMs: number; endMs: number; chineseText: string; pinyin: string | null; vietnameseText: string | null; vocabularyId: string | null; vocabularyHanzi: string | null; vocabularyPinyin: string | null; vocabularyMeaningVi: string | null }>>([]);
  const [resumePosition, setResumePosition] = useState(0);
  const [viewedSeconds, setViewedSeconds] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [currentSeconds, setCurrentSeconds] = useState(0);
  const [captionsVisible, setCaptionsVisible] = useState(true);
  const [pinyinVisible, setPinyinVisible] = useState(true);
  const [translationVisible, setTranslationVisible] = useState(true);
  const [playerElement, setPlayerElement] = useState<HTMLVideoElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const progressPositionRef = useRef(0);
  const lastSavedAtRef = useRef(0);
  const pendingViewedRef = useRef(0);
  const requestId = useRef(0);
  const youtubeResumedRef = useRef(false);

  const loadVideo = useCallback(async () => {
    if (!videoId) { setVideo(null); setError('Không tìm thấy video này.'); setLoading(false); return; }
    const currentRequest = ++requestId.current;
    setLoading(true); setError(null); setMediaError(false); setFrameError(false); setVideo(null); setRelated([]);
    youtubeResumedRef.current = false;
    try {
      const result = await videoLearningService.fetchVideoById(videoId);
      if (currentRequest !== requestId.current) return;
      setVideo(result);
      const learningData = await videoLearningService.fetchLearningData(videoId).catch(() => null);
      if (currentRequest !== requestId.current) return;
      setSubtitles(learningData?.subtitles ?? []);
      setResumePosition(learningData?.progress?.positionSeconds ?? 0);
      setViewedSeconds(learningData?.progress?.viewedSeconds ?? 0);
      setCompleted(learningData?.progress?.isCompleted ?? false);
      if (!result) setError('Video không tồn tại hoặc đã được gỡ khỏi thư viện.');
      else {
        void videoLearningService.fetchVideos({ hskLevel: result.hskLevel, topic: result.topic, page: 1, pageSize: 5 })
          .then((page) => { if (currentRequest === requestId.current) setRelated(page.items.filter((item) => item.id !== result.id).slice(0, 4)); })
          .catch(() => { if (currentRequest === requestId.current) setRelated([]); });
      }
    } catch (cause) {
      if (currentRequest !== requestId.current) return;
      setVideo(null); setRelated([]);
      setError(cause instanceof Error ? cause.message : 'Không thể tải video lúc này.');
    } finally { if (currentRequest === requestId.current) setLoading(false); }
  }, [videoId]);

  const recordPosition = useCallback((position: number) => {
    if (!Number.isFinite(position) || position < 0) return;
    const previous = progressPositionRef.current;
    const delta = Math.min(1.5, Math.max(0, position - previous));
    pendingViewedRef.current += delta;
    progressPositionRef.current = position;
    setCurrentSeconds(position);
    if (Date.now() - lastSavedAtRef.current >= 5000 && (delta > 0 || position !== resumePosition)) {
      const viewedDeltaSeconds = Math.min(30, pendingViewedRef.current);
      pendingViewedRef.current = 0;
      lastSavedAtRef.current = Date.now();
      void videoLearningService.saveProgress(videoId || '', position, viewedDeltaSeconds)
        .then((saved) => { setViewedSeconds(saved.viewedSeconds); setCompleted(saved.isCompleted); })
        .catch(() => { pendingViewedRef.current += viewedDeltaSeconds; });
    }
  }, [resumePosition, videoId]);

  const seekTo = useCallback((seconds: number) => {
    if (!Number.isFinite(seconds) || seconds < 0) return;
    if (playerElement) playerElement.currentTime = seconds;
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'seekTo', args: [seconds, true] }), 'https://www.youtube.com');
    }
    recordPosition(seconds);
  }, [playerElement, recordPosition]);

  useEffect(() => {
    if (playerElement && resumePosition > 0 && playerElement.currentTime === 0) playerElement.currentTime = resumePosition;
    if (!video || video.sourceType.toLowerCase() !== 'youtube') return;
    const timer = window.setInterval(() => iframeRef.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func: 'getCurrentTime', args: [] }), 'https://www.youtube.com'), 1000);
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== 'https://www.youtube.com') return;
      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (typeof data?.info?.currentTime === 'number') {
          if (!youtubeResumedRef.current && resumePosition > 0) {
            youtubeResumedRef.current = true;
            iframeRef.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func: 'seekTo', args: [resumePosition, true] }), 'https://www.youtube.com');
          } else recordPosition(data.info.currentTime);
        }
      } catch { /* ignore player protocol messages */ }
    };
    window.addEventListener('message', onMessage);
    return () => { window.clearInterval(timer); window.removeEventListener('message', onMessage); };
  }, [playerElement, recordPosition, resumePosition, video]);

  useEffect(() => {
    if (!playerElement) return;
    const onTime = () => recordPosition(playerElement.currentTime);
    playerElement.addEventListener('timeupdate', onTime);
    return () => playerElement.removeEventListener('timeupdate', onTime);
  }, [playerElement, recordPosition]);

  useEffect(() => {
    const timer = setTimeout(() => { void loadVideo(); }, 0);
    return () => { clearTimeout(timer); requestId.current += 1; };
  }, [loadVideo]);

  if (loading) return <div className="student-video-page"><div className="student-video-detail-skeleton" aria-label="Đang tải video" aria-busy="true"><div /></div></div>;
  if (error || !video) return <div className="student-video-page"><Link className="student-video-back" to="/videos"><ArrowLeft size={16} /> Thư viện video</Link><section className="student-video-state student-video-error" role="alert"><h1>Không mở được video</h1><p>{error}</p><button className="student-video-button" type="button" onClick={() => void loadVideo()}><RefreshCw size={15} /> Thử lại</button></section></div>;

  const youtube = video.sourceType.toLowerCase() === 'youtube' ? resolveYouTubeEmbedUrl(video.youtubeVideoId || video.youTubeVideoId) : null;
  const media = video.sourceType.toLowerCase() === 'uploaded' ? resolveSafeMediaUrl(video.videoUrl) : null;
  const transcript = resolveSafeMediaUrl(video.transcriptPdfUrl);
  const thumbnail = resolveSafeMediaUrl(video.thumbnailUrl);
  const playbackUnavailable = !youtube && !media;

  return <div className="student-video-page student-video-detail">
    <Link className="student-video-back" to="/videos"><ArrowLeft size={16} /> Thư viện video</Link>
    <div className="student-video-detail-layout">
      <article className="student-video-main">
        <div className="student-video-player" aria-label="Trình phát video">
          {youtube && !frameError ? <iframe ref={iframeRef} key={video.id} title={`Video: ${video.title}`} src={`${youtube}${youtube.includes('?') ? '&' : '?'}enablejsapi=1`} allow="encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen onError={() => setFrameError(true)} /> : media && !mediaError ? <UploadedVideoPlayer key={video.id} src={media} poster={thumbnail ?? undefined} title={video.title} onError={() => setMediaError(true)} onReady={setPlayerElement} /> : <div className="student-video-player-state" role="status"><Film size={30} /><strong>{playbackUnavailable ? 'Nguồn phát không khả dụng' : 'Không phát được video'}</strong><span>{playbackUnavailable ? 'Liên kết video chưa hợp lệ hoặc không còn truy cập được.' : 'Hãy thử tải lại trang hoặc quay lại thư viện video.'}</span></div>}
        </div>
        <section className="student-video-subtitles" aria-label="Phụ đề tương tác">
          <div><h2>Phụ đề học tập</h2><div><button type="button" onClick={() => setCaptionsVisible((visible) => !visible)}>{captionsVisible ? 'Ẩn phụ đề' : 'Hiện phụ đề'}</button><button type="button" onClick={() => setPinyinVisible((visible) => !visible)}>{pinyinVisible ? 'Ẩn Pinyin' : 'Hiện Pinyin'}</button><button type="button" onClick={() => setTranslationVisible((visible) => !visible)}>{translationVisible ? 'Ẩn dịch nghĩa' : 'Hiện dịch nghĩa'}</button></div></div>
          <p>Đã xem {Math.floor(viewedSeconds)} giây{resumePosition > 0 ? ` · Vị trí lưu ${Math.floor(resumePosition)} giây` : ''}{completed ? ' · Đã hoàn thành' : ''}</p>
          {!completed && <button type="button" onClick={() => void videoLearningService.saveProgress(video.id, currentSeconds, 0, true).then((saved) => setCompleted(saved.isCompleted))}>Đánh dấu đã hoàn thành</button>}
          {captionsVisible && subtitles.length === 0 && <p>Video chưa có phụ đề học tập.</p>}
          {captionsVisible && subtitles.map((segment) => {
            const startSeconds = subtitleSeekSeconds(segment.startMs);
            const active = isSubtitleActive(segment.startMs, segment.endMs, currentSeconds);
            return <div key={segment.id} className={active ? 'student-video-subtitle active' : 'student-video-subtitle'}><button type="button" className="student-video-subtitle-seek" onClick={() => seekTo(startSeconds)}><strong>{segment.chineseText}</strong>{pinyinVisible && segment.pinyin && <span>{segment.pinyin}</span>}{translationVisible && segment.vietnameseText && <span>{segment.vietnameseText}</span>}<small>{startSeconds.toFixed(3)}s</small></button>{segment.vocabularyId && <Link className="student-video-vocabulary" to={`/vocabulary?wordId=${encodeURIComponent(segment.vocabularyId)}`}><strong>{segment.vocabularyHanzi ?? segment.chineseText}</strong>{segment.vocabularyPinyin && <span>{segment.vocabularyPinyin}</span>}{segment.vocabularyMeaningVi && <span>{segment.vocabularyMeaningVi}</span>}</Link>}</div>;
          })}
        </section>
        <div className="student-video-detail-copy">
          <div className="student-video-card-meta"><HSKLevel level={Math.min(6, Math.max(1, video.hskLevel)) as 1|2|3|4|5|6} /><span>{video.topic}</span><span>{video.durationFormatted}</span></div>
          <h1>{video.title}</h1>
          {video.description && <p>{video.description}</p>}
          {video.lessonTitle && video.lessonId && <Link className="student-video-related-lesson" to={`/lesson/${video.lessonId}`}><BookOpen size={16} /> Bài học liên quan: {video.lessonTitle}<ArrowUpRight size={15} /></Link>}
          {transcript && <a className="student-video-transcript" href={transcript} target="_blank" rel="noopener noreferrer"><Download size={16} /><span><strong>{video.transcriptPdfName || 'Tài liệu bài học'}</strong><small>Mở tài liệu PDF</small></span><ArrowUpRight size={15} /></a>}
        </div>
      </article>
      {related.length > 0 && <aside className="student-video-related"><h2>Video cùng chủ đề</h2>{related.map((item) => {
        const image = resolveSafeMediaUrl(item.thumbnailUrl);
        return <Link className="student-video-related-card" key={item.id} to={`/videos/${encodeURIComponent(item.id)}`}>
          <span className="student-video-related-image">{image ? <img src={image} alt="" loading="lazy" /> : <Film size={20} />}</span>
          <span><small>HSK {item.hskLevel} · {item.topic}</small><strong>{item.title}</strong><small>{item.durationFormatted}</small></span>
        </Link>;
      })}</aside>}
    </div>
  </div>;
};
