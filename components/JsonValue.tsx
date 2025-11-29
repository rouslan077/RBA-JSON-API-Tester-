import React, { useState, useEffect, useRef } from 'react';
import { JsonValueType } from '../types';
import { List, Plus, Check, Save } from 'lucide-react';

interface JsonValueProps {
  value: JsonValueType;
  objKey: string;
  onUpdate: (key: string, newValue: JsonValueType, isSyncing: boolean, path: string) => void;
  path: string;
  onAddVariant: (key: string, value: JsonValueType) => void;
  getVariants: (key: string) => JsonValueType[];
  isDeleteMode?: boolean;
}

export const JsonValue: React.FC<JsonValueProps> = ({ value, objKey, onUpdate, path, onAddVariant, getVariants, isDeleteMode }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [inputValue, setInputValue] = useState<string>(String(value));
  const [isSyncing, setIsSyncing] = useState(true);
  const [showVariants, setShowVariants] = useState(false);
  const [newVariantInput, setNewVariantInput] = useState('');

  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLSpanElement>(null);

  const knownVariants = getVariants(objKey);

  useEffect(() => {
    setInputValue(String(value));
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setShowVariants(false);
        setNewVariantInput('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleStartEditing = (e: React.MouseEvent) => {
    // If we are in delete mode, don't start editing, and don't stop propagation.
    // This allows the click to bubble up to the row handler for deletion.
    if (isDeleteMode) return;

    e.stopPropagation();
    setInputValue(String(value));
    setIsEditing(true);
    
    setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.focus();
        inputRef.current.setSelectionRange(inputRef.current.value.length, inputRef.current.value.length);
      }
    }, 0);
  };

  const parseValue = (val: string): JsonValueType => {
    const trimmed = val.trim();
    if (trimmed === '') return trimmed;

    if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || 
        (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
        return trimmed.slice(1, -1);
    }

    if (trimmed.toLowerCase() === 'true') return true;
    if (trimmed.toLowerCase() === 'false') return false;
    if (trimmed.toLowerCase() === 'null') return null;

    const num = Number(trimmed);
    if (!isNaN(num)) {
        if (String(num) === trimmed) {
            return num;
        }
    }
    return trimmed;
  };

  const handleFinishEditing = () => {
    if (!isEditing || showVariants) return;

    const trimmed = inputValue.trim();
    if (trimmed === '') {
       setIsEditing(false);
       setInputValue(String(value)); 
       return;
    }
    const parsedValue = parseValue(trimmed);
    if (parsedValue !== value) {
      onUpdate(objKey, parsedValue, isSyncing, path);
    }
    setIsEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleFinishEditing();
    } else if (e.key === 'Escape') {
      setInputValue(String(value));
      setIsEditing(false);
      setShowVariants(false);
    }
  };

  const handleSelectVariant = (v: JsonValueType) => {
    setInputValue(String(v));
    setShowVariants(false);
    if (inputRef.current) {
        inputRef.current.focus();
        setTimeout(() => inputRef.current?.focus(), 10);
    }
  };

  const handleAddCustomVariant = (e?: React.MouseEvent | React.KeyboardEvent) => {
      if (e) e.stopPropagation();
      const trimmed = newVariantInput.trim();
      if (!trimmed) return;
      const val = parseValue(trimmed);
      onAddVariant(objKey, val);
      setNewVariantInput('');
  };

  const handleAddCurrentAsVariant = () => {
    onAddVariant(objKey, inputValue);
  };

  if (isEditing) {
    return (
      <span ref={containerRef} className="inline-flex items-center gap-1 bg-bgSurface p-1 rounded-md shadow-2xl border border-accent ring-1 ring-accent/20 ml-1 z-50 relative">
        <input
          ref={inputRef}
          type="text"
          className="bg-transparent text-white px-2 py-0.5 font-mono text-sm focus:outline-none w-32 md:w-auto min-w-[100px]"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onBlur={(e) => {
              if (!showVariants) handleFinishEditing();
          }}
          onKeyDown={handleKeyDown}
        />
        <div className="h-4 w-px bg-border mx-1"></div>
        <button 
          onClick={(e) => {
              e.stopPropagation();
              setShowVariants(!showVariants);
              if (!showVariants) {
                  setTimeout(() => document.getElementById(`variant-input-${path}`)?.focus(), 50);
              }
          }}
          className={`p-1 rounded hover:bg-bgHover transition-colors ${showVariants ? 'text-accent bg-accent/10' : 'text-gray-500'}`}
          title="Manage Variants"
          onMouseDown={(e) => e.preventDefault()} 
        >
            <List size={12} />
        </button>

        {showVariants && (
            <div className="absolute top-full left-0 mt-2 min-w-[200px] bg-[#1a1a1a] border border-border shadow-2xl rounded-lg overflow-hidden z-[100] animate-fade-in flex flex-col">
                <div className="p-2 bg-black/40 border-b border-border/50">
                    <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2 flex justify-between items-center">
                        <span>Stored Variants</span>
                        <button 
                             onClick={handleAddCurrentAsVariant}
                             className="text-xs text-accent hover:underline flex items-center gap-1 opacity-70 hover:opacity-100"
                        >
                            <Save size={10} /> Current
                        </button>
                    </div>
                    <div className="flex items-center gap-1 bg-bgDark border border-border/50 rounded overflow-hidden focus-within:border-accent/50 transition-colors">
                        <input 
                            id={`variant-input-${path}`}
                            type="text" 
                            className="w-full bg-transparent text-xs text-white px-2 py-1 focus:outline-none font-mono placeholder-gray-600"
                            placeholder="Add new..."
                            value={newVariantInput}
                            onChange={(e) => setNewVariantInput(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') { e.stopPropagation(); handleAddCustomVariant(); }
                            }}
                            onClick={(e) => e.stopPropagation()}
                        />
                        <button onClick={handleAddCustomVariant} className="p-1 hover:bg-accent hover:text-black text-gray-400 transition-colors"><Plus size={12} /></button>
                    </div>
                </div>
                <div className="max-h-[150px] overflow-y-auto custom-scrollbar">
                    {knownVariants.length > 0 ? (
                        knownVariants.map((v, i) => (
                            <button
                                key={i}
                                onClick={(e) => { e.stopPropagation(); handleSelectVariant(v); }}
                                className="w-full text-left px-3 py-2 text-xs font-mono text-gray-300 hover:bg-accent/20 hover:text-white transition-colors border-b border-border/10 last:border-0 flex items-center justify-between group"
                            >
                                <span className="truncate pr-2">{String(v)}</span>
                                {String(v) === inputValue && <Check size={10} className="text-accent shrink-0" />}
                            </button>
                        ))
                    ) : (
                        <div className="p-3 text-center text-[10px] text-gray-600 italic">No stored variants</div>
                    )}
                </div>
            </div>
        )}

        <div className="h-4 w-px bg-border mx-1"></div>
        <label 
            className="flex items-center cursor-pointer select-none pr-1 group" 
            onMouseDown={(e) => e.preventDefault()} 
        >
          <div className="relative flex items-center">
            <input
              type="checkbox"
              className="peer appearance-none w-3.5 h-3.5 border border-gray-600 rounded bg-bgDark checked:bg-accent checked:border-accent transition-colors"
              checked={isSyncing}
              onChange={(e) => setIsSyncing(e.target.checked)}
            />
            <svg className="absolute w-2.5 h-2.5 text-black left-0.5 opacity-0 peer-checked:opacity-100 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
               <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <span className="text-[10px] uppercase font-bold tracking-wider text-gray-500 peer-checked:text-accent ml-2 group-hover:text-gray-300 transition-colors">Sync</span>
        </label>
      </span>
    );
  }

  // --- Cyber-Minimalist High-Tech Palette ---
  
  // Default: Neon Green (#4ade80) for Text/Strings -> Matches the App "Neon" Vibe
  let colorClass = 'text-[#4ade80]'; 
  
  if (value === null) colorClass = 'text-gray-600 italic'; // Faded
  else if (value === true) colorClass = 'text-[#16a34a] font-semibold'; // Darker green (green-600) for true
  else if (value === false) colorClass = 'text-[#fb923c] font-semibold'; // Orange-400 (High visibility for logic)
  else if (typeof value === 'boolean') colorClass = 'text-[#fb923c] font-semibold'; // Fallback
  else if (typeof value === 'number') colorClass = 'text-[#22d3ee]'; // Cyan-400 (Electric Blue for math)

  return (
    <span 
      onClick={handleStartEditing}
      className={`${colorClass} cursor-pointer hover:bg-white/5 rounded px-1 -mx-1 transition-colors duration-150 border-b border-transparent hover:border-gray-700`}
      title={isDeleteMode ? "Click line to delete" : "Click to edit"}
    >
       {typeof value === 'string' ? `"${value}"` : String(value)}
    </span>
  );
};