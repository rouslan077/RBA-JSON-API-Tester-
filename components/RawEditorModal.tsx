
import React, { useState, useEffect, useRef } from 'react';
import { X, Save, AlertTriangle, Check, Copy, Eraser, Search, Lightbulb, FileText, Plus, Clipboard, MousePointerClick, AlignLeft, Trash2 } from 'lucide-react';

interface RawEditorModalProps {
  isOpen: boolean;
  initialValue: string;
  initialName?: string;
  isCreating?: boolean;
  onClose: () => void;
  onSave: (newValue: string, newName?: string) => void;
}

export const RawEditorModal: React.FC<RawEditorModalProps> = ({ isOpen, initialValue, initialName, isCreating, onClose, onSave }) => {
  const [value, setValue] = useState(initialValue);
  const [name, setName] = useState(initialName || '');
  const [error, setError] = useState<string | null>(null);
  const [errorLocation, setErrorLocation] = useState<string | null>(null);
  const [errorIndex, setErrorIndex] = useState<number | null>(null);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [clipboardError, setClipboardError] = useState<string | null>(null);
  
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const isEmpty = value.trim().length === 0;

  useEffect(() => {
    setValue(initialValue);
    setName(initialName || '');
    setError(null);
    setErrorLocation(null);
    setErrorIndex(null);
    setSuggestion(null);
    setSuccessMsg(null);
    setClipboardError(null);
    
    // Only validate immediately if there is content
    if (initialValue && initialValue.trim().length > 0) {
        validate(initialValue);
    }

    // Auto focus name input if creating
    if (isOpen && isCreating && nameInputRef.current) {
        setTimeout(() => nameInputRef.current?.focus(), 100);
    } else if (isOpen && !isCreating && textareaRef.current) {
        // Focus editor if editing
        setTimeout(() => textareaRef.current?.focus(), 100);
    }
  }, [initialValue, initialName, isOpen, isCreating]);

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
    // If empty, reset errors but return false (invalid but clean state)
    if (!json.trim()) {
        setError(null);
        setErrorLocation(null);
        setErrorIndex(null);
        setSuggestion(null);
        return false;
    }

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
    setClipboardError(null);
  };

  const handleSave = () => {
    if (isCreating && !name.trim()) {
        setError("Filename is required");
        return;
    }
    if (validate(value)) {
      onSave(value, name);
    }
  };

  const handleCleanPayload = () => {
      try {
          const raw = JSON.parse(value);
          
          const clean = (item: any): any => {
              if (item === null || item === undefined) return item;

              let current = item;

              // Robust Recursive unwrapping for API payloads (d, results, value)
              // Loops to handle nested scenarios like: { d: { results: { value: [...] } } }
              let unwrapped = true;
              while (unwrapped && typeof current === 'object' && current !== null) {
                  unwrapped = false;
                  
                  // Prioritize array wrappers common in APIs
                  if ('d' in current) {
                      current = current.d;
                      unwrapped = true;
                  } else if ('results' in current && (Array.isArray(current.results) || typeof current.results === 'object')) {
                      current = current.results;
                      unwrapped = true;
                  } else if ('value' in current && (Array.isArray(current.value) || typeof current.value === 'object')) {
                      current = current.value;
                      unwrapped = true;
                  }
              }

              if (Array.isArray(current)) {
                  return current.map(clean);
              }

              if (typeof current === 'object') {
                  const newItem: any = {};
                  Object.keys(current).forEach(k => {
                      // Remove technical metadata fields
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
          setSuccessMsg("Payload cleaned!");
          setTimeout(() => setSuccessMsg(null), 2500);
      } catch (e) {
          setSuccessMsg(null);
          setError("Cannot clean invalid JSON");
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

  // --- SMART TOOLBAR ACTIONS ---

  const handleSelectAll = () => {
    if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.select();
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    setSuccessMsg("Copied to clipboard!");
    setTimeout(() => setSuccessMsg(null), 2000);
    if (textareaRef.current) textareaRef.current.focus();
  };

  const handlePaste = async () => {
      try {
          const text = await navigator.clipboard.readText();
          if (text) {
              setValue(text);
              validate(text);
              setSuccessMsg("Pasted!");
              setTimeout(() => setSuccessMsg(null), 2000);
              if (textareaRef.current) textareaRef.current.focus();
          }
      } catch (err) {
          // Browser denied access or not supported
          setClipboardError("Browser blocked paste. Please use Ctrl+V");
          if (textareaRef.current) textareaRef.current.focus();
          setTimeout(() => setClipboardError(null), 4000);
      }
  };

  const handleClear = () => {
      setValue('');
      setError(null);
      setSuggestion(null);
      setClipboardError(null);
      if (textareaRef.current) textareaRef.current.focus();
  };

  const handleFormat = () => {
      try {
          const parsed = JSON.parse(value);
          setValue(JSON.stringify(parsed, null, 2));
          setSuccessMsg("Formatted!");
          setTimeout(() => setSuccessMsg(null), 2000);
      } catch (e) {
          setError("Cannot format invalid JSON");
      }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-bgSurface border border-border rounded-2xl shadow-2xl w-full max-w-4xl flex flex-col h-[85vh] overflow-hidden">
        {/* Header */}
        <div className="flex flex-col border-b border-border bg-bgDark/50">
            {/* Title Bar */}
            <div className="flex items-center justify-between px-6 py-3">
                <div className="flex items-center gap-3">
                    <h2 className="text-sm font-bold text-textMain uppercase tracking-wide">
                        {isCreating ? 'Create New File' : 'Raw Source Editor'}
                    </h2>
                    {successMsg && (
                        <span className="text-[10px] font-bold text-green-400 animate-fade-in flex items-center gap-1">
                            <Check size={10} /> {successMsg}
                        </span>
                    )}
                    {clipboardError && (
                        <span className="text-[10px] font-bold text-orange-400 animate-fade-in flex items-center gap-1">
                            <AlertTriangle size={10} /> {clipboardError}
                        </span>
                    )}
                </div>
                <button onClick={onClose} className="text-textMuted hover:text-textMain transition bg-bgHover p-1.5 rounded-lg">
                    <X size={16} />
                </button>
            </div>

            {/* Inputs & Status Bar */}
            <div className="flex items-center gap-4 px-6 pb-3">
                {isCreating && (
                    <div className="flex items-center gap-2 flex-1 max-w-md bg-black/30 border border-border focus-within:border-accent rounded-lg px-3 py-1.5 transition-colors">
                         <FileText size={14} className="text-textMuted" />
                         <input 
                            ref={nameInputRef}
                            type="text" 
                            className="bg-transparent text-sm text-white focus:outline-none w-full placeholder-gray-600"
                            placeholder="Enter filename..."
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') textareaRef.current?.focus();
                            }}
                         />
                    </div>
                )}
                
                {/* Validation Badge */}
                <div className="flex items-center ml-auto">
                    {isEmpty ? (
                        <span className="text-[10px] font-bold text-gray-500 flex items-center gap-1 bg-gray-800/50 px-2 py-0.5 rounded-full border border-gray-700/50">
                             Waiting for content...
                        </span>
                    ) : error ? (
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
        </div>
        
        {/* Editor Area */}
        <div className="flex-1 p-0 relative group flex flex-col bg-[#050505]">
          
          {/* Smart Floating Toolbar */}
          <div className="absolute top-3 right-4 flex items-center gap-1 bg-bgSurface/90 backdrop-blur border border-border p-1 rounded-lg shadow-xl z-20 opacity-90 hover:opacity-100 transition-opacity">
               <button 
                  onClick={handlePaste}
                  className="p-1.5 hover:bg-bgHover rounded text-textMuted hover:text-white transition-colors"
                  title="Paste from Clipboard (or use Ctrl+V)"
               >
                  <Clipboard size={14} />
               </button>
               <button 
                  onClick={handleCopy}
                  className="p-1.5 hover:bg-bgHover rounded text-textMuted hover:text-white transition-colors"
                  title="Copy to Clipboard (Ctrl+C)"
                  disabled={isEmpty}
               >
                  <Copy size={14} />
               </button>
               <div className="w-px h-3 bg-border mx-1" />
               <button 
                  onClick={handleSelectAll}
                  className="p-1.5 hover:bg-bgHover rounded text-textMuted hover:text-white transition-colors"
                  title="Select All (Ctrl+A)"
                  disabled={isEmpty}
               >
                  <MousePointerClick size={14} />
               </button>
               <button 
                  onClick={handleFormat}
                  className="p-1.5 hover:bg-bgHover rounded text-textMuted hover:text-accent transition-colors"
                  title="Format / Prettify"
                  disabled={isEmpty || !!error}
               >
                  <AlignLeft size={14} />
               </button>
               <div className="w-px h-3 bg-border mx-1" />
               <button 
                  onClick={handleClear}
                  className="p-1.5 hover:bg-red-500/10 rounded text-textMuted hover:text-red-400 transition-colors"
                  title="Clear Editor"
                  disabled={isEmpty}
               >
                  <Trash2 size={14} />
               </button>
          </div>

          <textarea
            ref={textareaRef}
            value={value}
            onChange={handleChange}
            spellCheck={false}
            className={`flex-1 w-full bg-transparent font-mono text-sm p-6 pt-12 resize-none focus:outline-none leading-relaxed selection:bg-accent/20 transition-colors custom-scrollbar
                ${error ? 'text-red-50' : 'text-gray-300'}
            `}
            placeholder={isCreating ? "Paste your JSON payload here..." : "{ ... }"}
          />
          
          {/* Suggestion Box (Only shows on error) */}
          {error && suggestion && !isEmpty && (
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
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-border flex justify-between items-center bg-bgSurface">
          
          {/* Actions */}
          <div className="flex items-center gap-2">
             {!isEmpty && !error && (
                <button 
                    onClick={handleCleanPayload}
                    className="text-xs font-medium text-textMuted hover:text-accent flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-accent/10 transition-colors border border-transparent hover:border-accent/20"
                    title="Recursively unwrap (d, results, value) and remove metadata"
                >
                    <Eraser size={14} />
                    <span>Clean Payload</span>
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
                disabled={isEmpty || !!error || (isCreating && !name.trim())}
                className="px-5 py-2 text-xs font-bold bg-white text-black rounded-lg hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 transition-all shadow-lg"
            >
                {isCreating ? <Plus size={14} /> : <Save size={14} />} 
                {isCreating ? 'Create File' : 'Save Changes'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
