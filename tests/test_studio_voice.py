import io
import sys
import unittest
import wave
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"backend"))
from studio_voice import build, VoiceError, RATE

class VoiceTests(unittest.TestCase):
    def test_silence_between_cues(self):
        audio=build({"duration":2,"cues":[{"at":50,"text":"Hola"}]},engine=lambda *_: b"\\x01\\x00".decode("unicode_escape").encode("latin1")*100)
        with wave.open(io.BytesIO(audio),"rb") as wav:
            self.assertEqual(wav.getnframes(),2*RATE)
            pcm=wav.readframes(2*RATE)
            self.assertEqual(pcm[:RATE*2],b"\x00"*(RATE*2))
            self.assertNotEqual(pcm[RATE*2:RATE*2+200],b"\x00"*200)
    def test_reject_long_cue(self):
        with self.assertRaises(VoiceError):
            build({"duration":1,"cues":[{"at":0,"text":"Hola"}]},engine=lambda *_: b"x"*(RATE*4))
    def test_reject_bad_intervals(self):
        with self.assertRaises(VoiceError):
            build({"duration":10,"cues":[{"at":50,"text":"Uno"},{"at":10,"text":"Dos"}]})
    def test_real_engine(self):
        audio=build({"duration":6,"cues":[{"at":0,"text":"Comienza el juego"},{"at":50,"text":"Entrega el material"}]})
        with wave.open(io.BytesIO(audio),"rb") as wav:
            self.assertEqual(wav.getnframes(),6*RATE)
            self.assertTrue(any(wav.readframes(6*RATE)))
        Path("studio-voice-test.wav").write_bytes(audio)

if __name__=="__main__":
    unittest.main()
