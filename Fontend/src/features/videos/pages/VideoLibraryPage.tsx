import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, ChevronLeft, ChevronRight, CirclePlay, Film, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { useVideoLibrary } from '../hooks/useVideoLibrary';
import { HSKLevel } from '../../../design-system';
import { resolveSafeMediaUrl } from '../services/video-media';
import '../student-videos-page.css';

export const VideoLibraryPage: React.FC = () => {
  const navigate = useNavigate();
  const library = useVideoLibrary({ pageSize: 12 });
  const {
    videos, loading, error, totalItems, totalPages, page, setPage, searchQuery, setSearchQuery,
    selectedLevel, setSelectedLevel, selectedTopic, setSelectedTopic, availableTopics,
    refetch, resetFilters, hasActiveFilters,
  } = library;

  return <div className="student-video-page student-video-library">
    <header className="student-video-heading">
      <div>
        <p className="student-video-eyebrow">HỌC LIỆU VIDEO</p>
        <h1>Học qua video</h1>
        <p className="student-video-intro">Luyện nghe tiếng Trung qua các bài học đã xuất bản.</p>
      </div>
      {!loading && !error && <p className="student-video-count"><strong>{totalItems}</strong> video</p>}
    </header>

    <section className="student-video-filters" aria-label="Tìm và lọc video">
      <label className="student-video-search">
        <Search size={18} aria-hidden="true" />
        <span className="sr-only">Tìm video</span>
        <input value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Tìm theo tiêu đề hoặc mô tả" />
      </label>
      <label className="student-video-select">
        <SlidersHorizontal size={16} aria-hidden="true" />
        <span className="sr-only">Lọc theo cấp độ HSK</span>
        <select value={selectedLevel} onChange={(event) => setSelectedLevel(event.target.value === 'all' ? 'all' : Number(event.target.value))}>
          <option value="all">Mọi cấp độ</option>
          {[1, 2, 3, 4, 5, 6].map((level) => <option key={level} value={level}>HSK {level}</option>)}
        </select>
      </label>
      <label className="student-video-select student-video-topic-select">
        <span className="sr-only">Lọc theo chủ đề</span>
        <select value={selectedTopic} onChange={(event) => setSelectedTopic(event.target.value)}>
          <option value="all">Mọi chủ đề</option>
          {availableTopics.map((topic) => <option key={topic} value={topic}>{topic}</option>)}
        </select>
      </label>
      {hasActiveFilters && <button className="student-video-reset" type="button" onClick={resetFilters}><RotateCcw size={15} /> Xóa bộ lọc</button>}
    </section>

    {error ? <section className="student-video-state student-video-error" role="alert">
      <h2>Chưa tải được thư viện video</h2><p>{error}</p>
      <button className="student-video-button" type="button" onClick={() => void refetch()}>Thử lại</button>
    </section> : loading ? <section className="student-video-grid" aria-label="Đang tải video" aria-busy="true">
      {Array.from({ length: 6 }, (_, index) => <div className="student-video-skeleton" key={index}><div /><span /><span /></div>)}
    </section> : videos.length ? <>
      <section className="student-video-grid" aria-label="Danh sách video">
        {videos.map((video) => {
          const thumbnail = resolveSafeMediaUrl(video.thumbnailUrl);
          return <article className="student-video-card" key={video.id}>
            <button className="student-video-card-open" type="button" onClick={() => navigate(`/videos/${encodeURIComponent(video.id)}`)} aria-label={`Xem ${video.title}`}>
              <span className="student-video-thumbnail">
                {thumbnail ? <img src={thumbnail} alt="" loading="lazy" /> : <span className="student-video-thumbnail-fallback"><Film size={28} /></span>}
                <span className="student-video-duration">{video.durationFormatted}</span>
                <span className="student-video-play"><CirclePlay size={36} strokeWidth={1.6} /></span>
              </span>
              <span className="student-video-card-copy">
                <span className="student-video-card-meta"><HSKLevel level={Math.min(6, Math.max(1, video.hskLevel)) as 1|2|3|4|5|6} /> <span>{video.topic}</span></span>
                <strong>{video.title}</strong>
                {video.description && <span className="student-video-description">{video.description}</span>}
                {video.lessonTitle && <span className="student-video-lesson"><BookOpen size={14} /> {video.lessonTitle}</span>}
              </span>
              <ArrowRight className="student-video-card-arrow" size={18} aria-hidden="true" />
            </button>
          </article>;
        })}
      </section>
      {totalPages > 1 && <nav className="student-video-pagination" aria-label="Phân trang video">
        <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={17} /> Trước</button>
        <span>Trang <strong>{page}</strong> / {totalPages}</span>
        <button type="button" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Tiếp <ChevronRight size={17} /></button>
      </nav>}
    </> : <section className="student-video-state">
      <Film size={30} aria-hidden="true" /><h2>{hasActiveFilters ? 'Không có video phù hợp' : 'Chưa có video được xuất bản'}</h2>
      <p>{hasActiveFilters ? 'Thử thay đổi từ khóa hoặc bộ lọc để tìm học liệu khác.' : 'Video sẽ xuất hiện tại đây khi được xuất bản.'}</p>
      {hasActiveFilters && <button className="student-video-button student-video-button-quiet" type="button" onClick={resetFilters}>Xóa bộ lọc</button>}
    </section>}
  </div>;
};
