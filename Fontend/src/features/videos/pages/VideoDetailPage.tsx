import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, BookOpen, Download, Film, RefreshCw } from 'lucide-react';
import { HSKLevel } from '../../../design-system';
import { videoLearningService } from '../services/video-learning.service';
import { releaseVideoElement, resolveSafeMediaUrl, resolveYouTubeEmbedUrl } from '../services/video-media';
import type { LearningVideo } from '../types/video-learning.types';
import '../student-videos-page.css';

const UploadedVideoPlayer: React.FC<{ src: string; poster?: string; title: string; onError: () => void }> = ({ src, poster, title, onError }) => {
  const playerRef = useRef<HTMLVideoElement>(null);
  const [playbackRate, setPlaybackRate] = useState(1);

  useEffect(() => {
    const player = playerRef.current;
    return () => releaseVideoElement(player);
  }, []);

  return <>
    <div className="student-video-player" aria-label="Trình phát video">
      <video ref={playerRef} src={src} controls playsInline preload="metadata" poster={poster} onError={onError} aria-label={title} />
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
  const requestId = useRef(0);

  const loadVideo = useCallback(async () => {
    if (!videoId) { setVideo(null); setError('Không tìm thấy video này.'); setLoading(false); return; }
    const currentRequest = ++requestId.current;
    setLoading(true); setError(null); setMediaError(false); setFrameError(false); setVideo(null); setRelated([]);
    try {
      const result = await videoLearningService.fetchVideoById(videoId);
      if (currentRequest !== requestId.current) return;
      setVideo(result);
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
          {youtube && !frameError ? <iframe key={video.id} title={`Video: ${video.title}`} src={youtube} allow="encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen onError={() => setFrameError(true)} /> : media && !mediaError ? <UploadedVideoPlayer key={video.id} src={media} poster={thumbnail ?? undefined} title={video.title} onError={() => setMediaError(true)} /> : <div className="student-video-player-state" role="status"><Film size={30} /><strong>{playbackUnavailable ? 'Nguồn phát không khả dụng' : 'Không phát được video'}</strong><span>{playbackUnavailable ? 'Liên kết video chưa hợp lệ hoặc không còn truy cập được.' : 'Hãy thử tải lại trang hoặc quay lại thư viện video.'}</span></div>}
        </div>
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
