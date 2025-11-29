import React, { useState, useEffect, useRef } from 'react';
import { X, Save, AlertTriangle, Check, Copy, Eraser, Search, Lightbulb } from 'lucide-react';

interface RawEditorModalProps {
  isOpen: boolean;
  initialValue: string;
  onClose: () => void;
  onSave: (newValue: string) => void;
}

export const RawEditorModal: React.FC<RawEditorModalProps> = ({ isOpen, initialValue, onClose, onSave }) => {
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState<string | null>(null);
  const [errorLocation, setErrorLocation] = useState<string | null>(null);
  const [errorIndex, setErrorIndex] = useState<number | null>(null);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setValue(initialValue);
    setError(null);
    setErrorLocation(null);
    setErrorIndex(null);
    setSuggestion(null);
    setSuccessMsg(null);
  }, [initialValue, isOpen]);

  const analyzeSyntaxError = (json: string, pos: number, msg: string): string => {
      if (msg.includes("end of JSON input")) {
          const openBraces = (json.match(/{/g) || []).length;
          const closeBraces = (json.match(/}/g) || []).length;
          const openBrackets = (json.match(/\[/g) || []).length;
          const closeBrackets = (json.match(/\]/g) || []).length;

          if (openBraces > closeBraces) return `You opened an object '{' but didn't close it. Add '}' at the end.`;
          if (openBrackets > closeBrackets) return `You opened an array '[' but didn't close it. Add ']' at the end.`;
          return "The JSON file ends abruptly. Check for missing closing brackets or braces.";
      }

      const prevContext = json.substring(0, pos).trimEnd();
      const lastChar = prevContext.slice(-1);
      const charAtPos = json[pos];

      if ((charAtPos === '}' || charAtPos === ']') && lastChar === ',') {
          return `Trailing comma detected before '${charAtPos}'. Remove the comma.`;
      }

      const isValueEnd = /["0-9eEtruefalsenull}\]]$/.test(lastChar);
      if (isValueEnd && (charAtPos === '"' || /[0-9tfn\{[]/.test(charAtPos))) {
          return "Missing comma ',' between properties or array items.";
      }

      if (/[a-zA-Z]/.test(charAtPos) && lastChar === '{' || lastChar === ',') {
          return "Property keys must be wrapped in double quotes. e.g. \"key\": value";
      }

      if (charAtPos === "'") {
          return "JSON requires double quotes \" for strings, not single quotes '.";
      }

      return "Check syntax around this area. Look for missing commas, quotes, or colons.";
  };

  const validate = (json: string) => {
    try {
      JSON.parse(json);
      setError(null);
      setErrorLocation(null);
      setErrorIndex(null);
      setSuggestion(null);
      return true;
    } catch (e: any) {
      const msg = e.message || "Invalid JSON";
      setError(msg);
      
      let pos = -1;
      const match = msg.match(/position (\d+)/);
      if (match) {
          pos = parseInt(match[1], 10);
      } else if (msg.includes("end of JSON input")) {
          pos = json.length;
      }

      if (pos !== -1) {
          setErrorIndex(pos);
          const valueSub = json.substring(0, pos);
          const lines = valueSub.split('\n');
          const lineNum = lines.length;
          const colNum = lines[lines.length - 1].length + 1;
          setErrorLocation(`Line ${lineNum}, Col ${colNum}`);

          const sugg = analyzeSyntaxError(json, pos, msg);
          setSuggestion(sugg);
      } else {
          setErrorLocation(null);
          setErrorIndex(null);
          setSuggestion("Syntax error found, but couldn't pinpoint location.");
      }
      return false;
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newVal = e.target.value;
    setValue(newVal);
    validate(newVal);
    setSuccessMsg(null);
  };

  const handleSave = () => {
    if (validate(value)) {
      onSave(value);
    }
  };

  const handleCleanSAP = () => {
      try {
          const raw = JSON.parse(value);
          
          const clean = (item: any): any => {
              if (item === null || item === undefined) return item;

              let current = item;

              if (typeof current === 'object' && 'd' in current) {
                  current = current.d;
              }
              
              if (typeof current === 'object' && 'results' in current && Array.isArray(current.results)) {
                  current = current.results;
              }

              if (typeof current === 'object' && 'value' in current && Array.isArray(current.value)) {
                  current = current.value;
              }

              if (Array.isArray(current)) {
                  return current.map(clean);
              }

              if (typeof current === 'object') {
                  const newItem: any = {};
                  Object.keys(current).forEach(k => {
                      if (k === '__metadata' || k === '__deferred' || k.startsWith('__') || k.startsWith('@odata')) {
                          return;
                      }
                      newItem[k] = clean(current[k]);
                  });
                  return newItem;
              }

              return current;
          };

          const cleanedData = clean(raw);
          const formatted = JSON.stringify(cleanedData, null, 2);
          setValue(formatted);
          setSuccessMsg("Cleaned SAP/OData payload!");
          setTimeout(() => setSuccessMsg(null), 2500);
      } catch (e) {
          setSuccessMsg(null);
      }
  };

  const handleGoToError = () => {
      if (textareaRef.current && errorIndex !== null) {
          const textarea = textareaRef.current;
          textarea.focus();
          const end = Math.min(errorIndex + 1, value.length);
          textarea.setSelectionRange(errorIndex, end);
          
          const lineHeight = 20; 
          const lines = value.substring(0, errorIndex).split('\n').length;
          textarea.scrollTop = (lines - 5) * lineHeight;
      }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    setSuccessMsg("Copied to clipboard!");
    setTimeout(() => setSuccessMsg(null), 2000);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-bgSurface border border-border rounded-2xl shadow-2xl w-full max-w-4xl flex flex-col h-[85vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-bgDark/50">
          <div className="flex flex-col justify-center">
             <div className="flex items-center gap-3 mb-1">
                <h2 className="text-sm font-bold text-textMain uppercase tracking-wide">Raw Source Editor</h2>
                {successMsg && (
                    <span className="text-[10px] font-bold text-green-400 animate-fade-in flex items-center gap-1">
                        <Check size={10} /> {successMsg}
                    </span>
                )}
             </div>
             
             {/* Validation Status */}
             <div className="h-5 flex items-center">
                 {error ? (
                    <div className="flex items-center gap-2 text-red-400 animate-fade-in">
                        <span className="text-[10px] font-bold flex items-center gap-1 bg-red-500/10 px-2 py-0.5 rounded-full border border-red-500/20">
                            <AlertTriangle size={10} /> Invalid JSON
                        </span>
                    </div>
                 ) : (
                    <span className="text-[10px] font-bold text-accent flex items-center gap-1 bg-accent/10 px-2 py-0.5 rounded-full border border-accent/20">
                      <Check size={10} /> Valid Syntax
                    </span>
                 )}
             </div>
          </div>

          <button onClick={onClose} className="text-textMuted hover:text-textMain transition bg-bgHover p-1.5 rounded-lg">
            <X size={16} />
          </button>
        </div>
        
        {/* Editor Area */}
        <div className="flex-1 p-0 relative group flex flex-col">
          <textarea
            ref={textareaRef}
            value={value}
            onChange={handleChange}
            spellCheck={false}
            className={`flex-1 w-full bg-[#050505] font-mono text-sm p-6 resize-none focus:outline-none leading-relaxed selection:bg-accent/20 transition-colors
                ${error ? 'text-red-50' : 'text-gray-300'}
            `}
            placeholder="{ ... }"
          />
          
          {/* Suggestion Box (Only shows on error) */}
          {error && suggestion && (
              <div className="bg-yellow-500/10 border-t border-yellow-500/20 p-3 px-6 animate-fade-in">
                  <div className="flex items-start gap-3">
                      <Lightbulb size={16} className="text-yellow-500 mt-0.5 shrink-0" />
                      <div className="flex flex-col gap-1">
                          <span className="text-xs font-bold text-yellow-500 uppercase">Suggestion</span>
                          <span className="text-xs text-yellow-200/80 font-mono">{suggestion}</span>
                      </div>
                      <button 
                        onClick={handleGoToError}
                        className="ml-auto text-xs bg-yellow-500/20 hover:bg-yellow-500/30 text-yellow-200 px-3 py-1.5 rounded transition-colors flex items-center gap-2 border border-yellow-500/30"
                      >
                          <Search size={12} /> Locate
                      </button>
                  </div>
              </div>
          )}

          {/* Floating Actions inside Editor */}
          <div className="absolute top-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
              <button 
                onClick={handleCopy}
                className="p-2 bg-bgSurface/80 backdrop-blur border border-border rounded-lg text-textMuted hover:text-white hover:border-accent transition-all shadow-lg"
                title="Copy Raw Text"
              >
                  <Copy size={14} />
              </button>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-border flex justify-between items-center bg-bgSurface">
          
          {/* Actions */}
          <div className="flex items-center gap-2">
             {!error && (
                <button 
                    onClick={handleCleanSAP}
                    className="text-xs font-medium text-textMuted hover:text-accent flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-accent/10 transition-colors border border-transparent hover:border-accent/20"
                    title="Recursively unwrap 'd', 'results', 'value' and remove technical metadata"
                >
                    <Eraser size={14} />
                    <span>Clean SAP Payload</span>
                </button>
             )}
          </div>

          <div className="flex gap-3">
            <button 
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-textMuted hover:text-textMain transition"
            >
                Cancel
            </button>
            <button 
                onClick={handleSave}
                disabled={!!error}
                className="px-5 py-2 text-xs font-bold bg-white text-black rounded-lg hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 transition-all shadow-lg"
            >
                <Save size={14} /> Save Changes
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};