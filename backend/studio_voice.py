"""Offline narration for a single Studio video loop. No external API or storage."""
import io
import subprocess
import threading
import time
import wave

RATE = 22050
LOCK = threading.BoundedSemaphore(1)

class VoiceError(ValueError):
    pass

def synthesize(text, speed):
    try:
        result = subprocess.run(
            ["espeak-ng","-v","es","-s",str(speed),"--stdout","--stdin"],
            input=text.encode("utf-8"), stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL, check=True, timeout=5)
        with wave.open(io.BytesIO(result.stdout),"rb") as wav:
            if (wav.getframerate(),wav.getnchannels(),wav.getsampwidth()) != (RATE,1,2):
                raise VoiceError("Formato de voz local incompatible.")
            return wav.readframes(wav.getnframes())
    except (OSError,subprocess.SubprocessError,wave.Error,EOFError):
        raise VoiceError("La voz local no está disponible en el NAS.") from None

def build(payload, engine=synthesize):
    duration = payload.get("duration")
    cues = payload.get("cues")
    if (type(duration) not in (int,float) or not .5 <= duration <= 360
            or not isinstance(cues,list) or not 1 <= len(cues) <= 31):
        raise VoiceError("Duración o textos de narración no válidos.")
    previous = -1
    for cue in cues:
        if (not isinstance(cue,dict) or set(cue)!={"at","text"}
                or type(cue["at"]) is not int or not previous < cue["at"] < 100
                or not isinstance(cue["text"],str) or len(cue["text"])>150):
            raise VoiceError("Momento de narración no válido.")
        previous=cue["at"]
    pcm=bytearray(round(duration*RATE)*2)
    if not any(c["text"].strip() for c in cues):
        raise VoiceError("Añade textos antes de generar la voz.")
    deadline=time.monotonic()+35
    for i,cue in enumerate(cues):
        text=cue["text"].strip()
        if not text:
            continue
        start=round(duration*RATE*cue["at"]/100)*2
        end=round(duration*RATE*(cues[i+1]["at"] if i+1<len(cues) else 100)/100)*2
        for speed in (165,210,240):
            if time.monotonic()>deadline:
                raise VoiceError("Narración demasiado larga; reduce los textos.")
            audio=engine(text,speed)
            if len(audio)<=end-start:
                pcm[start:start+len(audio)]=audio
                break
        else:
            raise VoiceError("El texto del "+str(cue["at"])+" % no cabe en su intervalo. Reduce el texto o amplía la duración.")
    output=io.BytesIO()
    with wave.open(output,"wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(RATE)
        wav.writeframes(pcm)
    return output.getvalue()
