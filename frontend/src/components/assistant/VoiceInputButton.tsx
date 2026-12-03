import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Square, AlertCircle } from 'lucide-react';
import { Button } from '../ui/button';
import { cn } from '../../lib/utils';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

interface VoiceInputButtonProps {
  language: string;
  onTranscript: (text: string, isFinal: boolean) => void;
  disabled?: boolean;
}

export function VoiceInputButton({ language, onTranscript, disabled }: VoiceInputButtonProps) {
  const [listening, setListening] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const supported = Boolean(getSpeechRecognitionCtor());

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
        recognitionRef.current = null;
      }
    };
  }, []);

  const stopListening = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    setListening(false);
  };

  const startListening = () => {
    setErrorMsg('');
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setErrorMsg('Voice input is unavailable in this browser. Type your command below.');
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.lang = language || 'en-IN';
      recognition.continuous = false;
      recognition.interimResults = true;

      recognition.onresult = (event) => {
        let transcript = '';
        let hasFinal = false;
        for (let i = 0; i < event.results.length; i += 1) {
          const item = event.results[i];
          transcript += item[0]?.transcript || '';
          if (item.isFinal) hasFinal = true;
        }
        onTranscript(transcript.trim(), hasFinal);
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setErrorMsg('Microphone permission denied. Allow mic access or use text input.');
        } else if (event.error === 'no-speech') {
          setErrorMsg('No speech detected. Try speaking again or type your message.');
        } else if (event.error !== 'aborted') {
          setErrorMsg(`Voice recognition error: ${event.error}`);
        }
        setListening(false);
        recognitionRef.current = null;
      };

      recognition.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      recognition.start();
      setListening(true);
    } catch {
      setErrorMsg('Failed to start microphone recognition.');
      setListening(false);
    }
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          size="icon"
          variant={listening ? 'destructive' : 'outline'}
          disabled={disabled || !supported}
          onClick={listening ? stopListening : startListening}
          aria-label={listening ? 'Stop voice recording' : 'Start push-to-talk voice input'}
          title={
            !supported
              ? 'Voice input not supported in this browser'
              : listening
              ? 'Stop recording'
              : 'Push to talk (English / Hinglish)'
          }
          className={cn('h-9 w-9 shrink-0', listening && 'animate-pulse')}
        >
          {!supported ? (
            <MicOff className="w-4 h-4" />
          ) : listening ? (
            <Square className="w-3.5 h-3.5" />
          ) : (
            <Mic className="w-4 h-4" />
          )}
        </Button>
        {listening && (
          <span className="text-[11px] text-rose-400 font-medium">Listening...</span>
        )}
      </div>

      {errorMsg && (
        <p className="text-[11px] text-amber-400 flex items-center gap-1">
          <AlertCircle className="w-3 h-3 shrink-0" />
          <span>{errorMsg}</span>
        </p>
      )}
    </div>
  );
}
