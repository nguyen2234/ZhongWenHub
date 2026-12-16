"""Fetch Chinese captions, pinyin and YouTube's Vietnamese-translated captions."""
import json
import os
import re
import sys


def align_translations(snippets, translated):
    vietnamese_by_source = [[] for _ in snippets]
    for translated_snippet in translated:
        translated_start = max(0, translated_snippet.start)
        translated_end = translated_start + max(0, translated_snippet.duration)
        overlaps = [max(0, min(translated_end, source.start + source.duration) -
                         max(translated_start, source.start)) for source in snippets]
        if not overlaps or max(overlaps) <= 0:
            continue
        best_source = max(range(len(overlaps)), key=overlaps.__getitem__)
        text = " ".join(translated_snippet.text.split())
        if text and len(text) <= 1000:
            vietnamese_by_source[best_source].append(text)
    return [" ".join(parts)[:1000] for parts in vietnamese_by_source]


def main():
    if len(sys.argv) != 3 or not re.fullmatch(r"[A-Za-z0-9_-]{11}", sys.argv[1]):
        return 2
    try:
        from youtube_transcript_api import YouTubeTranscriptApi
        from pypinyin import Style, lazy_pinyin
    except ImportError:
        return 3
    try:
        proxy_url = os.environ.get("YOUTUBE_TRANSCRIPT_PROXY", "").strip()
        if proxy_url:
            from youtube_transcript_api.proxies import GenericProxyConfig
            api = YouTubeTranscriptApi(proxy_config=GenericProxyConfig(http_url=proxy_url, https_url=proxy_url))
        else:
            api = YouTubeTranscriptApi()
        duration_ms = int(sys.argv[2])
        if duration_ms <= 0 or duration_ms > 7_200_000:
            return 2
        tracks = api.list(sys.argv[1])
        track = next((t for t in tracks if t.language_code.lower() in
                      ('zh', 'zh-hans', 'zh-cn', 'zh-hant', 'zh-tw', 'zh-hk')), None)
        if track is None:
            return 5
        if not track.is_translatable or not any(language.language_code == 'vi' for language in track.translation_languages):
            return 7
        snippets = list(track.fetch())
        translated = list(track.translate('vi').fetch())
        if not translated:
            return 7
        vietnamese_by_source = align_translations(snippets, translated)
        result = []
        missing_translation = False
        for i, snippet in enumerate(snippets):
            text = " ".join(snippet.text.split())
            start = max(0, round(snippet.start * 1000))
            end = min(duration_ms, round((snippet.start + snippet.duration) * 1000))
            if i + 1 < len(snippets):
                end = min(end, round(snippets[i + 1].start * 1000))
            if not text or len(text) > 1000 or end <= start:
                continue
            pinyin = " ".join(lazy_pinyin(text, style=Style.TONE))[:1000]
            vietnamese = vietnamese_by_source[i]
            if not vietnamese:
                missing_translation = True
                continue
            result.append(dict(order=len(result), startMs=start, endMs=end,
                               chineseText=text, pinyin=pinyin, vietnameseText=vietnamese))
            if len(result) >= 2000:
                return 6
        if missing_translation:
            return 7
        if not result:
            return 5
        print(json.dumps(result, ensure_ascii=True))
        return 0
    except Exception as exc:
        # Avoid exposing network details, URLs or environment information.
        from youtube_transcript_api._errors import IpBlocked, RequestBlocked
        if isinstance(exc, (IpBlocked, RequestBlocked)):
            return 8
        return 4


if __name__ == '__main__':
    sys.exit(main())
