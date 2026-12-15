import importlib.util
import unittest
from pathlib import Path
from types import SimpleNamespace


SCRIPT = Path(__file__).parents[1] / "src" / "Business" / "Content" / "YouTubeTranscript" / "import_transcript.py"
SPEC = importlib.util.spec_from_file_location("youtube_transcript_import", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class YouTubeTranscriptAlignmentTests(unittest.TestCase):
    def test_aligns_translated_caption_to_the_source_with_most_time_overlap(self):
        source = [SimpleNamespace(start=0.0, duration=1.0), SimpleNamespace(start=1.0, duration=1.0)]
        translated = [SimpleNamespace(start=0.2, duration=0.7, text="  Xin   chào "),
                      SimpleNamespace(start=1.2, duration=0.6, text="Bạn khỏe không?")]

        self.assertEqual(MODULE.align_translations(source, translated), ["Xin chào", "Bạn khỏe không?"])

    def test_ignores_translated_captions_without_source_time_overlap(self):
        source = [SimpleNamespace(start=0.0, duration=1.0)]
        translated = [SimpleNamespace(start=5.0, duration=0.5, text="Không khớp")]

        self.assertEqual(MODULE.align_translations(source, translated), [""])


if __name__ == "__main__":
    unittest.main()
